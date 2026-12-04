import * as THREE from 'three';

/**
 * Visual-only extras in the Airport-kit palette (same primitives as
 * airport-layout/layout.js: cone trees, traffic cones) plus drifting clouds.
 * Nothing here takes part in collisions.
 */
const GREEN = ['#8baa52', '#658049', '#a3b173'];

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function instanced(geo, mat, items, { cast = false } = {}) {
  const mesh = new THREE.InstancedMesh(geo, mat, items.length);
  const dummy = new THREE.Object3D();
  items.forEach((it, i) => {
    dummy.position.set(it.x, it.y, it.z);
    dummy.rotation.set(0, it.ry || 0, 0);
    dummy.scale.setScalar(it.s || 1);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.castShadow = cast;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}

function treeSpots() {
  const rand = rng(7);
  const spots = [];
  const patch = (x0, x1, z0, z1, n, keep = () => true) => {
    for (let i = 0; i < n; i += 1) {
      const x = x0 + rand() * (x1 - x0);
      const z = z0 + rand() * (z1 - z0);
      if (keep(x, z)) spots.push({ x, z, s: 0.9 + rand() * 0.9, ry: rand() * 6.28, tone: Math.floor(rand() * 3) });
    }
  };
  patch(-210, -154, -60, 170, 70);
  patch(-150, -66, 124, 235, 46, (x, z) => !(x > -112 && x < -92 && z < 130));
  patch(94, 150, 66, 160, 34, (x, z) => !(x > 100 && z > 160));
  patch(-160, 160, -110, -52, 60, (x) => Math.abs(x) > 16 && !(x > 24 && x < 52));
  patch(60, 200, 200, 330, 40, (x, z) => !(x > 70 && x < 130 && z < 215));
  patch(-110, -40, 232, 330, 30);
  return spots;
}

function makeCloud(rand) {
  const group = new THREE.Group();
  const mat = new THREE.MeshLambertMaterial({ color: '#f5f3f4', flatShading: true });
  const puffs = 4 + Math.floor(rand() * 3);
  for (let i = 0; i < puffs; i += 1) {
    const r = 9 + rand() * 9;
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 0), mat);
    m.position.set((i - puffs / 2) * 11 + rand() * 4, rand() * 5, rand() * 8 - 4);
    m.scale.y = 0.6;
    group.add(m);
  }
  return group;
}

export function addDecor(scene, { coarse = false } = {}) {
  const root = new THREE.Group();

  const trunkGeo = new THREE.CylinderGeometry(0.25, 0.35, 2.2, 6);
  trunkGeo.translate(0, 1.1, 0);
  const crownGeo = new THREE.ConeGeometry(2.2, 5.5, 7);
  crownGeo.translate(0, 4.4, 0);
  const spots = treeSpots().filter((_, i) => !coarse || i % 2 === 0);
  const trunkMat = new THREE.MeshLambertMaterial({ color: '#836047', flatShading: true });
  root.add(instanced(trunkGeo, trunkMat, spots.map((p) => ({ ...p, y: -0.05 })), { cast: !coarse }));
  GREEN.forEach((color, tone) => {
    const mat = new THREE.MeshLambertMaterial({ color, flatShading: true });
    root.add(instanced(crownGeo, mat, spots.filter((p) => p.tone === tone).map((p) => ({ ...p, y: -0.05 })), { cast: !coarse }));
  });

  // traffic cones along the south edge of the apron (just off the drivable pavement)
  const cones = [];
  for (let x = -108; x <= -60; x += 6) cones.push({ x, y: 0.0, z: 112.5 });
  const coneBase = new THREE.BoxGeometry(0.4, 0.06, 0.4);
  coneBase.translate(0, 0.03, 0);
  const coneBody = new THREE.ConeGeometry(0.16, 0.7, 8);
  coneBody.translate(0, 0.4, 0);
  const s = 2.2;
  root.add(instanced(coneBase, new THREE.MeshLambertMaterial({ color: '#f5f3f4' }), cones.map((c) => ({ ...c, s }))));
  root.add(instanced(coneBody, new THREE.MeshLambertMaterial({ color: '#cbc852' }), cones.map((c) => ({ ...c, s }))));

  const clouds = new THREE.Group();
  const rand = rng(21);
  const count = coarse ? 5 : 12;
  for (let i = 0; i < count; i += 1) {
    const cloud = makeCloud(rand);
    const a = (i / count) * Math.PI * 2 + rand() * 0.4;
    const d = 230 + rand() * 170;
    cloud.position.set(Math.cos(a) * d, 85 + rand() * 60, Math.sin(a) * d + 90);
    cloud.rotation.y = rand() * 6;
    cloud.scale.setScalar(1.2 + rand() * 1.1);
    clouds.add(cloud);
  }
  root.add(clouds);

  scene.add(root);
  return {
    update(t) {
      clouds.position.x = Math.sin(t * 0.012) * 40;
      clouds.position.z = Math.cos(t * 0.01) * 20;
    },
  };
}
