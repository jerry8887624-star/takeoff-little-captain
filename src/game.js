import * as THREE from 'three';
import {
  START, LEVELS, LIVERIES, STICKERS, TRAFFIC, SPAWNS, PAVEMENT,
  onPavement, onRunway, wrapAngle, clampInBounds, BOUNDS, AIR_BOUNDS,
} from './course.js';
import { formatTime, wantsTouch } from './ui.js';
import { yawRate, airYawRate, smoothSteer, taxiCap, pointExit, segmentExitCircle } from './handling.js';
import { createSave } from './save.js';

const ROTATE_SPEED = 28;
const FUSE_HALF = 7.2;
const WING = 6.2;

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

export function createGame({ renderer, scene, camera, world, assets, ui, input, audio, coarse }) {
  const save = createSave();
  const query = new URLSearchParams(location.search);
  const bot = query.has('bot');
  const nocollide = query.get('nocollide') === '1';
  const debugLevel = Number(query.get('level'));
  const debugWin = query.get('win') === '1';
  const debugFinal = query.get('final') === '1';
  const debugStars = Math.min(3, Math.max(1, Math.round(Number(query.get('stars')) || 3)));
  const spawnName = query.get('spawn');
  const spawn = SPAWNS[spawnName] || null;
  const freePlay = bot || !!spawn || debugWin || debugFinal || query.has('level');

  const sky = new THREE.Color(0xc5dff2);
  scene.background = sky;
  scene.fog = new THREE.Fog(sky, 200, 1100);
  const hemi = new THREE.HemisphereLight(0xe7f2fb, 0x6d8a45, 1.45);
  const sun = new THREE.DirectionalLight(0xfff3e2, 3.2);
  sun.position.set(-70, 96, 36);
  sun.castShadow = renderer.shadowMap.enabled;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.near = 10;
  sun.shadow.camera.far = 190;
  sun.shadow.camera.left = -60;
  sun.shadow.camera.right = 60;
  sun.shadow.camera.top = 60;
  sun.shadow.camera.bottom = -60;
  sun.shadow.bias = -0.00055;
  sun.shadow.normalBias = 0.05;
  const rim = new THREE.DirectionalLight(0xd5e2f0, 1.15);
  rim.position.set(80, 36, -70);
  scene.add(hemi, sun, sun.target, rim);

  const noseYaw = assets.bizjet.userData.noseYaw || 0;
  const rig = new THREE.Group();
  const pitchPivot = new THREE.Group();
  const model = assets.bizjet.clone(true);
  model.rotation.y = -noseYaw;
  pitchPivot.add(model);
  rig.add(pitchPivot);
  scene.add(rig);

  const liveryColor = new THREE.Color(0xffffff);
  const stickerMat = new THREE.MeshBasicMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
  const sticker = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 2.3), stickerMat);
  sticker.position.set(0, 2.55, -4.5);
  sticker.rotation.x = -Math.PI / 2;
  sticker.visible = false;
  rig.add(sticker);
  let shownSticker = '';

  const arrowGeo = new THREE.BufferGeometry();
  arrowGeo.setAttribute('position', new THREE.Float32BufferAttribute([
    0, 0.18, 2.5,
    -1.15, 0.18, -1.35,
    1.15, 0.18, -1.35,
  ], 3));
  const arrow = new THREE.Mesh(
    arrowGeo,
    new THREE.MeshBasicMaterial({ color: 0xf0c14a, side: THREE.DoubleSide }),
  );
  arrow.position.set(0, 0, 11.5);
  rig.add(arrow);

  const chevronGeo = new THREE.BufferGeometry();
  chevronGeo.setAttribute('position', new THREE.Float32BufferAttribute([
    0, 0.35, 1.6,
    -1.05, 0.35, -1.15,
    1.05, 0.35, -1.15,
  ], 3));
  const chevronMat = new THREE.MeshBasicMaterial({ color: 0xf0c14a, side: THREE.DoubleSide });
  const chevrons = Array.from({ length: 6 }, () => {
    const mesh = new THREE.Mesh(chevronGeo, chevronMat);
    mesh.visible = false;
    scene.add(mesh);
    return mesh;
  });

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(5.1, 6.05, 32),
    new THREE.MeshBasicMaterial({
      color: 0xf0c14a, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false,
    }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.14;
  scene.add(ring);

  const courseGroup = new THREE.Group();
  scene.add(courseGroup);

  const playerMats = [];
  model.traverse((node) => {
    if (!node.isMesh) return;
    node.castShadow = true;
    const mats = [].concat(node.material).map((m) => m.clone());
    node.material = mats.length === 1 ? mats[0] : mats;
    for (const mat of mats) {
      mat.emissive = new THREE.Color(0x000000);
      playerMats.push(mat);
    }
  });

  const bind = (name) => {
    const o = model.getObjectByName(name);
    if (!o) return null;
    return { o, x: o.rotation.x, y: o.rotation.y, z: o.rotation.z };
  };
  const surfaces = {
    rudder: bind('rudder'),
    elevL: bind('elevator-l'),
    elevR: bind('elevator-r'),
    flapL: bind('flap-l'),
    flapR: bind('flap-r'),
    ailL: bind('aileron-l'),
    ailR: bind('aileron-r'),
  };
  const wheels = ['wheel-nose', 'wheel-l', 'wheel-r'].map(bind).filter(Boolean);
  const noseGear = bind('gear-nose');

  const puffTex = makePuff();
  const puffs = Array.from({ length: 18 }, () => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: puffTex, transparent: true, depthWrite: false, color: 0xffffff,
    }));
    sprite.visible = false;
    sprite.userData.life = 0;
    scene.add(sprite);
    return sprite;
  });

  let phase = 'title';
  let helpFrom = 'title';
  let levelIndex = 0;
  let activeCps = [];
  let rings = [];
  let cpMeshes = [];
  let pickItems = [];
  let picksTotal = 0;
  let picked = 0;
  let ringIndex = 0;
  let ringsPassed = 0;
  let ringsMissed = 0;
  let yielded = false;
  let waitedForBus = false;
  let cpArmed = false;
  let armedHit = true;
  let clearTime = 0;
  let apartX = 0;
  let apartZ = 0;
  let haveApart = false;
  let shoveT = 0;
  let shoveX = 0;
  let shoveZ = 0;
  let shoveCount = 0;
  let brakeHold = 0;
  let drove = true;
  let coach = 0;
  let coachKind = '';
  let hurtLock = 0;
  let hullGap = Infinity;
  let offRoad = 0;
  let airMode = false;
  let landing = false;
  let forceLand = false;
  let goArounds = 0;
  let goClock = 0;
  let rollout = 0;
  let bumps = 0;
  let hearts = 3;
  let elapsed = 0;
  let travel = 0;
  let travelX = START.x;
  let travelZ = START.z;
  let airTarget = 24;
  let run = 0;
  let bank = 0;
  let cpIndex = 0;
  let accuracySum = 0;
  let x = START.x;
  let z = START.z;
  let heading = START.heading;
  let speed = 0;
  let alt = 0;
  let pitch = 0;
  let rotating = false;
  let invuln = 0;
  let pressLatch = 0;
  let appliedSteer = 0;
  let flash = 0;
  let shake = 0;
  let countdown = 0;
  let clearTimer = 0;
  let wheelSpin = 0;
  let flap = 0;
  let lastSteer = 0;
  let puffAcc = 0;
  let pending = null;
  let levelStars = [];
  let botNoted = false;
  let botClearWait = 0;
  let goBanner = 0;
  const movers = [];

  const look = new THREE.Vector3(-8, 6, 40);
  const desired = new THREE.Vector3(70, 48, 110);
  const desiredLook = new THREE.Vector3(-8, 6, 40);
  let orbit = 0.4;
  const clock = new THREE.Clock();
  let fpsTime = 0;
  let fpsFrames = 0;

  function specNow() {
    return LEVELS[levelIndex] || LEVELS[0];
  }

  function touchOn() {
    const live = phase === 'play' || phase === 'countdown' || phase === 'rollout';
    document.body.classList.toggle('show-touch', wantsTouch() && live);
  }

  function applySky(index) {
    const sets = [
      [0xc5dff2, 0xfff3e2, 0xe8f3fb],
      [0xd7eef8, 0xfff7ec, 0xe7f2fb],
      [0xb9d6ee, 0xfff7ec, 0xe7f2fb],
      [0xf3d2aa, 0xffe0b5, 0xf8e2c8],
      [0xb7d4f2, 0xfff3e2, 0xe7f3fb],
      [0x9ec4ea, 0xfff3e2, 0xd5e8f8],
      [0xf6d7b0, 0xffe0b5, 0xf8e6cc],
    ];
    const [skyHex, sunHex, hemiHex] = sets[index] || sets[0];
    sky.setHex(skyHex);
    scene.fog.color.copy(sky);
    sun.color.setHex(sunHex);
    hemi.color.setHex(hemiHex);
  }

  function applyPose() {
    rig.position.set(x, 0.05 + alt, z);
    rig.rotation.y = heading;
    pitchPivot.rotation.order = 'XYZ';
    pitchPivot.rotation.x = -pitch;
    const bank = airMode ? 0.5 : 0.14;
    pitchPivot.rotation.z = -lastSteer * bank;
    ring.position.set(x, 0.14, z);
    ring.visible = alt < 1.5 && !airMode;
    arrow.visible = alt < 8;
  }

  function applyLivery(id) {
    const paint = LIVERIES.find((item) => item.id === id) || LIVERIES[0];
    liveryColor.set(paint.tint);
    for (const mat of playerMats) mat.color.copy(liveryColor);
    const stickerId = save.sticker();
    if (stickerId === shownSticker) return;
    shownSticker = stickerId;
    if (!stickerId || stickerId === 'none') {
      sticker.visible = false;
      return;
    }
    sticker.visible = true;
    if (stickerMat.map) stickerMat.map.dispose();
    stickerMat.map = stickerTexture(stickerId);
    stickerMat.needsUpdate = true;
  }

  function segment() {
    const fx = Math.sin(heading);
    const fz = Math.cos(heading);
    return {
      ax: x - fx * FUSE_HALF,
      az: z - fz * FUSE_HALF,
      bx: x + fx * FUSE_HALF,
      bz: z + fz * FUSE_HALF,
    };
  }

  function resetMovers(spec) {
    movers.length = 0;
    for (const slot of Object.values(world.traffic)) slot.obj.visible = false;
    for (const item of spec.traffic || []) {
      const def = TRAFFIC[item.id];
      const slot = world.traffic[item.id];
      if (!def || !slot) continue;
      movers.push({
        id: item.id,
        slot,
        from: def.from,
        to: def.to,
        speed: item.speed,
        cruise: item.speed,
        side: 0,
        r: def.r,
        len: Math.hypot(def.to.x - def.from.x, def.to.z - def.from.z),
        t: 0,
        dir: 1,
        hold: def.hold || 0,
        once: !!def.once,
        clearX: def.clearX,
        released: !def.hold,
      });
      slot.obj.scale.setScalar(item.id === 'bus' ? 1.25 : 1);
      slot.obj.visible = true;
    }
  }

  function rebuildCourse(spec) {
    emptyGroup(courseGroup);
    cpMeshes = [];
    pickItems = [];
    activeCps.forEach((cp, index) => {
      const group = makeCheckpoint(cp, index);
      courseGroup.add(group.group);
      cpMeshes.push(group);
    });
    rings.forEach((item, index) => {
      const mesh = makeRingMesh(item, rings[index + 1]);
      courseGroup.add(mesh);
      item.mesh = mesh;
    });
    (spec.collectibles || []).forEach((item, index) => {
      const mesh = makePickup(item, index);
      courseGroup.add(mesh);
      pickItems.push({ ...item, mesh, got: false });
    });
    picksTotal = pickItems.length;
  }

  function continueIndex() {
    let last = 0;
    for (let i = 0; i < LEVELS.length; i += 1) {
      if (!save.isUnlocked(i)) break;
      last = i;
      if (save.bestStars(i) < 3) return i;
    }
    return last;
  }

  function levelMenu() {
    return LEVELS.map((level, index) => ({
      index,
      name: level.name,
      unlocked: save.isUnlocked(index),
      stars: save.bestStars(index),
    }));
  }

  function hangarMenu() {
    const stars = save.totalStars();
    return {
      stars,
      livery: save.livery(),
      sticker: save.sticker(),
      liveries: LIVERIES.map((item) => ({
        id: item.id,
        name: item.name,
        tint: item.tint,
        need: item.stars,
        unlocked: item.stars <= stars,
      })),
      stickers: STICKERS.map((item) => ({
        id: item.id,
        name: item.name,
        need: item.stars,
        unlocked: item.stars <= stars,
      })),
    };
  }

  function refreshCareer() {
    const next = LEVELS[continueIndex()];
    ui.setCareer(`已收集 ${save.totalStars()} 顆星 · 下一班：${next.name}`);
  }

  function beginLevel(index) {
    if (!freePlay && !save.isUnlocked(index)) {
      phase = 'levels';
      ui.fillLevels(levelMenu());
      ui.show('levels');
      ui.setHudVisible(false);
      return;
    }
    levelIndex = index;
    const spec = LEVELS[index];
    bumps = 0;
    hearts = 3;
    picked = 0;
    ringIndex = 0;
    ringsPassed = 0;
    ringsMissed = 0;
    yielded = false;
    waitedForBus = false;
    cpArmed = false;
    armedHit = true;
    clearTime = 0;
    haveApart = false;
    shoveT = 0;
    shoveCount = 0;
    brakeHold = 0;
    drove = spawnName !== 'bump' && spawnName !== 'busbump';
    coach = 0;
    coachKind = '';
    hurtLock = 0;
    hullGap = Infinity;
    offRoad = 0;
    airMode = false;
    landing = false;
    forceLand = false;
    goArounds = 0;
    goClock = 0;
    rollout = 0;
    elapsed = 0;
    run = 0;
    cpIndex = 0;
    accuracySum = 0;
    const origin = spec.start || START;
    x = origin.x;
    z = origin.z;
    heading = origin.heading ?? START.heading;
    speed = 0;
    alt = 0;
    pitch = 0;
    rotating = false;
    appliedSteer = 0;
    lastSteer = 0;
    invuln = 0;
    pressLatch = 0;
    flash = 0;
    countdown = 3;
    goBanner = 0;
    botNoted = false;
    botClearWait = 0;
    airTarget = 24;
    activeCps = spec.checkpoints || [];
    rings = (spec.rings || []).map((item) => ({ ...item }));
    input.setThrottle(0);
    resetMovers(spec);
    if (spawn?.busUnit != null) {
      const bus = movers.find((item) => item.id === 'bus');
      if (bus) {
        if (spawn.busFrom && spawn.busTo) {
          bus.from = spawn.busFrom;
          bus.to = spawn.busTo;
          bus.len = Math.hypot(spawn.busTo.x - spawn.busFrom.x, spawn.busTo.z - spawn.busFrom.z);
        }
        bus.released = true;
        bus.t = Math.max(0, Math.min(1, spawn.busUnit)) * bus.len;
        // Wait across the nose so the first throttle push connects, then drive off.
        if (spawn.busFreeze) bus.speed = 0;
        placeMover(bus);
      }
    }
    rebuildCourse(spec);
    if (spawn && (freePlay || bot)) {
      x = spawn.x;
      z = spawn.z;
      heading = spawn.heading;
      if (Number.isFinite(spawn.cp)) {
        // A taxi lesson still has to reach its last gate. Spawning inside a
        // finished route must not clear the level on the first frame.
        const maxCp = spec.goal === 'taxi' ? Math.max(0, activeCps.length - 1) : activeCps.length;
        cpIndex = Math.max(0, Math.min(maxCp, spawn.cp));
      }
      if (Number.isFinite(spawn.speed)) speed = spawn.speed;
      const flight = spec.goal === 'rings' || spec.goal === 'land';
      if (spawn.air && flight) {
        airMode = true;
        rotating = true;
        alt = spawn.alt ?? 24;
        speed = spawn.speed ?? 38;
        airTarget = alt;
        if (spawn.landing) {
          landing = true;
          ringIndex = rings.length;
          ringsPassed = rings.length;
        } else {
          while (ringIndex < rings.length) {
            const item = rings[ringIndex];
            const along = (item.x - x) * Math.sin(heading) + (item.z - z) * Math.cos(heading);
            if (along > -5) break;
            ringIndex += 1;
          }
          ringsPassed = ringIndex;
        }
      }
    }
    travelX = x;
    travelZ = z;
    travel = Math.abs(speed) * 3.6;
    applySky(index);
    applyLivery(save.livery());
    applyPose();
    placeChaseCamera();
    phase = spawn ? 'play' : 'countdown';
    if (spawn) {
      countdown = 0;
      goBanner = 0;
    }
    ui.show(null);
    ui.setHudVisible(true);
    ui.setCallout(spawn ? null : '3', spawn ? '' : '預備');
    touchOn();
    audio.resume();
    clock.getDelta();
  }

  function showTitle() {
    phase = 'title';
    levelIndex = 0;
    activeCps = LEVELS[0].checkpoints;
    rings = [];
    ringIndex = 0;
    airMode = false;
    landing = false;
    x = START.x;
    z = START.z;
    heading = START.heading;
    speed = 0;
    alt = 0;
    pitch = 0;
    rotating = false;
    bumps = 0;
    for (const slot of Object.values(world.traffic)) slot.obj.visible = false;
    movers.length = 0;
    rebuildCourse(LEVELS[0]);
    applySky(0);
    applyLivery(save.livery());
    applyPose();
    ui.setHudVisible(false);
    ui.setCallout(null);
    ui.setDamage(false);
    refreshCareer();
    ui.show('title');
    ui.setMuteLabel(audio.muted);
    touchOn();
  }

  function fail(reason) {
    if (phase !== 'play' && phase !== 'rollout') return;
    phase = 'fail';
    audio.fail();
    ui.setCallout(null);
    ui.fillFail(reason, [
      ['碰撞', `${bumps} 次`],
      ['這關分數', '先不算'],
    ]);
    ui.show('fail');
    touchOn();
  }

  function yieldCopy(got) {
    return got
      ? '你有停下來，等巴士開過去，也沒有撞到。第三顆星是你的！'
      : '第三顆星要這樣拿：停下來，等巴士開過去，不要撞到它。';
  }

  function rateStars() {
    const spec = specNow();
    let stars = 1;
    if (bumps <= 1) stars += 1;
    if (spec.yield) {
      // Star 3 is the bus lesson itself: stop, let it pass, don't touch it.
      if (bumps === 0 && yielded) stars += 1;
    } else {
      const collectOk = picksTotal === 0 || picked >= Math.ceil(picksTotal * 0.6);
      const timeOk = !(spec.par > 0) || elapsed <= spec.par;
      if (bumps === 0 && collectOk && timeOk && ringsMissed === 0) stars += 1;
    }
    return Math.min(3, stars);
  }

  function finishLevel() {
    if (phase !== 'play' && phase !== 'rollout') return;
    const spec = specNow();
    const stars = rateStars();
    const clean = bumps === 0 ? 350 : 0;
    run += 500 + clean + picked * 80 + Math.round(Math.max(0, (spec.par || 0) - elapsed) * 3);
    // Practice links (?level=, ?spawn=, ?bot, result screens) must not unlock
    // the real saved career. Only a normal start from the title menu writes.
    const rec = freePlay
      ? { justUnlocked: false, colors: [], stickers: [] }
      : save.record(levelIndex, stars, bankPlus(), LEVELS.length);
    const extraBits = [];
    if (spec.yield) extraBits.push(yieldCopy(bumps === 0 && yielded));
    if (rec.justUnlocked) extraBits.push('下一關打開了。');
    if (rec.colors.length) extraBits.push(`可以換「${rec.colors.join('、')}」顏色了。`);
    if (rec.stickers.length) extraBits.push(`新貼紙：${rec.stickers.join('、')}。`);
    pending = {
      name: spec.name,
      stars,
      cheer: stars >= 3 ? '太棒了！' : stars === 2 ? '很好喔！' : '你做到了！',
      extra: extraBits.join(''),
      rows: [
        ['飛完了', '好棒'],
        ['碰撞', bumps ? `${bumps} 次` : '沒有'],
        ...(spec.yield ? [['等巴士', bumps === 0 && yielded ? '有等' : '再等一次']] : []),
        ['撿到', picksTotal ? `${picked}／${picksTotal}` : '—'],
        ['分數', String(run)],
      ],
    };
    levelStars[levelIndex] = stars;
    phase = 'clearing';
    clearTimer = spec.goal === 'land' ? 0.75 : 1.15;
    lastSteer = 0;
    appliedSteer = 0;
    audio.success();
    if (bot) console.log(`[bot] CLEAR L${levelIndex + 1} stars=${stars} t=${elapsed.toFixed(1)} bumps=${bumps} picks=${picked}`);
  }

  function bankPlus() {
    return bank + run;
  }

  function openClear() {
    if (specNow().goal === 'land') alt = 0;
    bank += run;
    run = 0;
    phase = 'clear';
    ui.fillClear({
      title: pending.name,
      stars: pending.stars,
      last: levelIndex >= LEVELS.length - 1,
      cheer: pending.cheer,
      extra: pending.extra,
      rows: pending.rows,
    });
    ui.show('clear');
    ui.setCallout(null);
    updateHud();
    touchOn();
  }

  function openWin() {
    phase = 'win';
    const debugStarsTotal = levelStars.reduce((sum, n) => sum + (n || 0), 0);
    ui.fillWin({
      score: bank,
      stars: debugFinal ? debugStarsTotal : save.totalStars(),
      maxStars: LEVELS.length * 3,
    });
    ui.show('win');
    ui.setHudVisible(false);
    touchOn();
    if (bot && !botNoted) {
      botNoted = true;
      console.log(`[bot] WIN score=${bank} stars=${save.totalStars()}`);
    }
  }

  function segmentSamples(seg) {
    const samples = [];
    for (let i = 0; i <= 8; i += 1) {
      const t = i / 8;
      samples.push({
        x: seg.ax + (seg.bx - seg.ax) * t,
        z: seg.az + (seg.bz - seg.az) * t,
      });
    }
    return samples;
  }

  function deepestHit(seg) {
    if (alt > 12) return null;
    let worst = null;
    const consider = (hit) => {
      if (hit && (!worst || hit.pen > worst.pen)) worst = hit;
    };
    for (const sample of segmentSamples(seg)) {
      for (const box of world.boxes) {
        if (alt > box.h) continue;
        consider(pointExit(sample.x, sample.z, box, 0.35));
      }
    }
    for (const circle of world.circles) {
      if (alt > circle.h) continue;
      consider(segmentExitCircle(seg.ax, seg.az, seg.bx, seg.bz, circle.x, circle.z, circle.r + 0.6));
      // A centerline can sit outside a parked airliner while the nose and wings
      // are still inside the mesh. The hull is the jet's own reach.
      if (circle.hull) {
        let nx = x - circle.x;
        let nz = z - circle.z;
        const dist = Math.hypot(nx, nz);
        const limit = circle.r + circle.hull;
        if (dist < limit) {
          if (dist < 1e-4) consider({ nx: 1, nz: 0, pen: limit, hull: true });
          else consider({ nx: nx / dist, nz: nz / dist, pen: limit - dist, hull: true });
        }
      }
    }
    const rightX = Math.cos(heading);
    const rightZ = -Math.sin(heading);
    const wings = [0, WING, -WING].map((side) => ({ x: x + rightX * side, z: z + rightZ * side }));
    for (const mover of movers) {
      const obj = mover.slot.obj;
      const yaw = obj.rotation.y;
      const ax = Math.sin(yaw);
      const az = Math.cos(yaw);
      const scale = obj.scale.x || 1;
      const half = 7.2 * scale;
      const radius = mover.r * scale;
      for (const along of [-0.72, -0.36, 0, 0.36, 0.72]) {
        const cx = obj.position.x + ax * half * along;
        const cz = obj.position.z + az * half * along;
        const body = segmentExitCircle(seg.ax, seg.az, seg.bx, seg.bz, cx, cz, radius);
        if (body) consider({ ...body, vehicle: true });
        for (const wing of wings) {
          let nx = wing.x - cx;
          let nz = wing.z - cz;
          const dist = Math.hypot(nx, nz);
          if (dist >= radius) continue;
          if (dist < 1e-4) consider({ nx: 1, nz: 0, pen: radius, vehicle: true });
          else consider({ nx: nx / dist, nz: nz / dist, pen: radius - dist, vehicle: true });
        }
      }
    }
    return worst;
  }

  function pushOutOfColliders() {
    for (let step = 0; step < 8; step += 1) {
      const hit = deepestHit(segment());
      if (!hit) return;
      x += hit.nx * (hit.pen + 0.45);
      z += hit.nz * (hit.pen + 0.45);
    }
  }

  /** Parked airliners use a round hull. Leave the jet fully outside it. */
  function separateHulls() {
    for (const circle of world.circles) {
      if (!circle.hull || alt > circle.h) continue;
      let nx = x - circle.x;
      let nz = z - circle.z;
      const dist = Math.hypot(nx, nz);
      const limit = circle.r + circle.hull + 0.08;
      if (dist >= limit) continue;
      if (dist < 1e-3) { nx = 1; nz = 0; }
      else { nx /= dist; nz /= dist; }
      x = circle.x + nx * limit;
      z = circle.z + nz * limit;
      speed = Math.min(speed, 0.4);
    }
  }

  function noteHullGap() {
    for (const circle of world.circles) {
      if (!circle.hull || alt > circle.h) continue;
      const gap = Math.hypot(x - circle.x, z - circle.z) - (circle.r + circle.hull);
      if (gap < hullGap) hullGap = gap;
    }
  }

  function resolveContact() {
    const hit = deepestHit(segment());
    if (!hit) return null;
    const fx = Math.sin(heading);
    const fz = Math.cos(heading);
    const travel = Math.abs(speed);
    const closing = Math.max(0, -(fx * hit.nx + fz * hit.nz) * travel);
    pushOutOfColliders();
    separateHulls();
    // Drop speed into the obstacle so throttle cannot pin the nose in place.
    speed *= 0.45;
    if (hit.vehicle) speed = Math.min(speed, 1.2);
    pressLatch = 0.55;
    return { closing, travel, vehicle: !!hit.vehicle, hull: !!hit.hull, nx: hit.nx, nz: hit.nz };
  }

  /** One shove per contact episode, then smaller nudges if still overlapping. */
  function beginShove(nx, nz) {
    const fx = Math.sin(heading);
    const fz = Math.cos(heading);
    let sx = nx - fx * 0.95;
    let sz = nz - fz * 0.95;
    const mag = Math.hypot(sx, sz) || 1;
    shoveX = sx / mag;
    shoveZ = sz / mag;
    const first = shoveCount === 0;
    const kick = first ? 1.7 : 0.45;
    x += shoveX * kick;
    z += shoveZ * kick;
    shoveT = first ? 0.5 : 0.22;
    shoveCount += 1;
    speed = Math.min(speed, first ? 1.2 : 0.8);
    apartX = x;
    apartZ = z;
    haveApart = true;
    clearTime = 0;
    separateHulls();
    if (!bot && coachKind !== 'hearts') {
      input.cutThrottle();
      coachKind = 'brake';
      coach = 3.2;
    }
  }

  function bump() {
    if (hurtLock > 0) return;
    bumps += 1;
    hearts = Math.max(0, hearts - 1);
    // Long enough that letting go and pressing the throttle again, while still
    // against the same bus, does not count as another heart.
    hurtLock = 3.2;
    invuln = 1.15;
    flash = 0.32;
    shake = 0.2;
    audio.bump();
    if (navigator.vibrate) navigator.vibrate(16);
    if (hearts <= 0) {
      hearts = 3;
      hurtLock = 4.6;
      coachKind = 'hearts';
      coach = 4.6;
      ui.setToast('沒關係');
    } else {
      ui.setToast('輕輕的');
    }
  }

  function burst(color = 0xffe08a) {
    for (let i = 0; i < 7; i += 1) {
      const puff = puffs.find((item) => item.userData.life <= 0);
      if (!puff) break;
      puff.position.set(x + (Math.random() - 0.5) * 5, Math.max(1.5, alt) + 1.5, z + (Math.random() - 0.5) * 5);
      puff.material.color.setHex(color);
      puff.visible = true;
      puff.userData.life = 0.7;
      puff.userData.rise = 1.2 + Math.random();
      puff.scale.setScalar(1.4);
    }
  }

  function busNearPlane(bus) {
    const bx = bus.slot.obj.position.x;
    const bz = bus.slot.obj.position.z;
    // The waiting bus sits a few metres ahead. Only a real touch (nose or wing
    // against the body) counts, so it does not drive off before the hit.
    return Math.abs(x - bx) < 16 && Math.abs(z - bz) < 12;
  }

  /** A stopped bus that the plane is touching must leave. It never parks on the player. */
  function keepBusMoving(bus) {
    if (!bus || !(bus.cruise > 0) || bus.speed > 0) return;
    if (!busNearPlane(bus)) return;
    bus.released = true;
    bus.speed = bus.cruise;
    if (bus.t >= bus.len) bus.t = Math.max(0, bus.len - 0.2);
  }

  function placeMover(mover) {
    const u = mover.len ? mover.t / mover.len : 0;
    const dx = mover.to.x - mover.from.x;
    const dz = mover.to.z - mover.from.z;
    const span = Math.hypot(dx, dz) || 1;
    const px = mover.from.x + dx * u + (-dz / span) * (mover.side || 0);
    const pz = mover.from.z + dz * u + (dx / span) * (mover.side || 0);
    const face = Math.atan2(dx * mover.dir, dz * mover.dir);
    const obj = mover.slot.obj;
    obj.position.set(px, 0.05, pz);
    obj.rotation.y = face - mover.slot.nose;
    const rollingBus = mover.released && mover.speed > 0;
    mover.slot.spin = (mover.slot.spin || 0) + (rollingBus ? mover.speed : 0) * dtMove * 1.7;
    for (const wheel of mover.slot.wheels) wheel.rotation.x = mover.slot.spin;
  }

  let dtMove = 0;

  function updateTraffic(dt) {
    dtMove = dt;
    for (const mover of movers) {
      if (!mover.released) {
        const mx = (mover.from.x + mover.to.x) / 2;
        const mz = (mover.from.z + mover.to.z) / 2;
        if (Math.hypot(mx - x, mz - z) < mover.hold) mover.released = true;
      }
      if (mover.id === 'bus') keepBusMoving(mover);
      if (mover.released && mover.speed > 0) {
        mover.t += mover.dir * mover.speed * dt;
        if (mover.t > mover.len) {
          const blocking = mover.id === 'bus' && busNearPlane(mover);
          if (mover.once && !blocking) {
            mover.t = mover.len;
            mover.speed = 0;
          } else if (!mover.once && mover.t > mover.len) {
            mover.t = mover.len;
            mover.dir = -1;
          } else if (mover.t > mover.len + 36) {
            // Still against the plane past the end of the route: slide aside and go.
            mover.t = mover.len + 36;
            mover.side = (mover.side || 0) + mover.speed * dt;
            if (!blocking) mover.speed = 0;
          }
        } else if (mover.t < 0) {
          mover.t = 0;
          mover.dir = 1;
        }
      }
      placeMover(mover);
    }
  }

  function noteYield() {
    if (!specNow().yield || yielded) return;
    const bus = movers.find((item) => item.id === 'bus');
    if (!bus) return;
    const bx = bus.slot.obj.position.x;
    const bz = bus.slot.obj.position.z;
    const crossing = bx < -38 && bx > -62;
    // North of the bus, almost stopped, while it is in front or on the lane.
    const stopped = speed < 2.6 && z > bz + 8;
    if ((crossing || hazardAhead()) && stopped) waitedForBus = true;
    const passed = bx <= (bus.clearX ?? -70);
    if (waitedForBus && passed) yielded = true;
  }

  function hazardAhead() {
    if (airMode || alt > 4) return false;
    const fx = Math.sin(heading);
    const fz = Math.cos(heading);
    for (const mover of movers) {
      const dx = mover.slot.obj.position.x - x;
      const dz = mover.slot.obj.position.z - z;
      const ahead = dx * fx + dz * fz;
      const lat = Math.abs(dx * Math.cos(heading) - dz * Math.sin(heading));
      if (ahead > 0.5 && ahead < 34 && lat < 14) return true;
    }
    return false;
  }

  function gather() {
    for (const item of pickItems) {
      if (item.got) continue;
      const dx = item.x - x;
      const dz = item.z - z;
      const high = item.kind === 'balloon' || item.y > 8;
      const dist = high
        ? Math.hypot(dx, (item.y || 0) - alt, dz)
        : Math.hypot(dx, dz);
      if (dist > (high ? 16 : 11)) continue;
      item.got = true;
      item.mesh.visible = false;
      picked += 1;
      run += 80;
      audio.collect();
      ui.setToast(item.kind === 'balloon' ? '氣球！' : '星星！');
      burst(item.kind === 'balloon' ? 0xff9aa2 : 0xffe08a);
    }
  }

  function checkRings() {
    if (!rings.length || ringIndex >= rings.length) return;
    const item = rings[ringIndex];
    const dx = item.x - x;
    const dy = item.y - alt;
    const dz = item.z - z;
    if (Math.hypot(dx, dy, dz) > item.r) return;
    ringIndex += 1;
    ringsPassed += 1;
    run += 100;
    audio.checkpoint();
    ui.setToast('好棒！');
    burst();
    if (ringsPassed < rings.length || phase !== 'play') return;
    if (specNow().goal === 'land') {
      if (!landing) {
        landing = true;
        ui.setToast('準備落地');
        if (bot) console.log('[bot] LAND');
      }
    } else if (airMode && specNow().goal === 'rings') finishLevel();
  }

  function autopilot() {
    if (airMode && landing) {
      const diff = wrapAngle(Math.PI - heading);
      const xFix = clamp(-x * 0.03, -0.35, 0.35);
      return { steer: clamp(diff * 1.25 + xFix, -1, 1), throttle: 0.5, brake: false };
    }
    if (airMode) {
      const item = rings[Math.min(ringIndex, Math.max(0, rings.length - 1))] || { x: 0, y: 28, z: z + 80 };
      const diff = wrapAngle(Math.atan2(item.x - x, item.z - z) - heading);
      const dy = (item.y || 28) - alt;
      const throttle = dy > 4 ? 0.9 : dy < -4 ? 0.4 : 0.7;
      return { steer: clamp(diff * 1.35, -1, 1), throttle, brake: false };
    }
    const done = cpIndex >= activeCps.length;
    const next = done ? { x: 0, z: Math.max(z + 80, 200) } : activeCps[cpIndex];
    const diff = wrapAngle(Math.atan2(next.x - x, next.z - z) - heading);
    let steer = clamp(diff * 1.5, -1, 1);
    let throttle = Math.abs(diff) > 0.7 ? 0.22 : 0.62;
    let brake = false;
    if (done && Math.abs(wrapAngle(heading)) < 0.45 && Math.abs(x) < 16) throttle = 1;
    if (hazardAhead()) {
      brake = true;
      throttle = 0;
      steer *= 0.15;
    }
    return { steer, throttle, brake };
  }

  function softenHeading(dt, desired, authority, stickScale) {
    if (bot) return;
    const diff = wrapAngle(desired - heading);
    const scale = 1 - Math.min(1, Math.abs(appliedSteer) * stickScale);
    heading = wrapAngle(heading + clamp(diff, -authority, authority) * scale * yawRate(speed) * dt);
  }

  function updateGround(dt, control) {
    const spec = specNow();
    appliedSteer = smoothSteer(appliedSteer, control.steer, dt);
    lastSteer = appliedSteer;
    heading = wrapAngle(heading + appliedSteer * yawRate(speed) * dt);

    const cpDone = cpIndex >= activeCps.length;
    const bumpTest = spawnName === 'bump' || spawnName === 'busbump';
    if (!bumpTest && !cpDone && Math.abs(appliedSteer) < 0.12) {
      const cp = activeCps[cpIndex];
      softenHeading(dt, Math.atan2(cp.x - x, cp.z - z), 0.28, 8);
    }
    if (cpDone && spec.goal !== 'taxi' && alt < 4 && onRunway(x, z)) {
      softenHeading(dt, 0, 0.45, 2.2);
      const scale = 1 - Math.min(1, Math.abs(appliedSteer) * 2);
      x += (0 - x) * dt * 0.2 * scale;
    }

    const paved = onPavement(x, z);
    const aligned = Math.abs(wrapAngle(heading)) < 0.6 && Math.abs(x) < 16;
    const rolling = cpDone && spec.goal !== 'taxi' && onRunway(x, z) && aligned;
    let maxSpeed = rolling || alt > 1 ? 66 : taxiCap(control.throttle);
    if (alt < 1.2 && !paved) maxSpeed = Math.min(maxSpeed, 3.2);
    if (control.brake) maxSpeed = 0;

    let accel = (rolling || alt > 1 ? 8.2 : 4.8) * control.throttle - speed * 0.12;
    if (control.brake) accel -= 16;
    speed = Math.max(0, Math.min(72, speed + accel * dt));
    if (!rolling && alt < 1 && speed > maxSpeed) speed = Math.max(maxSpeed, speed - 10 * dt);

    if (coach > 0) coach -= dt;
    // Bump spawns must not creep into the parked airliner or the bus on their own.
    if (bumpTest && !drove) {
      if (control.throttle >= 0.05) drove = true;
      else speed = 0;
    }

    // Brake wins over a latched throttle, so holding it after a stop creeps backward.
    if (control.brake && alt < 1.5 && !rolling && drove) brakeHold += dt;
    else if (!control.brake) brakeHold = 0;

    x += Math.sin(heading) * speed * dt;
    z += Math.cos(heading) * speed * dt;
    // Holding the brake after a stop creeps backward, so a nose against a
    // parked airliner can come free without only steering along it.
    if (brakeHold > 0.6 && speed < 0.7 && alt < 1.5 && !rolling && drove) {
      const rev = Math.min(1.7, 0.55 + (brakeHold - 0.6) * 0.85);
      x -= Math.sin(heading) * rev * dt;
      z -= Math.cos(heading) * rev * dt;
    }
    if (shoveT > 0) {
      const step = Math.min(shoveT, dt);
      x += shoveX * 6.2 * step;
      z += shoveZ * 6.2 * step;
      shoveT -= dt;
      speed = Math.min(speed, 1.2);
    }
    if (alt < 8) {
      const held = clampInBounds(x, z, BOUNDS);
      if (held.hit) {
        x = held.x;
        z = held.z;
        speed *= 0.55;
      }
    }
    if (!airMode && alt < 1.2 && !onPavement(x, z) && drove) {
      offRoad += dt;
      if (offRoad > 3) {
        const back = nearestRoad(x, z);
        const dx = back.x - x;
        const dz = back.z - z;
        const dist = Math.hypot(dx, dz) || 1;
        const steerScale = 1 - Math.min(1, Math.abs(appliedSteer) * 1.4);
        x += (dx / dist) * 2.2 * dt * (0.35 + steerScale);
        z += (dz / dist) * 2.2 * dt * (0.35 + steerScale);
        softenHeading(dt, Math.atan2(dx, dz), 0.7, 1.6);
      }
    } else offRoad = 0;

    if (rolling && control.throttle > 0.82 && speed >= ROTATE_SPEED) rotating = true;
    if (rotating) {
      alt += Math.max(0, (speed - 22) * 0.95) * dt;
      pitch += (0.22 - pitch) * Math.min(1, dt * 2.4);
    } else {
      alt = Math.max(0, alt - 9 * dt);
      const noseUp = rolling ? Math.max(0, (speed - (ROTATE_SPEED - 8)) / 36) : 0;
      pitch += (noseUp - pitch) * Math.min(1, dt * 3);
    }

    if (phase === 'play' && cpIndex < activeCps.length) {
      const cp = activeCps[cpIndex];
      const dist = Math.hypot(cp.x - x, cp.z - z);
      // Standing inside a gate at the spawn does not count. Leave, then enter.
      if (dist > cp.r + 1.5) cpArmed = true;
      if (cpArmed && dist <= cp.r) {
        accuracySum += Math.max(0, 1 - dist / cp.r);
        run += Math.round(90 + Math.max(0, 1 - dist / cp.r) * 80);
        cpIndex += 1;
        cpArmed = false;
        audio.checkpoint();
        ui.setToast('好棒！');
        burst();
      }
    }

    if (invuln > 0) invuln -= dt;
    if (hurtLock > 0) hurtLock -= dt;
    if (coachKind === 'hearts' && hurtLock <= 0) coachKind = '';
    pressLatch = Math.max(0, pressLatch - dt);
    if (!nocollide && phase === 'play' && alt < 10) {
      const contact = resolveContact();
      if (!contact) {
        const bus = movers.find((item) => item.id === 'bus');
        const offBus = !bus || !busNearPlane(bus);
        // The separation clock does not run during the cooldown, or while the
        // plane is still beside the bus. A new throttle press in that time
        // cannot become another heart.
        if (hurtLock <= 0 && offBus) clearTime += dt;
        else clearTime = 0;
        const apart = haveApart ? Math.hypot(x - apartX, z - apartZ) : 2;
        if (hurtLock <= 0 && offBus && (!haveApart || (clearTime >= 1.35 && apart >= 2.4 && invuln <= 0))) {
          armedHit = true;
          if (apart >= 2.4) shoveCount = 0;
        }
      } else {
        clearTime = 0;
        const firm = contact.vehicle || contact.hull;
        const impact = firm ? Math.max(contact.closing, contact.travel * 0.7) : contact.closing;
        if (shoveT <= 0) beginShove(contact.nx, contact.nz);
        separateHulls();
        if (contact.vehicle) {
          const bus = movers.find((item) => item.id === 'bus');
          if (bus) keepBusMoving(bus);
        }
        if (hurtLock <= 0 && armedHit && invuln <= 0 && (contact.vehicle || contact.hull || onPavement(x, z))) {
          // A wing brushing the bus has a sideways normal, so closing speed along
          // that normal stays small. Use the plane's own speed for vehicles.
          const needed = firm ? 2.4 : 7.5;
          if (impact > needed) {
            bump();
            armedHit = false;
            apartX = x;
            apartZ = z;
            haveApart = true;
            clearTime = 0;
          }
        }
      }
    }
    noteHullGap();
    noteYield();

    if (phase === 'play') {
      elapsed += dt;
      gather();
      if (spec.goal === 'taxi' && cpIndex >= activeCps.length) finishLevel();
      if (spec.goal === 'takeoff' && rotating && alt > 14 && z > 120 && Math.abs(x) < 55) finishLevel();
      if (!airMode && (spec.goal === 'rings' || spec.goal === 'land') && rotating && alt > 11) {
        airMode = true;
        airTarget = 24;
        input.setThrottle(Math.max(input.peekThrottle(), 0.72));
        ui.setToast('飛起來了！');
        audio.liftoff();
        if (bot) console.log(`[bot] AIR L${levelIndex + 1}`);
      }
    }
  }

  function landingHeading() {
    if (z > 235 || Math.abs(x) > 48) return Math.atan2(-x, 215 - z);
    return Math.PI;
  }

  function updateAir(dt, control) {
    appliedSteer = smoothSteer(appliedSteer, control.steer, dt);
    lastSteer = appliedSteer;
    const ringHere = !landing && rings[ringIndex];
    let behind = false;
    if (ringHere) {
      const along = (ringHere.x - x) * Math.sin(heading) + (ringHere.z - z) * Math.cos(heading);
      behind = along < -6;
    }
    const desired = landing
      ? landingHeading()
      : (ringHere
        ? Math.atan2(ringHere.x - x, ringHere.z - z)
        : heading);
    const player = appliedSteer;
    let turn = player;
    if (!bot) {
      const diff = wrapAngle(desired - heading);
      // A missed ring stays the target. If it is behind the nose, ease off the
      // stick and steer back so the plane cannot fly away in a straight line.
      const authority = behind ? 0.9 : (landing ? (forceLand ? 1 : 0.82) : 0.62);
      const assist = clamp(diff * 1.2, -authority, authority);
      if (behind) turn = player * 0.3 + assist * 0.85;
      else {
        const stick = Math.min(1, Math.abs(player) * (landing ? 0.45 : 1));
        turn = player + assist * (1 - stick);
      }
    }
    heading = wrapAngle(heading + turn * airYawRate() * dt);

    const cruise = landing ? (z < 150 ? 30 : 38) : 42;
    speed += (cruise - speed) * Math.min(1, dt * 0.55);
    speed = clamp(speed, 26, 50);

    x += Math.sin(heading) * speed * dt;
    z += Math.cos(heading) * speed * dt;
    if (landing) {
      const pull = forceLand ? 2.1 : 0.85;
      x += (0 - x) * Math.min(1, dt * pull);
    }
    const held = clampInBounds(x, z, AIR_BOUNDS);
    if (held.hit) {
      x = held.x;
      z = held.z;
    }

    let target = airTarget;
    if (landing) {
      let glide = Math.max(0, (z - 22) * 0.11);
      if (z < 115) glide = Math.min(glide, Math.max(0, (z - 16) * 0.075));
      if (z < 58) glide = Math.min(glide, 0.7);
      const bias = forceLand ? 0 : (control.throttle - 0.65) * 8;
      target = Math.max(0, glide + bias);
      if (z < 48 && Math.abs(x) < 20) target = Math.min(target, 0.4);
    } else if (rings[ringIndex]) {
      const bias = (control.throttle - 0.65) * 8;
      target = rings[ringIndex].y + bias;
    }
    airTarget = target;
    const spring = landing && z < 80 ? 1.8 : 0.9;
    alt += (target - alt) * Math.min(1, dt * spring);
    alt = Math.max(0, alt);
    pitch += (clamp((target - alt) * 0.03, -0.2, 0.32) - pitch) * Math.min(1, dt * 2.2);

    if (phase !== 'play') return;
    elapsed += dt;
    if (goClock > 0) goClock -= dt;
    gather();
    if (!landing) checkRings();
    else if (goClock <= 0 && alt < 1.7 && z < 190) {
      const ok = onRunway(x, z) && Math.abs(x) < 18 && z > -4;
      if (ok) {
        touchdown();
        return;
      }
      if (z < 100) goAround();
    }
  }

  function touchdown() {
    if (phase !== 'play') return;
    alt = 0;
    pitch *= 0.2;
    speed = Math.min(speed, 24);
    phase = 'rollout';
    rollout = 1.05;
    ui.setToast('落地了！');
    audio.checkpoint();
    if (bot) console.log('[bot] TOUCH');
  }

  function goAround() {
    goArounds += 1;
    bumps += 1;
    goClock = 1.7;
    flash = 0.2;
    audio.bump();
    if (goArounds >= 3) {
      forceLand = true;
      x = 0;
      z = 145;
      alt = 7;
      heading = Math.PI;
      speed = 30;
      ui.setToast('我幫你對準');
      return;
    }
    x = 0;
    z = 230;
    alt = 22;
    heading = Math.PI;
    speed = 36;
    ui.setToast('再對準跑道');
  }

  function nearestRoad(px, pz) {
    let best = { x: px, z: pz };
    let bestD = Infinity;
    for (const rect of PAVEMENT) {
      const cx = Math.min(rect.maxX, Math.max(rect.minX, px));
      const cz = Math.min(rect.maxZ, Math.max(rect.minZ, pz));
      const d = (px - cx) * (px - cx) + (pz - cz) * (pz - cz);
      if (d < bestD) {
        bestD = d;
        best = { x: cx, z: cz };
      }
    }
    return best;
  }

  function currentTarget() {
    if (!airMode && alt < 2 && !onPavement(x, z)) return nearestRoad(x, z);
    if (landing) return { x: 0, z: Math.max(12, z - 48) };
    if (cpIndex < activeCps.length) return activeCps[cpIndex];
    if (ringIndex < rings.length) return rings[ringIndex];
    return { x: 0, z: z + 80 };
  }

  function progressText() {
    const bits = [];
    if (activeCps.length) {
      bits.push(cpIndex >= activeCps.length ? '跑道' : `箭頭 ${Math.min(cpIndex + 1, activeCps.length)}／${activeCps.length}`);
    } else if (!airMode) bits.push('起飛');
    if (airMode && rings.length && !landing) {
      bits.push(`圈圈 ${Math.min(ringIndex + 1, rings.length)}／${rings.length}`);
    }
    if (landing || phase === 'rollout') bits.push('落地');
    if (picksTotal) {
      const kinds = new Set(pickItems.map((item) => item.kind));
      const word = kinds.size > 1 ? '收集' : (kinds.has('balloon') ? '氣球' : '星星');
      bits.push(`${word} ${picked}／${picksTotal}`);
    }
    return bits.join(' · ') || '出發';
  }

  function hintText() {
    const spec = specNow();
    if (phase === 'rollout') return '落地了';
    if (alt < 1.2 && !airMode && !onPavement(x, z)) return '回到路上';
    if (coach > 0 && coachKind === 'hearts') return '沒關係，愛心回來了';
    if (coach > 0) return '按煞車可以倒退';
    if (landing) return z < 130 ? '輕輕下來' : '對準跑道';
    if (airMode) {
      if (picksTotal && picked < picksTotal && pickItems.some((item) => item.kind === 'balloon' && !item.got)) return '飛進圈圈，碰到氣球';
      return '飛進圈圈';
    }
    if (cpIndex >= activeCps.length) {
      if (spec.goal === 'taxi') return '你到囉';
      if (Math.abs(wrapAngle(heading)) > 0.7 || Math.abs(x) > 18) return '對準跑道';
      return '油門推滿';
    }
    if (hazardAhead()) return '停下來等巴士，就有第三顆星';
    if (picksTotal && picked < picksTotal) return '跟著箭頭，撿星星';
    return '跟著箭頭';
  }

  function updateHud() {
    const spec = specNow();
    const goalLabel = { taxi: '滑行', takeoff: '起飛', rings: '飛行', land: '落地' }[spec.goal] || '';
    const target = currentTarget();
    const guide = wrapAngle(Math.atan2(target.x - x, target.z - z) - heading);
    ui.setFlight({
      level: spec.name,
      flight: spec.flight,
      meta: `${spec.flight} · ${goalLabel}`,
      time: formatTime(elapsed),
      urgent: false,
      score: run,
      speed: Math.round(travel),
      throttle: Math.round((phase === 'play' && !bot ? input.peekThrottle() : (airMode ? 0.7 : 0)) * 100),
      alt: spec.goal === 'land' && (phase === 'rollout' || phase === 'clearing' || phase === 'clear' || alt < 1) ? 0 : Math.round(alt),
      hold: phase === 'play' && hazardAhead(),
      rotate: phase === 'play' && rotating && alt < 18 && !airMode && spec.goal !== 'taxi',
      checkpoint: progressText(),
      hint: phase === 'countdown' ? '預備' : phase === 'clearing' ? '好棒！' : hintText(),
      hideHint: phase === 'clear' || phase === 'fail' || phase === 'win',
      guide,
      guideHidden: phase !== 'play' && phase !== 'countdown',
      bumps: Math.max(0, 3 - hearts),
      stars: phase === 'clear' && pending ? pending.stars : undefined,
    });
  }

  function updateMarkers(t) {
    cpMeshes.forEach((item, index) => {
      const state = index < cpIndex ? 'done' : index === cpIndex ? 'now' : 'wait';
      item.torus.material.color.setHex(state === 'done' ? 0x8fbf6a : 0xf0c14a);
      item.beam.material.color.setHex(state === 'done' ? 0x8fbf6a : 0xf0c14a);
      item.beam.material.opacity = state === 'now' ? 0.55 : state === 'done' ? 0.08 : 0.22;
      const scale = state === 'now' ? 1 + Math.sin(t * 4.5) * 0.08 : state === 'done' ? 0.72 : 0.9;
      item.torus.scale.setScalar(scale);
      item.label.visible = state !== 'done';
    });
    rings.forEach((item, index) => {
      const mesh = item.mesh;
      if (!mesh) return;
      mesh.visible = index >= ringIndex;
      const active = index === ringIndex && !landing;
      mesh.userData.mat.opacity = active ? 1 : 0.38;
      mesh.userData.beam.material.opacity = active ? 0.5 : 0.12;
      const scale = active ? 1 + Math.sin(t * 3) * 0.04 : 1;
      mesh.userData.torus.scale.setScalar(scale);
    });
    for (const item of pickItems) {
      if (item.got) continue;
      const mesh = item.mesh;
      if (mesh.userData.ball) {
        mesh.userData.ball.position.y = mesh.userData.base + Math.sin(t * 2 + item.x) * 0.55;
      } else {
        mesh.position.y = (mesh.userData.base || 1.7) + Math.sin(t * 2.2 + item.x) * 0.35;
        mesh.rotation.y = t * 1.5;
      }
    }
  }

  function updateChevrons(t) {
    const show = (phase === 'play' || phase === 'countdown') && !airMode && alt < 6;
    const target = show ? currentTarget() : null;
    chevrons.forEach((mesh, index) => {
      if (!target) {
        mesh.visible = false;
        return;
      }
      const dx = target.x - x;
      const dz = target.z - z;
      const len = Math.hypot(dx, dz) || 1;
      const dist = 16 + index * 7;
      if (dist > len - 6) {
        mesh.visible = false;
        return;
      }
      mesh.visible = true;
      mesh.position.set(x + (dx / len) * dist, 0.28, z + (dz / len) * dist);
      mesh.rotation.y = Math.atan2(dx, dz);
      mesh.scale.setScalar(1 + Math.sin(t * 4 - index) * 0.08);
    });
  }

  function placeChaseCamera() {
    const fx = Math.sin(heading);
    const fz = Math.cos(heading);
    desired.set(x - fx * 24, alt + 18, z - fz * 24);
    desiredLook.set(x + fx * 12, alt + 2.4, z + fz * 12);
    camera.position.copy(desired);
    look.copy(desiredLook);
    camera.lookAt(look);
  }

  function updateCamera(dt) {
    const fx = Math.sin(heading);
    const fz = Math.cos(heading);
    const orbiting = phase === 'title' || phase === 'help' || phase === 'levels' || phase === 'hangar';
    if (orbiting) {
      orbit += dt * 0.065;
      desired.set(Math.sin(orbit) * 102 - 6, 44, Math.cos(orbit) * 78 + 36);
      desiredLook.set(-10, 5, 42);
    } else {
      const airborne = alt > 3 || airMode;
      const back = airborne ? 40 : 23;
      const up = airborne ? 16 : 18;
      const ahead = airborne ? 28 : 12;
      desired.set(x - fx * back, alt + up, z - fz * back);
      desiredLook.set(x + fx * ahead, alt + 2.2, z + fz * ahead);
    }
    if (shake > 0) {
      shake = Math.max(0, shake - dt);
      desired.x += (Math.random() - 0.5) * shake * 2.2;
      desired.y += (Math.random() - 0.5) * shake;
    }
    const k = 1 - Math.exp(-2.8 * dt);
    camera.position.lerp(desired, orbiting ? k : Math.min(1, k * 1.15));
    look.lerp(desiredLook, k);
    camera.lookAt(look);
  }

  function updateCraft(dt, control) {
    const steer = control?.steer || 0;
    const throttle = control?.throttle ?? input.peekThrottle();
    wheelSpin += speed * dt * 0.62;
    for (const wheel of wheels) {
      wheel.o.rotation.x = wheel.x + wheelSpin;
      if (wheel.o.name.includes('nose')) wheel.o.rotation.y = wheel.y - steer * 0.45;
    }
    if (noseGear) noseGear.o.rotation.y = noseGear.y - steer * 0.32;
    if (surfaces.rudder) surfaces.rudder.o.rotation.y = surfaces.rudder.y - steer * 0.35;
    if (surfaces.elevL) surfaces.elevL.o.rotation.x = surfaces.elevL.x - pitch * 0.85;
    if (surfaces.elevR) surfaces.elevR.o.rotation.x = surfaces.elevR.x - pitch * 0.85;
    if (surfaces.ailL) surfaces.ailL.o.rotation.x = surfaces.ailL.x + steer * 0.28;
    if (surfaces.ailR) surfaces.ailR.o.rotation.x = surfaces.ailR.x - steer * 0.28;
    const wantFlap = (throttle > 0.75 && cpIndex >= activeCps.length) || airMode ? 1 : 0;
    flap += (wantFlap - flap) * Math.min(1, dt * 1.8);
    if (surfaces.flapL) surfaces.flapL.o.rotation.x = surfaces.flapL.x - flap * 0.5;
    if (surfaces.flapR) surfaces.flapR.o.rotation.x = surfaces.flapR.x - flap * 0.5;

    const hot = flash > 0;
    const white = liveryColor.r > 0.94 && liveryColor.g > 0.94 && liveryColor.b > 0.94;
    for (const mat of playerMats) {
      if (hot) {
        mat.emissive.setHex(0xffc46b);
        mat.emissiveIntensity = 0.5;
      } else {
        mat.emissive.copy(liveryColor);
        mat.emissiveIntensity = white ? 0.02 : 0.18;
      }
    }
    if (flash > 0) flash -= dt;

    const live = phase === 'play' || phase === 'clearing' || phase === 'rollout';
    puffAcc += dt;
    if (live && throttle > 0.35 && speed > 8 && puffAcc > 0.05) {
      puffAcc = 0;
      const puff = puffs.find((item) => item.userData.life <= 0);
      if (puff) {
        const tail = new THREE.Vector3(0, 0.7, -7.8);
        pitchPivot.localToWorld(tail);
        puff.position.copy(tail);
        puff.material.color.setHex(0xffffff);
        puff.visible = true;
        puff.userData.life = 0.65;
        puff.userData.rise = 0.8 + Math.random() * 0.8;
        puff.scale.setScalar(1.2);
      }
    }
    for (const puff of puffs) {
      if (puff.userData.life <= 0) continue;
      puff.userData.life -= dt;
      puff.position.y += puff.userData.rise * dt;
      puff.material.opacity = Math.max(0, puff.userData.life * 0.7);
      puff.scale.setScalar(1.2 + (0.65 - puff.userData.life) * 4);
      if (puff.userData.life <= 0) puff.visible = false;
    }
  }

  const planeIcon = new Image();
  planeIcon.src = './icons/minimap-plane.svg';

  function drawMap() {
    const g = ui.mapCtx;
    const w = ui.map.width;
    const h = ui.map.height;
    g.clearRect(0, 0, w, h);
    g.fillStyle = '#8baa52';
    g.fillRect(0, 0, w, h);
    const goal = currentTarget();
    const reach = Math.max(78, Math.hypot(goal.x - x, goal.z - z) + 36);
    const scale = (w * 0.4) / reach;
    const X = (wx) => w / 2 + (wx - x) * scale;
    const Y = (wz) => h / 2 - (wz - z) * scale;
    const pads = [
      [-22, 22, -20, 220, '#575451'],
      [-58, -42, -20, 104, '#7b787c'],
      [-42, -22, -16, 0, '#7b787c'],
      [-110, -58, 0, 108, '#dddbdc'],
    ];
    for (const pad of pads) {
      g.fillStyle = pad[4];
      g.fillRect(X(pad[0]), Y(pad[3]), (pad[1] - pad[0]) * scale, (pad[3] - pad[2]) * scale);
    }
    g.strokeStyle = '#f5f3f4';
    g.lineWidth = Math.max(1.5, scale * 0.8);
    g.setLineDash([scale * 6, scale * 5]);
    g.beginPath();
    g.moveTo(X(0), Y(-14));
    g.lineTo(X(0), Y(218));
    g.stroke();
    g.setLineDash([]);
    activeCps.forEach((cp, index) => {
      g.beginPath();
      g.fillStyle = index < cpIndex ? '#f5f3f4' : index === cpIndex ? '#cbc852' : 'rgba(203,200,82,0.55)';
      g.arc(X(cp.x), Y(cp.z), index === cpIndex ? 8 : 5, 0, Math.PI * 2);
      g.fill();
    });
    rings.forEach((item, index) => {
      if (index < ringIndex) return;
      g.beginPath();
      g.lineWidth = index === ringIndex ? 3 : 2;
      g.strokeStyle = index === ringIndex ? '#cbc852' : 'rgba(203,200,82,0.7)';
      g.arc(X(item.x), Y(item.z), 8, 0, Math.PI * 2);
      g.stroke();
    });
    for (const item of pickItems) {
      if (item.got) continue;
      g.fillStyle = item.kind === 'balloon' ? '#ff9aa2' : '#cbc852';
      g.beginPath();
      g.arc(X(item.x), Y(item.z), 4, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = '#3e6495';
    g.strokeStyle = '#f5f3f4';
    g.lineWidth = 2;
    for (const mover of movers) {
      g.beginPath();
      g.arc(X(mover.slot.obj.position.x), Y(mover.slot.obj.position.z), 6, 0, Math.PI * 2);
      g.fill();
      g.stroke();
    }
    g.save();
    g.translate(X(x), Y(z));
    // +heading turns the nose toward world +X, which is map-right. Canvas
    // rotation is clockwise, so the icon (nose up) should rotate by +heading.
    g.rotate(heading);
    if (planeIcon.complete && planeIcon.naturalWidth) {
      g.drawImage(planeIcon, -17, -17, 34, 34);
    } else {
      g.fillStyle = '#3e6495';
      g.beginPath();
      g.moveTo(0, -12);
      g.lineTo(9, 10);
      g.lineTo(-9, 10);
      g.closePath();
      g.fill();
    }
    g.restore();
  }

  function followSun() {
    if (!renderer.shadowMap.enabled) return;
    const sx = Math.round(x / 5) * 5;
    const sz = Math.round(z / 5) * 5;
    sun.position.set(sx - 46, 90, sz + 24);
    sun.target.position.set(sx, 0, sz);
    sun.target.updateMatrixWorld();
  }

  function frame() {
    const rawDt = clock.getDelta();
    const dt = Math.min(0.05, rawDt);
    const t = clock.elapsedTime;
    adaptQuality(rawDt);
    let control = null;

    if (phase === 'countdown') {
      countdown -= dt;
      if (countdown > 0) ui.setCallout(String(Math.max(1, Math.ceil(countdown))), '預備');
      if (countdown <= 0) {
        phase = 'play';
        goBanner = 0.7;
        ui.setCallout('出發！', '');
        clock.getDelta();
      }
    } else if (phase === 'play') {
      control = bot ? autopilot() : input.sample(dt);
      if (goBanner > 0) {
        goBanner -= dt;
        if (goBanner <= 0) ui.setCallout(null);
      }
      if (bot) input.show(control.steer, control.throttle, control.brake);
      updateTraffic(dt);
      if (airMode) updateAir(dt, control);
      else updateGround(dt, control);
    } else if (phase === 'rollout') {
      rollout -= dt;
      speed = Math.max(0, speed - 14 * dt);
      alt = 0;
      pitch += (0 - pitch) * Math.min(1, dt * 3);
      x += Math.sin(heading) * speed * dt;
      z += Math.cos(heading) * speed * dt;
      if (rollout <= 0) finishLevel();
    } else if (phase === 'clearing') {
      control = { steer: 0, throttle: 1, brake: false };
      clearTimer -= dt;
      if (specNow().goal === 'land') {
        alt = 0;
        speed = Math.max(0, speed - 12 * dt);
      } else {
        speed = Math.max(speed, 34);
        alt += 9 * dt;
        pitch += (0.2 - pitch) * Math.min(1, dt * 2);
        x += Math.sin(heading) * speed * dt;
        z += Math.cos(heading) * speed * dt;
      }
      if (clearTimer <= 0) openClear();
    } else if (bot && phase === 'clear') {
      botClearWait += dt;
      if (botClearWait > 0.35) {
        botClearWait = 0;
        if (levelIndex >= LEVELS.length - 1) openWin();
        else beginLevel(levelIndex + 1);
      }
    }

    for (const spinner of world.spinners) {
      const spin = spinner.rate > 3 ? spinner.rate : 1.15;
      spinner.node.rotation.y += dt * spin;
    }
    const sock = world.windsock?.getObjectByName('sock-frame');
    if (sock) sock.rotation.z = Math.sin(t * 1.4) * 0.4;
    world.decor?.update(t);

    applyPose();
    updateCraft(dt, control);
    updateMarkers(t);
    updateChevrons(t);
    updateCamera(dt);
    const step = Math.hypot(x - travelX, z - travelZ);
    travelX = x;
    travelZ = z;
    const fromMotion = dt > 0.0001 ? (step / dt) * 3.6 : 0;
    const kmh = Math.max(Math.abs(speed) * 3.6, fromMotion);
    if (kmh < 0.6) travel = Math.max(0, travel - dt * 50);
    else travel += (kmh - travel) * Math.min(1, dt * 8);
    if (phase === 'play' || phase === 'countdown' || phase === 'clearing' || phase === 'pause' || phase === 'rollout') {
      updateHud();
      drawMap();
    }
    ui.setDamage(flash > 0.05);
    followSun();
    audio.update(control?.throttle || 0, phase === 'play' || phase === 'clearing' || phase === 'rollout' ? speed : 0);

    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    const fov = aspect < 0.8 ? 68 : aspect < 1.2 ? 58 : 50;
    if (camera.aspect !== aspect || camera.fov !== fov) {
      camera.aspect = aspect;
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    renderer.render(scene, camera);

    if (bot && (phase === 'play' || phase === 'countdown' || phase === 'clearing' || phase === 'rollout')) {
      fpsTime += dt;
      fpsFrames += 1;
      if (fpsTime >= 2) {
        console.log(`[bot] fps=${(fpsFrames / fpsTime).toFixed(1)} phase=${phase} L${levelIndex + 1} cp=${cpIndex} air=${airMode ? 1 : 0} ring=${ringIndex} v=${speed.toFixed(1)} alt=${alt.toFixed(1)} t=${elapsed.toFixed(1)}`);
        fpsTime = 0;
        fpsFrames = 0;
      }
    }
  }

  function togglePause() {
    if (phase === 'play') {
      phase = 'pause';
      ui.show('pause');
      audio.update(0, 0);
      touchOn();
    } else if (phase === 'pause') {
      phase = 'play';
      ui.show(null);
      touchOn();
      clock.getDelta();
    }
  }

  let prCap = coarse ? 1.5 : 2;
  let perfTime = 0;
  let perfFrames = 0;
  let perfStage = 0;
  function adaptQuality(rawDt) {
    if (perfStage >= 3 || document.hidden || (phase !== 'play' && phase !== 'countdown')) {
      perfTime = 0;
      perfFrames = 0;
      return;
    }
    perfTime += rawDt;
    perfFrames += 1;
    if (perfTime < 3) return;
    const fps = perfFrames / perfTime;
    perfTime = 0;
    perfFrames = 0;
    if (fps >= 24) return;
    if (perfStage === 0) {
      perfStage = 1;
      if (Math.min(window.devicePixelRatio || 1, prCap) > 1) {
        prCap = 1;
        resize();
        return;
      }
    }
    if (perfStage === 1) {
      perfStage = 2;
      if (renderer.shadowMap.enabled) {
        renderer.shadowMap.enabled = false;
        sun.castShadow = false;
        scene.traverse((o) => {
          if (!o.material) return;
          for (const m of [].concat(o.material)) m.needsUpdate = true;
        });
        return;
      }
    }
    if (perfStage === 2) {
      perfStage = 3;
      prCap = 0.75;
      resize();
    }
  }

  function resize() {
    const pr = Math.min(window.devicePixelRatio || 1, prCap);
    renderer.setPixelRatio(pr);
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    touchOn();
  }

  function startingLevel() {
    if (Number.isFinite(debugLevel) && debugLevel > 0) {
      return Math.min(LEVELS.length, Math.max(1, Math.round(debugLevel))) - 1;
    }
    if (spawnName === 'busbump') return 3;
    if (spawn?.air) {
      const found = LEVELS.findIndex((level) => (spawn.landing ? level.goal === 'land' : level.goal === 'rings' || level.goal === 'land'));
      return found < 0 ? 0 : found;
    }
    return 0;
  }

  function jumpToEndScreen() {
    const last = LEVELS.length - 1;
    const lvl = debugFinal ? last : startingLevel();
    const level = LEVELS[lvl];
    levelStars = [];
    for (let i = 0; i <= lvl; i += 1) levelStars[i] = debugStars;
    levelIndex = lvl;
    bumps = debugStars === 1 ? 2 : 0;
    activeCps = level.checkpoints || [];
    cpIndex = activeCps.length;
    rings = [];
    elapsed = 20;
    for (const slot of Object.values(world.traffic)) slot.obj.visible = false;
    movers.length = 0;
    applySky(lvl);
    x = 0;
    z = level.goal === 'land' ? 80 : 175;
    heading = level.goal === 'land' ? Math.PI : 0;
    speed = level.goal === 'land' ? 0 : 36;
    alt = level.goal === 'land' ? 0 : 24;
    pitch = level.goal === 'land' ? 0 : 0.2;
    rotating = level.goal !== 'land';
    airMode = level.goal === 'rings';
    applyLivery(save.livery());
    applyPose();
    placeChaseCamera();
    ui.setCallout(null);
    ui.setHudVisible(true);
    ui.setDamage(false);
    bank = lvl * 800;
    const bonus = 500 + (bumps === 0 ? 350 : 0);
    run = bonus;
    pending = {
      name: level.name,
      stars: debugStars,
      cheer: debugStars >= 3 ? '太棒了！' : debugStars === 2 ? '很好喔！' : '你做到了！',
      extra: level.yield ? yieldCopy(debugStars >= 3 && bumps === 0) : '',
      rows: [
        ['飛完了', '好棒'],
        ['碰撞', bumps ? `${bumps} 次` : '沒有'],
        ...(level.yield ? [['等巴士', debugStars >= 3 && bumps === 0 ? '有等' : '再等一次']] : []),
        ['撿到', '—'],
        ['分數', String(bank + run)],
      ],
    };
    updateHud();
    if (debugFinal) {
      bank += run;
      run = 0;
      openWin();
    } else {
      openClear();
    }
  }

  ui.bindPicks({
    level: (index) => {
      bank = 0;
      levelStars = [];
      beginLevel(index);
    },
    livery: (id) => {
      if (!save.setLivery(id)) return;
      applyLivery(id);
      ui.fillHangar(hangarMenu());
    },
    sticker: (id) => {
      if (!save.setSticker(id)) return;
      applyLivery(save.livery());
      ui.fillHangar(hangarMenu());
    },
  });

  ui.on('#btn-start', () => {
    bank = 0;
    levelStars = [];
    const picked = Number.isFinite(debugLevel) && debugLevel > 0;
    beginLevel(picked ? startingLevel() : continueIndex());
  });
  ui.on('#btn-levels', () => {
    phase = 'levels';
    ui.fillLevels(levelMenu());
    ui.show('levels');
  });
  ui.on('#btn-levels-back', () => {
    phase = 'title';
    ui.show('title');
  });
  ui.on('#btn-hangar', () => {
    phase = 'hangar';
    ui.fillHangar(hangarMenu());
    ui.show('hangar');
  });
  ui.on('#btn-hangar-back', () => {
    phase = 'title';
    ui.show('title');
  });
  ui.on('#btn-help', () => {
    helpFrom = phase === 'pause' ? 'pause' : 'title';
    if (phase === 'title' || phase === 'levels' || phase === 'hangar') phase = 'help';
    ui.show('help');
  });
  ui.on('#btn-help-back', () => {
    if (helpFrom === 'pause') {
      phase = 'pause';
      ui.show('pause');
    } else {
      phase = 'title';
      ui.show('title');
    }
  });
  ui.on('#btn-mute', () => {
    audio.resume();
    ui.setMuteLabel(audio.toggle());
  });
  ui.on('#btn-pause', () => togglePause());
  ui.on('#hud-sound', () => {
    audio.resume();
    ui.setMuteLabel(audio.toggle());
  });
  ui.on('#btn-resume', () => togglePause());
  ui.on('#btn-pause-help', () => {
    helpFrom = 'pause';
    ui.show('help');
  });
  ui.on('#btn-pause-retry', () => beginLevel(levelIndex));
  ui.on('#btn-pause-title', () => showTitle());
  ui.on('#btn-retry', () => beginLevel(levelIndex));
  ui.on('#btn-fail-title', () => showTitle());
  ui.on('#btn-next', () => {
    if (levelIndex >= LEVELS.length - 1) openWin();
    else beginLevel(levelIndex + 1);
  });
  ui.on('#btn-win-again', () => {
    bank = 0;
    levelStars = [];
    beginLevel(0);
  });
  ui.on('#btn-win-title', () => showTitle());

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && phase === 'play') togglePause();
  });

  window.__takeoff = {
    get phase() { return phase; },
    get level() { return levelIndex + 1; },
    get score() { return bank + run; },
    get cp() { return cpIndex; },
    get alt() { return alt; },
    get strikes() { return bumps; },
    get bumps() { return bumps; },
    get hearts() { return hearts; },
    get speed() { return speed; },
    get camY() { return camera.position.y; },
    get boxes() { return world.boxes; },
    place(px, pz, h = heading, v = 0) { x = px; z = pz; heading = h; speed = v; applyPose(); },
    project(ox, oy, oz) {
      const p = new THREE.Vector3(x + ox, alt + oy, z + oz);
      p.project(camera);
      return { x: p.x, y: p.y };
    },
    get x() { return x; },
    get z() { return z; },
    get heading() { return heading; },
    get rotating() { return rotating; },
    get air() { return airMode; },
    get landing() { return landing; },
    get ring() { return ringIndex; },
    get goal() { return specNow().goal; },
    get yielded() { return yielded; },
    get hullGap() { return hullGap; },
    get throttle() { return input.peekThrottle(); },
    get t() { return elapsed; },
    get bus() {
      const mover = movers.find((item) => item.id === 'bus');
      if (!mover) return null;
      return {
        x: Math.round(mover.slot.obj.position.x),
        z: Math.round(mover.slot.obj.position.z),
        t: Math.round(mover.t),
        released: mover.released,
        speed: mover.speed,
      };
    },
    get hold() { return phase === 'play' && hazardAhead(); },
    get hint() { return document.querySelector('#hud-hint-text')?.textContent || ''; },
    get muted() { return audio.muted; },
    get masterGain() { return audio.masterGain; },
    get audioState() { return audio.contextState; },
    failNow(reason = '再來一次就好') {
      if (phase !== 'play') {
        phase = 'play';
        ui.setHudVisible(true);
      }
      fail(reason);
    },
    setTraffic(id, unit, freeze = false) {
      const mover = movers.find((item) => item.id === id);
      if (!mover) return false;
      mover.t = Math.max(0, Math.min(1, unit)) * mover.len;
      mover.dir = 1;
      const u = mover.len ? mover.t / mover.len : 0;
      const px = mover.from.x + (mover.to.x - mover.from.x) * u;
      const pz = mover.from.z + (mover.to.z - mover.from.z) * u;
      const face = Math.atan2(mover.to.x - mover.from.x, mover.to.z - mover.from.z);
      mover.slot.obj.position.set(px, 0.05, pz);
      mover.slot.obj.rotation.y = face - mover.slot.nose;
      mover.slot.obj.visible = true;
      if (freeze) mover.speed = 0;
      return true;
    },
  };

  resize();
  applyPose();
  camera.position.copy(desired);

  return {
    start() {
      showTitle();
      renderer.setAnimationLoop(frame);
      if (debugWin || debugFinal) jumpToEndScreen();
      else if (bot || spawn) beginLevel(startingLevel());
    },
    togglePause,
    touchAllowed() {
      return phase === 'play' || phase === 'countdown' || phase === 'rollout';
    },
    resize,
  };
}

function emptyGroup(group) {
  for (const child of [...group.children]) {
    disposeObject(child);
    group.remove(child);
  }
}

function disposeObject(obj) {
  obj.traverse((node) => {
    if (node.geometry) node.geometry.dispose();
    const mats = node.material ? [].concat(node.material) : [];
    for (const mat of mats) {
      if (mat.map) mat.map.dispose();
      mat.dispose();
    }
  });
}

function makeCheckpoint(cp, index) {
  const group = new THREE.Group();
  group.position.set(cp.x, 0, cp.z);
  const torus = new THREE.Mesh(
    new THREE.TorusGeometry(Math.min(5.2, cp.r * 0.48), 0.22, 8, 28),
    new THREE.MeshBasicMaterial({ color: 0xf0c14a }),
  );
  torus.rotation.x = Math.PI / 2;
  torus.position.y = 0.45;
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.18, 14, 8),
    new THREE.MeshBasicMaterial({ color: 0xf0c14a, transparent: true, opacity: 0.28, depthWrite: false }),
  );
  beam.position.y = 7.2;
  const label = makeLabel(String(index + 1));
  label.position.y = 14.5;
  label.scale.set(5.2, 5.2, 1);
  group.add(torus, beam, label);
  return { group, torus, beam, label };
}

function makeRingMesh(ring, next) {
  const group = new THREE.Group();
  group.position.set(ring.x, 0, ring.z);
  const radius = Math.max(12, ring.r * 0.78);
  const mat = new THREE.MeshBasicMaterial({
    color: 0xf0c14a, transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthWrite: false,
  });
  const torus = new THREE.Mesh(new THREE.TorusGeometry(radius, 1.35, 8, 28), mat);
  const dirx = (next ? next.x : ring.x) - ring.x;
  const dirz = (next ? next.z : ring.z + 50) - ring.z;
  torus.rotation.y = Math.atan2(dirx, dirz || 1);
  torus.position.y = ring.y;
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xf0c14a, transparent: true, opacity: 0.2, depthWrite: false,
  });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, Math.max(10, ring.y), 6), beamMat);
  beam.position.y = ring.y / 2;
  group.add(torus, beam);
  for (let k = 0; k < 5; k += 1) {
    const puff = new THREE.Mesh(
      new THREE.IcosahedronGeometry(3.1, 0),
      new THREE.MeshLambertMaterial({ color: 0xf7f4ef }),
    );
    const a = (k / 5) * Math.PI * 2;
    puff.position.set(Math.cos(a) * radius, Math.sin(a) * radius, 0);
    torus.add(puff);
  }
  group.userData.torus = torus;
  group.userData.mat = mat;
  group.userData.beam = beam;
  return group;
}

function makePickup(item, index) {
  if (item.kind === 'balloon') {
    const colors = [0xff9aa2, 0x8ec8ff, 0xffe08a, 0xb6e38a, 0xffc4a3];
    const group = new THREE.Group();
    const ball = new THREE.Mesh(
      new THREE.SphereGeometry(2.35, 14, 12),
      new THREE.MeshLambertMaterial({ color: colors[index % colors.length] }),
    );
    ball.position.y = item.y;
    const rope = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.05, Math.max(4, item.y - 1), 5),
      new THREE.MeshLambertMaterial({ color: 0xf5f3f4 }),
    );
    rope.position.y = Math.max(2, (item.y - 1) / 2);
    group.add(ball, rope);
    group.position.set(item.x, 0, item.z);
    group.userData.ball = ball;
    group.userData.base = item.y;
    return group;
  }
  const mesh = new THREE.Mesh(
    new THREE.OctahedronGeometry(1.45, 0),
    new THREE.MeshBasicMaterial({ color: 0xf0c14a }),
  );
  mesh.position.set(item.x, item.y || 1.7, item.z);
  mesh.userData.base = item.y || 1.7;
  return mesh;
}

function makeLabel(text) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const g = canvas.getContext('2d');
  g.fillStyle = 'rgba(40, 47, 63, 0.9)';
  g.beginPath();
  g.arc(64, 64, 56, 0, Math.PI * 2);
  g.fill();
  g.lineWidth = 8;
  g.strokeStyle = '#f0c14a';
  g.stroke();
  g.fillStyle = '#f6f3ec';
  g.font = '700 68px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 64, 70);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  sprite.scale.set(3.6, 3.6, 1);
  return sprite;
}

function makePuff() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const g = canvas.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  grd.addColorStop(0, 'rgba(255,255,255,0.75)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

function stickerTexture(kind) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const g = canvas.getContext('2d');
  g.clearRect(0, 0, 128, 128);
  if (kind === 'star') {
    g.fillStyle = '#cbc852';
    g.strokeStyle = '#9b855d';
    g.lineWidth = 6;
    g.beginPath();
    for (let i = 0; i < 10; i += 1) {
      const radius = i % 2 === 0 ? 52 : 22;
      const a = -Math.PI / 2 + i * Math.PI / 5;
      const px = 64 + Math.cos(a) * radius;
      const py = 64 + Math.sin(a) * radius;
      if (i === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.closePath();
    g.fill();
    g.stroke();
  } else if (kind === 'heart') {
    g.fillStyle = '#ff9aa2';
    g.strokeStyle = '#9b855d';
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo(64, 108);
    g.bezierCurveTo(20, 78, 14, 46, 36, 36);
    g.bezierCurveTo(52, 28, 64, 42, 64, 52);
    g.bezierCurveTo(64, 42, 76, 28, 92, 36);
    g.bezierCurveTo(114, 46, 108, 78, 64, 108);
    g.fill();
    g.stroke();
  } else {
    g.fillStyle = '#f5f3f4';
    g.strokeStyle = '#3a4d6b';
    g.lineWidth = 6;
    g.beginPath();
    g.arc(46, 74, 24, 0, Math.PI * 2);
    g.arc(84, 74, 20, 0, Math.PI * 2);
    g.arc(64, 52, 22, 0, Math.PI * 2);
    g.fill();
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
