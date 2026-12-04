import * as THREE from 'three';
import {
  START, CHECKPOINTS, LEVELS, TRAFFIC, SPAWNS, onPavement, onRunway, wrapAngle, clampInBounds,
} from './course.js';
import { formatTime, wantsTouch } from './ui.js';
import { yawRate, smoothSteer, taxiCap, pointExit, segmentExitCircle } from './handling.js';

const ROTATE_SPEED = 34;
const WING = 6.15;
const FUSE_HALF = 7.2;

export function createGame({ renderer, scene, camera, world, assets, ui, input, audio, coarse }) {
  const query = new URLSearchParams(location.search);
  const bot = query.has('bot');
  const nocollide = query.get('nocollide') === '1';
  const debugLevel = Number(query.get('level'));
  const debugWin = query.get('win') === '1';
  const debugFinal = query.get('final') === '1';
  const debugStars = Math.min(3, Math.max(1, Math.round(Number(query.get('stars')) || 3)));
  const spawnName = query.get('spawn');
  const spawn = SPAWNS[spawnName] || null;

  const sky = new THREE.Color(0xc5dff2);
  scene.background = sky;
  scene.fog = new THREE.Fog(sky, 180, 540);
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

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(5.1, 6.05, 32),
    new THREE.MeshBasicMaterial({
      color: 0xf0c14a, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false,
    }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.14;
  scene.add(ring);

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

  const cpMeshes = CHECKPOINTS.map((cp, index) => {
    const group = new THREE.Group();
    group.position.set(cp.x, 0, cp.z);
    const torus = new THREE.Mesh(
      new THREE.TorusGeometry(Math.min(4.8, cp.r * 0.5), 0.18, 8, 28),
      new THREE.MeshBasicMaterial({ color: 0xf0c14a }),
    );
    torus.rotation.x = Math.PI / 2;
    torus.position.y = 0.4;
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.16, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xf0c14a, transparent: true, opacity: 0.28, depthWrite: false }),
    );
    beam.position.y = 4.3;
    const label = makeLabel(String(index + 1));
    label.position.y = 8.6;
    group.add(torus, beam, label);
    scene.add(group);
    return { group, torus, beam, label };
  });

  const puffTex = makePuff();
  const puffs = Array.from({ length: 16 }, () => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: puffTex, transparent: true, depthWrite: false,
    }));
    sprite.visible = false;
    sprite.userData.life = 0;
    scene.add(sprite);
    return sprite;
  });

  let phase = 'title';
  let helpFrom = 'title';
  let levelIndex = 0;
  let bank = 0;
  let run = 0;
  let timeLeft = LEVELS[0].time;
  let strikes = 0;
  let cpIndex = 0;
  let cpBest = Infinity;
  let cpInside = 0;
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

  function touchOn() {
    const live = phase === 'play' || phase === 'countdown';
    document.body.classList.toggle('show-touch', wantsTouch() && live);
  }

  function applySky(index) {
    const sets = [
      [0xc5dff2, 0xfff3e2, 0xe8f3fb],
      [0xb9d6ee, 0xfff7ec, 0xe7f2fb],
      [0xf3d2aa, 0xffe0b5, 0xf8e2c8],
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
    pitchPivot.rotation.z = -lastSteer * 0.1;
    ring.position.set(x, 0.14, z);
    ring.visible = alt < 1.5;
    arrow.visible = alt < 6;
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
    for (const item of spec.traffic) {
      const def = TRAFFIC[item.id];
      const slot = world.traffic[item.id];
      movers.push({
        id: item.id,
        slot,
        from: def.from,
        to: def.to,
        speed: item.speed,
        r: def.r,
        len: Math.hypot(def.to.x - def.from.x, def.to.z - def.from.z),
        t: 0,
        dir: 1,
      });
      slot.obj.visible = true;
    }
  }

  function beginLevel(index) {
    levelIndex = index;
    const spec = LEVELS[index];
    timeLeft = spec.time;
    strikes = 0;
    cpIndex = 0;
    cpBest = Infinity;
    cpInside = 0;
    accuracySum = 0;
    run = 0;
    x = START.x;
    z = START.z;
    heading = START.heading;
    speed = 0;
    alt = 0;
    pitch = 0;
    rotating = false;
    appliedSteer = 0;
    invuln = 0;
    pressLatch = 0;
    flash = 0;
    countdown = 3;
    goBanner = 0;
    botNoted = false;
    botClearWait = 0;
    input.setThrottle(0);
    resetMovers(spec);
    if (spawn) {
      x = spawn.x;
      z = spawn.z;
      heading = spawn.heading;
      if (Number.isFinite(spawn.cp)) {
        cpIndex = Math.max(0, Math.min(CHECKPOINTS.length, spawn.cp));
        cpBest = Infinity;
        cpInside = 0;
      }
    }
    applySky(index);
    applyPose();
    placeChaseCamera();
    phase = spawn ? 'play' : 'countdown';
    if (spawn) {
      countdown = 0;
      goBanner = 0;
    }
    ui.show(null);
    ui.setHudVisible(true);
    if (spawn) ui.setCallout(null);
    else ui.setCallout('3', '倒數結束就開始計時');
    touchOn();
    audio.resume();
    clock.getDelta();
  }

  function showTitle() {
    phase = 'title';
    x = START.x;
    z = START.z;
    heading = START.heading;
    speed = 0;
    alt = 0;
    pitch = 0;
    rotating = false;
    for (const slot of Object.values(world.traffic)) slot.obj.visible = false;
    movers.length = 0;
    applySky(0);
    applyPose();
    ui.setHudVisible(false);
    ui.setCallout(null);
    ui.setDamage(false);
    ui.show('title');
    ui.setMuteLabel(audio.muted);
    touchOn();
  }

  function fail(reason) {
    if (phase !== 'play') return;
    updateHud();
    phase = 'fail';
    audio.fail();
    ui.setCallout(null);
    ui.fillFail(reason, [
      ['受損', `${strikes}／3`],
      ['本關分數', String(run)],
      ['已計入總分', String(bank)],
      ['失敗說明', '本關分數不保留'],
    ]);
    ui.show('fail');
    touchOn();
    if (bot) console.log(`[bot] FAIL L${levelIndex + 1} ${reason} score=${bank + run}`);
  }

  function finishLevel() {
    const acc = cpIndex ? accuracySum / cpIndex : 1;
    const timeBonus = Math.round(Math.max(0, timeLeft) * 18);
    const accBonus = Math.round(acc * 280);
    const clean = strikes === 0 ? 350 : 0;
    const takeoffBonus = 500;
    run += timeBonus + accBonus + clean + takeoffBonus;
    pending = {
      name: LEVELS[levelIndex].name,
      timeBonus,
      accBonus,
      clean,
      takeoffBonus,
    };
    const spec = LEVELS[levelIndex];
    const timeFrac = Math.max(0, timeLeft) / spec.time;
    // ★1 lift off, ★2 no damage, ★3 no damage + time left + accurate route
    pending.stars = 1 + (strikes === 0 ? 1 : 0) + (strikes === 0 && timeFrac >= 0.25 && acc >= 0.55 ? 1 : 0);
    levelStars[levelIndex] = pending.stars;
    phase = 'clearing';
    clearTimer = 1.2;
    audio.success();
  }

  function openClear() {
    bank += run;
    const total = bank;
    run = 0;
    phase = 'clear';
    ui.fillClear({
      title: pending.name,
      stars: pending.stars,
      last: levelIndex >= LEVELS.length - 1,
      rows: [
        ['時間獎勵', `+${pending.timeBonus}`],
        ['路線準確', `+${pending.accBonus}`],
        ['全程無受損', pending.clean ? `+${pending.clean}` : '—'],
        ['起飛獎勵', `+${pending.takeoffBonus}`],
        ['目前總分', String(total)],
      ],
    });
    ui.show('clear');
    ui.setCallout(null);
    updateHud();
    touchOn();
  }

  function openWin() {
    phase = 'win';
    ui.fillWin(bank, levelStars.reduce((a, b) => a + (b || 0), 0), LEVELS.length * 3);
    ui.show('win');
    ui.setHudVisible(false);
    touchOn();
    if (bot && !botNoted) {
      botNoted = true;
      console.log(`[bot] WIN score=${bank}`);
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

  /** Deepest overlap with a building, parked aircraft, or moving vehicle. Lights and cones are not in this list. */
  function deepestHit(seg) {
    if (alt > 9) return null;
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
      consider(segmentExitCircle(seg.ax, seg.az, seg.bx, seg.bz, circle.x, circle.z, circle.r + 0.4));
    }
    for (const mover of movers) {
      consider(segmentExitCircle(
        seg.ax, seg.az, seg.bx, seg.bz,
        mover.slot.obj.position.x, mover.slot.obj.position.z,
        mover.r + WING,
      ));
    }
    return worst;
  }

  function pushOutOfColliders() {
    for (let step = 0; step < 6; step += 1) {
      const hit = deepestHit(segment());
      if (!hit) return;
      x += hit.nx * (hit.pen + 0.85);
      z += hit.nz * (hit.pen + 0.85);
    }
  }

  /** Solid contact: always shove the plane out. Damage only on a fresh, fast first contact. */
  function resolveContact(dt) {
    const hit = deepestHit(segment());
    if (!hit) {
      pressLatch = Math.max(0, pressLatch - dt);
      return null;
    }
    const fx = Math.sin(heading);
    const fz = Math.cos(heading);
    const closing = Math.max(0, -(fx * hit.nx + fz * hit.nz) * speed);
    const first = pressLatch <= 0;
    pushOutOfColliders();
    speed *= first ? 0.45 : 0.15;
    pressLatch = 0.6;
    return { closing, first };
  }

  function strike() {
    strikes += 1;
    speed *= 0.35;
    invuln = 1.5;
    flash = 0.42;
    shake = 0.38;
    audio.hit();
    if (navigator.vibrate) navigator.vibrate(36);
    if (strikes >= 3) fail('機體受損過重，航班取消。');
  }

  function updateTraffic(dt) {
    for (const mover of movers) {
      mover.t += mover.dir * mover.speed * dt;
      if (mover.t > mover.len) {
        mover.t = mover.len;
        mover.dir = -1;
      } else if (mover.t < 0) {
        mover.t = 0;
        mover.dir = 1;
      }
      const u = mover.len ? mover.t / mover.len : 0;
      const px = mover.from.x + (mover.to.x - mover.from.x) * u;
      const pz = mover.from.z + (mover.to.z - mover.from.z) * u;
      const face = Math.atan2((mover.to.x - mover.from.x) * mover.dir, (mover.to.z - mover.from.z) * mover.dir);
      const obj = mover.slot.obj;
      obj.position.set(px, 0.05, pz);
      obj.rotation.y = face - mover.slot.nose;
      mover.slot.spin = (mover.slot.spin || 0) + mover.speed * dt * 1.7;
      for (const wheel of mover.slot.wheels) wheel.rotation.x = mover.slot.spin;
    }
  }

  function hazardAhead() {
    const fx = Math.sin(heading);
    const fz = Math.cos(heading);
    for (const mover of movers) {
      const dx = mover.slot.obj.position.x - x;
      const dz = mover.slot.obj.position.z - z;
      const ahead = dx * fx + dz * fz;
      const lat = Math.abs(dx * Math.cos(heading) - dz * Math.sin(heading));
      if (ahead > 1 && ahead < 28 && lat < 11) return true;
    }
    return false;
  }

  function autopilot() {
    const done = cpIndex >= CHECKPOINTS.length;
    const next = done ? { x: 0, z: Math.max(z + 100, 210) } : CHECKPOINTS[cpIndex];
    const diff = wrapAngle(Math.atan2(next.x - x, next.z - z) - heading);
    let steer = Math.max(-1, Math.min(1, diff * 1.5));
    let throttle = Math.abs(diff) > 0.65 ? 0.18 : 0.6;
    let brake = false;
    if (done && Math.abs(wrapAngle(heading)) < 0.26 && Math.abs(x) < 11) throttle = 1;
    const fx = Math.sin(heading);
    const fz = Math.cos(heading);
    for (const mover of movers) {
      const dx = mover.slot.obj.position.x - x;
      const dz = mover.slot.obj.position.z - z;
      const ahead = dx * fx + dz * fz;
      const lat = Math.abs(dx * Math.cos(heading) - dz * Math.sin(heading));
      if (ahead > 0 && ahead < 22 && lat < 9.5) {
        brake = true;
        throttle = 0;
        steer *= 0.15;
      }
    }
    return { steer, throttle, brake };
  }

  function updatePlay(dt, control) {
    appliedSteer = smoothSteer(appliedSteer, control.steer, dt);
    lastSteer = appliedSteer;
    heading = wrapAngle(heading + appliedSteer * yawRate(speed) * dt);

    const paved = onPavement(x, z);
    const cpDone = cpIndex >= CHECKPOINTS.length;
    const aligned = Math.abs(wrapAngle(heading)) < 0.32 && Math.abs(x) < 13;
    const rolling = cpDone && onRunway(x, z) && aligned;
    let maxSpeed = rolling || alt > 1 ? 66 : taxiCap(control.throttle);
    if (alt < 1.2 && !paved) maxSpeed = Math.min(maxSpeed, 3.2);
    if (control.brake) maxSpeed = 0;

    let accel = (rolling || alt > 1 ? 8.2 : 4.8) * control.throttle - speed * 0.12;
    if (control.brake) accel -= 18;
    speed = Math.max(0, Math.min(72, speed + accel * dt));
    if (!rolling && alt < 1 && speed > maxSpeed) speed = Math.max(maxSpeed, speed - 10 * dt);

    x += Math.sin(heading) * speed * dt;
    z += Math.cos(heading) * speed * dt;
    if (alt < 8) {
      const held = clampInBounds(x, z);
      if (held.hit) {
        x = held.x;
        z = held.z;
        speed *= 0.5;
      }
    }

    if (rolling && control.throttle > 0.86 && speed >= ROTATE_SPEED) rotating = true;
    if (rotating) {
      alt += Math.max(0, (speed - 26) * 0.95) * dt;
      pitch += (0.22 - pitch) * Math.min(1, dt * 2.4);
    } else {
      alt = Math.max(0, alt - 9 * dt);
      const noseUp = rolling ? Math.max(0, (speed - (ROTATE_SPEED - 8)) / 36) : 0;
      pitch += (noseUp - pitch) * Math.min(1, dt * 3);
    }

    if (phase === 'play' && cpIndex < CHECKPOINTS.length) {
      const cp = CHECKPOINTS[cpIndex];
      const dist = Math.hypot(cp.x - x, cp.z - z);
      let pass = false;
      if (dist <= cp.r) {
        cpBest = Math.min(cpBest, dist);
        // Dead-centre counts at once; stopping inside the ring for a moment also counts.
        cpInside += dt;
        if (dist <= 3 || (speed < 1.5 && cpInside > 0.6)) pass = true;
      } else if (cpBest < Infinity) {
        pass = true;
      }
      if (pass) {
        const acc = 1 - cpBest / cp.r;
        accuracySum += acc;
        run += Math.round(90 + acc * 80);
        cpIndex += 1;
        cpBest = Infinity;
        cpInside = 0;
        audio.checkpoint();
      }
    }

    if (invuln > 0) invuln -= dt;
    if (!nocollide && phase === 'play') {
      const contact = resolveContact(dt);
      // Only a fresh hit above ~4 m/s counts. Holding throttle against a wall never adds more hits.
      if (contact && contact.first && contact.closing > 4 && invuln <= 0) strike();
    }

    if (phase === 'play') {
      timeLeft -= dt;
      if (timeLeft <= 0) {
        timeLeft = 0;
        fail('超過時限，錯過起飛時段。');
      }
    }

    if (phase === 'play' && rotating && alt > 18 && z > 148 && Math.abs(x) < 40) finishLevel();
  }

  function hintText() {
    if (alt < 1.2 && !onPavement(x, z)) return '快回到鋪面';
    if (cpIndex >= CHECKPOINTS.length) {
      if (Math.abs(wrapAngle(heading)) > 0.32 || Math.abs(x) > 13) return '對準跑道中線';
      if (rotating || alt > 2) return '保持機頭朝前';
      return '油門推滿，起飛';
    }
    if (hazardAhead()) return '前面有車，先讓行';
    return '跟著黃線走';
  }

  function updateHud() {
    const spec = LEVELS[levelIndex];
    const guideTarget = cpIndex < CHECKPOINTS.length ? CHECKPOINTS[cpIndex] : { x: 0, z: z + 70 };
    const guide = wrapAngle(Math.atan2(guideTarget.x - x, guideTarget.z - z) - heading);
    ui.setFlight({
      level: spec.name,
      flight: spec.flight,
      time: formatTime(timeLeft),
      urgent: phase === 'play' && timeLeft < 15,
      score: bank + run,
      speed: Math.round(Math.abs(speed) * 3.6),
      throttle: Math.round(input.peekThrottle() * 100),
      alt: Math.round(alt),
      hold: phase === 'play' && hazardAhead(),
      rotate: phase === 'play' && rotating && alt < 20,
      checkpoint: `檢查點 ${Math.min(cpIndex, CHECKPOINTS.length)}／${CHECKPOINTS.length}`,
      hint: phase === 'countdown' ? '倒數結束就開始計時' : phase === 'clearing' ? '起飛了' : hintText(),
      hideHint: phase === 'clear' || phase === 'fail' || phase === 'win',
      guide,
      guideHidden: phase !== 'play',
      strikes,
      stars: phase === 'clear' && pending ? pending.stars : undefined,
    });
  }

  function updateMarkers(t) {
    cpMeshes.forEach((item, index) => {
      const state = index < cpIndex ? 'done' : index === cpIndex ? 'now' : 'wait';
      item.torus.material.color.setHex(state === 'done' ? 0x8fbf6a : 0xf0c14a);
      item.beam.material.color.setHex(state === 'done' ? 0x8fbf6a : 0xf0c14a);
      item.beam.material.opacity = state === 'now' ? 0.5 : state === 'done' ? 0.1 : 0.22;
      const scale = state === 'now' ? 1 + Math.sin(t * 4.5) * 0.07 : state === 'done' ? 0.7 : 0.88;
      item.torus.scale.setScalar(scale);
      item.label.visible = state !== 'done';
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
    if (phase === 'title' || phase === 'help') {
      orbit += dt * 0.065;
      desired.set(Math.sin(orbit) * 102 - 6, 44, Math.cos(orbit) * 78 + 36);
      desiredLook.set(-10, 5, 42);
    } else {
      const airborne = alt > 3;
      const back = airborne ? 32 : 23;
      const up = airborne ? 15 : 19;
      desired.set(x - fx * back, alt + up, z - fz * back);
      desiredLook.set(x + fx * 11, alt + 2.1, z + fz * 11);
    }
    if (shake > 0) {
      shake = Math.max(0, shake - dt);
      desired.x += (Math.random() - 0.5) * shake * 3;
      desired.y += (Math.random() - 0.5) * shake;
    }
    const k = 1 - Math.exp(-2.8 * dt);
    camera.position.lerp(desired, phase === 'title' ? k : Math.min(1, k * 1.15));
    look.lerp(desiredLook, k);
    camera.lookAt(look);
  }

  function updateCraft(dt, control) {
    const steer = control?.steer || 0;
    const throttle = control?.throttle ?? input.peekThrottle();
    wheelSpin += speed * dt * 0.62;
    for (const wheel of wheels) {
      wheel.o.rotation.x = wheel.x + wheelSpin;
      if (wheel.o.name.includes('nose')) wheel.o.rotation.y = wheel.y - steer * 0.5;
    }
    if (noseGear) noseGear.o.rotation.y = noseGear.y - steer * 0.35;
    if (surfaces.rudder) surfaces.rudder.o.rotation.y = surfaces.rudder.y - steer * 0.42;
    if (surfaces.elevL) surfaces.elevL.o.rotation.x = surfaces.elevL.x - pitch * 0.85;
    if (surfaces.elevR) surfaces.elevR.o.rotation.x = surfaces.elevR.x - pitch * 0.85;
    if (surfaces.ailL) surfaces.ailL.o.rotation.x = surfaces.ailL.x + steer * 0.22;
    if (surfaces.ailR) surfaces.ailR.o.rotation.x = surfaces.ailR.x - steer * 0.22;
    const wantFlap = throttle > 0.75 && cpIndex >= CHECKPOINTS.length ? 1 : 0;
    flap += (wantFlap - flap) * Math.min(1, dt * 1.8);
    if (surfaces.flapL) surfaces.flapL.o.rotation.x = surfaces.flapL.x - flap * 0.5;
    if (surfaces.flapR) surfaces.flapR.o.rotation.x = surfaces.flapR.x - flap * 0.5;

    const hot = flash > 0;
    for (const mat of playerMats) {
      mat.emissive.setHex(hot ? 0xff4428 : 0x000000);
      mat.emissiveIntensity = hot ? 0.65 : 0;
    }
    if (flash > 0) flash -= dt;

    const live = phase === 'play' || phase === 'clearing';
    puffAcc += dt;
    if (live && throttle > 0.4 && speed > 6 && puffAcc > 0.045) {
      puffAcc = 0;
      const puff = puffs.find((item) => item.userData.life <= 0);
      if (puff) {
        const tail = new THREE.Vector3(0, 0.7, -7.8);
        pitchPivot.localToWorld(tail);
        puff.position.copy(tail);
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
    const goal = cpIndex < CHECKPOINTS.length ? CHECKPOINTS[cpIndex] : { x: 0, z: z + 50 };
    const reach = Math.max(78, Math.hypot(goal.x - x, goal.z - z) + 34);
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
    CHECKPOINTS.forEach((cp, index) => {
      g.beginPath();
      g.fillStyle = index < cpIndex ? '#f5f3f4' : index === cpIndex ? '#cbc852' : 'rgba(203,200,82,0.55)';
      g.arc(X(cp.x), Y(cp.z), index === cpIndex ? 8 : 5, 0, Math.PI * 2);
      g.fill();
      if (index === cpIndex) {
        g.lineWidth = 3;
        g.strokeStyle = '#9b855d';
        g.stroke();
      }
    });
    g.fillStyle = '#b94c34';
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
    g.rotate(-heading);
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
    const dt = Math.min(0.083, rawDt);
    const t = clock.elapsedTime;
    adaptQuality(rawDt);
    let control = null;

    if (phase === 'countdown') {
      countdown -= dt;
      const spec = LEVELS[levelIndex];
      if (countdown > 0) ui.setCallout(String(Math.max(1, Math.ceil(countdown))), '倒數結束就開始計時');
      if (countdown <= 0) {
        phase = 'play';
        goBanner = 0.85;
        ui.setCallout('滑行！', '');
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
      updatePlay(dt, control);
    } else if (phase === 'clearing') {
      control = { steer: 0, throttle: 1, brake: false };
      clearTimer -= dt;
      speed = Math.max(speed, 34);
      alt += 9 * dt;
      pitch += (0.2 - pitch) * Math.min(1, dt * 2);
      x += Math.sin(heading) * speed * dt;
      z += Math.cos(heading) * speed * dt;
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
    updateCamera(dt);
    if (phase === 'play' || phase === 'countdown' || phase === 'clearing' || phase === 'pause') {
      updateHud();
      drawMap();
    }
    ui.setDamage(flash > 0.05);
    followSun();
    audio.update(control?.throttle || 0, phase === 'play' || phase === 'clearing' ? speed : 0);

    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    const fov = aspect < 0.8 ? 68 : aspect < 1.2 ? 58 : 50;
    if (camera.aspect !== aspect || camera.fov !== fov) {
      camera.aspect = aspect;
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    renderer.render(scene, camera);

    if (bot && (phase === 'play' || phase === 'countdown' || phase === 'clearing')) {
      fpsTime += dt;
      fpsFrames += 1;
      if (fpsTime >= 2) {
        console.log(`[bot] fps=${(fpsFrames / fpsTime).toFixed(1)} phase=${phase} L${levelIndex + 1} cp=${cpIndex} v=${speed.toFixed(1)} alt=${alt.toFixed(1)} t=${timeLeft.toFixed(1)} score=${bank + run}`);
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

  // Cheap auto-quality: if play stays under ~24 fps, drop resolution, then shadows.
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
    if (!Number.isFinite(debugLevel)) return 0;
    return Math.min(LEVELS.length, Math.max(1, Math.round(debugLevel))) - 1;
  }

  /** QA shortcut: ?win=1[&level=N][&stars=1..3] opens the level-complete screen, ?final=1 the total-stars screen. */
  function jumpToEndScreen() {
    const last = LEVELS.length - 1;
    const lvl = debugFinal ? last : startingLevel();
    const spec = LEVELS[lvl];
    levelStars = [];
    for (let i = 0; i <= lvl; i += 1) levelStars[i] = debugStars;
    levelIndex = lvl;
    strikes = debugStars === 1 ? 1 : 0;
    cpIndex = CHECKPOINTS.length;
    timeLeft = spec.time * (debugStars === 3 ? 0.4 : 0.1);
    for (const slot of Object.values(world.traffic)) slot.obj.visible = false;
    movers.length = 0;
    applySky(lvl);
    x = 0;
    z = 175;
    heading = 0;
    speed = 36;
    alt = 24;
    pitch = 0.2;
    rotating = true;
    applyPose();
    placeChaseCamera();
    ui.setCallout(null);
    ui.setHudVisible(true);
    ui.setDamage(false);
    bank = lvl * 1500;
    pending = {
      name: spec.name,
      timeBonus: Math.round(timeLeft * 18),
      accBonus: debugStars === 3 ? 240 : 150,
      clean: strikes === 0 ? 350 : 0,
      takeoffBonus: 500,
      stars: debugStars,
    };
    run = pending.timeBonus + pending.accBonus + pending.clean + pending.takeoffBonus;
    updateHud();
    if (debugFinal) {
      bank += run;
      run = 0;
      openWin();
    } else {
      openClear();
    }
  }

  ui.on('#btn-start', () => {
    bank = 0;
    levelStars = [];
    beginLevel(startingLevel());
  });
  ui.on('#btn-help', () => {
    helpFrom = phase === 'pause' ? 'pause' : 'title';
    if (phase === 'title') phase = 'help';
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

  const startSeg = {
    ax: START.x - Math.sin(START.heading) * FUSE_HALF,
    az: START.z - Math.cos(START.heading) * FUSE_HALF,
    bx: START.x + Math.sin(START.heading) * FUSE_HALF,
    bz: START.z + Math.cos(START.heading) * FUSE_HALF,
  };
  if (world.boxes.some((box) => startSeg.bx > box.minX && startSeg.ax < box.maxX && START.z > box.minZ && START.z < box.maxZ)) {
    console.warn('起點可能卡在建築裡');
  }

  window.__takeoff = {
    get phase() { return phase; },
    get level() { return levelIndex + 1; },
    get score() { return bank + run; },
    get cp() { return cpIndex; },
    get alt() { return alt; },
    get strikes() { return strikes; },
    get speed() { return speed; },
    get camY() { return camera.position.y; },
    get boxes() { return world.boxes; },
    place(px, pz, h = heading, v = 0) { x = px; z = pz; heading = h; speed = v; applyPose(); },
    get x() { return x; },
    get z() { return z; },
    get heading() { return heading; },
    get rotating() { return rotating; },
    get hold() { return phase === 'play' && hazardAhead(); },
    get hint() { return document.querySelector('#hud-hint-text')?.textContent || ''; },
    get muted() { return audio.muted; },
    get masterGain() { return audio.masterGain; },
    get audioState() { return audio.contextState; },
    failNow(reason = '超過時限，錯過起飛時段。') {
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
      return phase === 'play' || phase === 'countdown';
    },
    resize,
  };
}

function makeLabel(text) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const g = canvas.getContext('2d');
  g.fillStyle = 'rgba(18, 26, 38, 0.9)';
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
  const tex = new THREE.CanvasTexture(canvas);
  return tex;
}
