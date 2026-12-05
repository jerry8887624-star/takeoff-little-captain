import * as THREE from 'three';
import { TILES, cellsOf, TAXI_LINE, RUNWAY_LINE } from './course.js';
import { instanceOf } from './load.js';
import { addDecor } from './decor.js';
import { isLite } from './lite.js';

const SPIN = new Set(['fan-l', 'fan-r', 'prop-l', 'prop-r', 'rotor-main', 'rotor-tail', 'beacon-head', 'radar-head']);
const BOXES = new Set(['terminal', 'facade', 'lounge', 'bridge', 'tower', 'hangar', 'cargo', 'firestation', 'hotel', 'tank', 'radar']);

function cloneVehicle(assets, key, x, z, heading, y = 0.05) {
  const src = assets[key];
  const obj = src.clone(true);
  obj.position.set(x, y, z);
  obj.rotation.y = heading - (src.userData.noseYaw || 0);
  obj.userData.noseYaw = src.userData.noseYaw || 0;
  obj.userData.asset = key;
  return obj;
}

function placeProp(assets, key, x, z, ry = 0, y = 0) {
  const obj = assets[key].clone(true);
  obj.position.set(x, y, z);
  obj.rotation.y = ry;
  obj.userData.asset = key;
  return obj;
}

function addBox(boxes, obj, inset = 0.7) {
  const box = new THREE.Box3().setFromObject(obj);
  if (box.max.y - box.min.y < 1.2) return;
  const minX = box.min.x + inset;
  const maxX = box.max.x - inset;
  const minZ = box.min.z + inset;
  const maxZ = box.max.z - inset;
  if (maxX - minX < 1 || maxZ - minZ < 1) return;
  boxes.push({ minX, maxX, minZ, maxZ, h: box.max.y });
}

function markings(scene) {
  const yellow = new THREE.MeshBasicMaterial({ color: 0xf0c14a });
  const white = new THREE.MeshBasicMaterial({ color: 0xf4f1ea });
  yellow.polygonOffset = true;
  yellow.polygonOffsetFactor = -2;
  white.polygonOffset = true;
  white.polygonOffsetFactor = -2;

  const dashes = (points, material, width, dash, gap) => {
    const pts = [];
    for (let i = 1; i < points.length; i += 1) {
      const ax = points[i - 1][0];
      const az = points[i - 1][1];
      const bx = points[i][0];
      const bz = points[i][1];
      const len = Math.hypot(bx - ax, bz - az) || 1;
      const ry = Math.atan2(bx - ax, bz - az);
      const step = dash + gap;
      for (let d = 0; d < len; d += step) {
        const t = (d + dash / 2) / len;
        if (t >= 1) break;
        pts.push({ x: ax + (bx - ax) * t, y: 0.1, z: az + (bz - az) * t, ry });
      }
    }
    if (!pts.length) return;
    const geo = new THREE.BoxGeometry(width, 0.04, dash);
    const mesh = new THREE.InstancedMesh(geo, material, pts.length);
    mesh.frustumCulled = false;
    const dummy = new THREE.Object3D();
    pts.forEach((p, i) => {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.y = p.ry;
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    scene.add(mesh);
  };

  dashes(TAXI_LINE, yellow, 0.55, 2.4, 1.5);
  dashes(RUNWAY_LINE, white, 0.5, 3.2, 2.2);

  const edgeGeo = new THREE.BoxGeometry(0.45, 0.035, 228);
  for (const x of [-20.6, 20.6]) {
    const edge = new THREE.Mesh(edgeGeo, white);
    edge.position.set(x, 0.1, 98);
    scene.add(edge);
  }
  for (let i = 0; i < 8; i += 1) {
    if (i % 2) continue;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.04, 16), white);
    stripe.position.set(-19.25 + i * 5.5, 0.1, -8);
    scene.add(stripe);
  }

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const g = canvas.getContext('2d');
  g.clearRect(0, 0, 256, 512);
  g.fillStyle = '#f4f1ea';
  g.font = '700 210px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('36', 128, 250);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const num = new THREE.Mesh(
    new THREE.PlaneGeometry(10, 20),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide }),
  );
  num.rotation.x = -Math.PI / 2;
  num.rotation.z = Math.PI;
  num.position.set(0, 0.12, 14);
  scene.add(num);
}

function fenceRuns() {
  const out = [];
  for (let z = -20; z <= 140; z += 4) out.push({ x: -146, y: 0, z, ry: Math.PI / 2 });
  for (let z = 20; z <= 180; z += 4) out.push({ x: 78, y: 0, z, ry: Math.PI / 2 });
  for (let x = -146; x <= 40; x += 4) out.push({ x, y: 0, z: -36, ry: 0 });
  return out;
}

function addHorizon(scene) {
  const sea = new THREE.Mesh(
    new THREE.CircleGeometry(1680, 40),
    new THREE.MeshLambertMaterial({ color: 0x8ec4d8 }),
  );
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = -0.45;
  sea.receiveShadow = false;
  scene.add(sea);

  const islands = [
    { x: 30, z: 640, r: 230, color: 0x8baa52 },
    { x: -150, z: 480, r: 90, color: 0x7f9a48 },
    { x: 180, z: 400, r: 70, color: 0x8baa52 },
  ];
  for (const isle of islands) {
    const mesh = new THREE.Mesh(
      new THREE.CircleGeometry(isle.r, 28),
      new THREE.MeshLambertMaterial({ color: isle.color }),
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(isle.x, -0.02, isle.z);
    mesh.receiveShadow = true;
    scene.add(mesh);
  }

  const hillMat = new THREE.MeshLambertMaterial({ color: 0x658049 });
  const hills = [
    { x: 40, z: 700, s: 1.4 },
    { x: -20, z: 560, s: 0.8 },
    { x: 90, z: 500, s: 1 },
    { x: -80, z: 620, s: 0.7 },
  ];
  for (const hill of hills) {
    const mesh = new THREE.Mesh(new THREE.ConeGeometry(16, 18, 7), hillMat);
    mesh.position.set(hill.x, 6, hill.z);
    mesh.scale.setScalar(hill.s);
    mesh.castShadow = false;
    scene.add(mesh);
  }
}

export function buildWorld(scene, assets) {
  const grass = new THREE.Mesh(
    new THREE.CircleGeometry(520, 48),
    new THREE.MeshLambertMaterial({ color: 0x7f9a48 }),
  );
  grass.rotation.x = -Math.PI / 2;
  grass.position.y = -0.06;
  grass.receiveShadow = true;
  scene.add(grass);

  const asphalt = new THREE.Mesh(
    new THREE.PlaneGeometry(52, 250),
    new THREE.MeshLambertMaterial({ color: 0x8e9298 }),
  );
  asphalt.rotation.x = -Math.PI / 2;
  asphalt.position.set(0, -0.03, 100);
  asphalt.receiveShadow = true;
  scene.add(asphalt);

  const concrete = new THREE.Mesh(
    new THREE.PlaneGeometry(78, 120),
    new THREE.MeshLambertMaterial({ color: 0xc2bfba }),
  );
  concrete.rotation.x = -Math.PI / 2;
  concrete.position.set(-78, -0.03, 50);
  concrete.receiveShadow = true;
  scene.add(concrete);

  scene.add(instanceOf(assets.runway, cellsOf(TILES.runway), { receive: true }));
  scene.add(instanceOf(assets.taxiway, cellsOf(TILES.taxi), { receive: true }));
  scene.add(instanceOf(assets.taxiway, cellsOf(TILES.link), { receive: true }));
  scene.add(instanceOf(assets.apron, cellsOf(TILES.apron), { receive: true }));

  const lights = [];
  for (let z = -12; z <= 208; z += 18) {
    lights.push({ x: -23.4, y: 0, z, ry: 0 });
    lights.push({ x: 23.4, y: 0, z, ry: 0 });
  }
  scene.add(instanceOf(assets.rlight, lights, { receive: false }));

  const tlights = [];
  for (let z = -12; z <= 96; z += 20) {
    tlights.push({ x: -60.2, y: 0, z, ry: 0 });
    tlights.push({ x: -39.8, y: 0, z, ry: 0 });
  }
  scene.add(instanceOf(assets.tlight, tlights, { receive: false }));

  const approach = [];
  for (let i = 1; i <= 6; i += 1) approach.push({ x: 0, y: 0, z: -22 - i * 8, ry: 0 });
  scene.add(instanceOf(assets.approach, approach));

  const papis = [ -2, 6, 14, 22 ].map((z) => ({ x: 28, y: 0, z, ry: Math.PI / 2 }));
  scene.add(instanceOf(assets.papi, papis));

  const boards = [40, 110, 170].map((z) => ({ x: 26, y: 0, z, ry: -Math.PI / 2 }));
  scene.add(instanceOf(assets.distance, boards));

  const blasts = [];
  for (let i = 0; i < 5; i += 1) blasts.push({ x: 30 + i * 4, y: 0, z: -30, ry: 0 });
  scene.add(instanceOf(assets.blast, blasts));

  scene.add(instanceOf(assets.fence, fenceRuns()));
  scene.add(instanceOf(assets.guard, [
    { x: -26, y: 0, z: -14, ry: 0 },
    { x: -26, y: 0, z: -2, ry: 0 },
  ]));
  scene.add(instanceOf(assets.sign, [
    { x: -36, y: 0, z: -18, ry: Math.PI / 2 },
    { x: 10, y: 0, z: -22, ry: 0 },
  ]));
  scene.add(instanceOf(assets.flood, [
    { x: -104, y: 0, z: 8, ry: 0 },
    { x: -104, y: 0, z: 96, ry: 0 },
    { x: -28, y: 0, z: 96, ry: 0 },
    { x: 34, y: 0, z: 150, ry: 0 },
  ]));

  markings(scene);

  const boxes = [];
  const circles = [];
  const spinners = [];

  const watch = (obj, rate = 1) => {
    obj.traverse((node) => {
      if (SPIN.has(node.name)) spinners.push({ node, rate });
    });
  };

  const solid = (key, x, z, ry = 0) => {
    const obj = placeProp(assets, key, x, z, ry, 0);
    scene.add(obj);
    watch(obj, key === 'beacon' || key === 'radar' ? 1.5 : 0.4);
    if (BOXES.has(key)) addBox(boxes, obj);
    return obj;
  };

  for (let i = 0; i < 8; i += 1) {
    solid('terminal', -128, 12 + i * 8, 0);
    solid('facade', -134, 12 + i * 8, Math.PI);
  }
  solid('lounge', -118, 28, Math.PI / 2);
  solid('bridge', -108, 24, 0);
  solid('tower', 44, 86, 0);
  solid('hangar', 112, 176, -Math.PI / 2);
  solid('cargo', -118, -28, 0);
  solid('firestation', 64, 124, Math.PI);
  solid('hotel', 86, 42, Math.PI / 2);
  solid('tank', 78, 196, 0);
  solid('tank', 98, 196, 0.4);
  solid('radar', -46, 214, 0);
  solid('beacon', -108, -42, 0);
  const windsock = solid('windsock', 32, -18, 0.6);
  solid('localizer', 0, 248, 0);
  solid('glide', 36, 48, Math.PI / 2);

  const parked = [
    // Radius is the mesh's farthest point from the origin (19.2 m), plus a hair
    // so the jet cannot sit inside the fuselage or a wing.
    ['airliner', -96, 24, Math.PI / 2, 19.4],
    ['turboprop', -102, 90, Math.PI / 2, 12],
    ['lightplane', 68, 146, 0.2, 6],
    ['heli', 48, 108, 0.8, 6],
    ['pushback', -80, 52, 1.2, 2.6],
    ['catering', -76, 38, -0.4, 3],
    ['tug', -88, 70, 0.5, 2.2],
  ];
  for (const [key, x, z, heading, radius] of parked) {
    const obj = cloneVehicle(assets, key, x, z, heading);
    scene.add(obj);
    watch(obj, key === 'heli' ? 8 : 0.8);
    // The player's own mesh reaches 9.2 m from its origin. For the airliner,
    // keep the whole jet outside that hull, not only its centerline.
    circles.push({ x, z, r: radius, h: 14, hull: key === 'airliner' ? 9.4 : 0 });
  }

  addHorizon(scene);

  const traffic = {};
  // The fuel tanker is not driven on the roads. Static fuel-farm tanks stay.
  for (const key of ['bus']) {
    const obj = cloneVehicle(assets, key, 0, 0, 0);
    obj.visible = false;
    obj.traverse((node) => {
      if (node.isMesh) node.castShadow = true;
    });
    scene.add(obj);
    const wheels = [];
    obj.traverse((node) => {
      if (/^wheel/.test(node.name) && !node.name.endsWith('mesh')) wheels.push(node);
    });
    traffic[key] = { obj, wheels, nose: assets[key].userData.noseYaw || 0, spin: 0 };
  }

  const decor = addDecor(scene, { coarse: isLite() });

  return { boxes, circles, spinners, traffic, windsock, assets, decor };
}
