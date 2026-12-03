import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/** Polyfork Airport kit, low-poly GLBs (CC BY 4.0). Vendored so the build has no runtime CDN dependency. */
export const ASSETS = [
  { key: 'bizjet', file: 'bizjet.glb', id: 'business-jet-684611', title: 'Business Jet' },
  { key: 'airliner', file: 'airliner.glb', id: 'narrow-body-airliner-619183', title: 'Narrow-Body Airliner' },
  { key: 'turboprop', file: 'turboprop.glb', id: 'regional-turboprop-097f26', title: 'Regional Turboprop' },
  { key: 'lightplane', file: 'lightplane.glb', id: 'single-engine-light-aircraft-24478f', title: 'Single-Engine Light Aircraft' },
  { key: 'heli', file: 'heli.glb', id: 'helicopter-9d1986', title: 'Helicopter' },
  { key: 'runway', file: 'runway.glb', id: 'runway-tile-9a2808', title: 'Runway Tile' },
  { key: 'taxiway', file: 'taxiway.glb', id: 'taxiway-tile-d27d0c', title: 'Taxiway Tile' },
  { key: 'apron', file: 'apron.glb', id: 'apron-tile-8670c1', title: 'Apron Tile' },
  { key: 'terminal', file: 'terminal.glb', id: 'terminal-structure-bay-ea2467', title: 'Terminal Structure Bay' },
  { key: 'facade', file: 'facade.glb', id: 'terminal-facade-module-5574b6', title: 'Terminal Facade Module' },
  { key: 'lounge', file: 'lounge.glb', id: 'gate-lounge-module-5ebc23', title: 'Gate Lounge Module' },
  { key: 'bridge', file: 'bridge.glb', id: 'jet-bridge-4f39c0', title: 'Jet Bridge' },
  { key: 'tower', file: 'tower.glb', id: 'control-tower-c95a65', title: 'Control Tower' },
  { key: 'hangar', file: 'hangar.glb', id: 'maintenance-hangar-6fab99', title: 'Maintenance Hangar' },
  { key: 'cargo', file: 'cargo.glb', id: 'cargo-shed-bcb2a8', title: 'Cargo Shed' },
  { key: 'firestation', file: 'firestation.glb', id: 'airport-fire-station-92c6b7', title: 'Airport Fire Station' },
  { key: 'hotel', file: 'hotel.glb', id: 'airport-hotel-1a1e0a', title: 'Airport Hotel' },
  { key: 'tank', file: 'tank.glb', id: 'fuel-farm-tank-ed67f0', title: 'Fuel Farm Tank' },
  { key: 'radar', file: 'radar.glb', id: 'air-traffic-radar-mast-3e5642', title: 'Air Traffic Radar Mast' },
  { key: 'beacon', file: 'beacon.glb', id: 'rotating-airport-beacon-e1ea5a', title: 'Rotating Airport Beacon' },
  { key: 'windsock', file: 'windsock.glb', id: 'windsock-d5df79', title: 'Windsock' },
  { key: 'localizer', file: 'localizer.glb', id: 'ils-localizer-antenna-array-f094b7', title: 'ILS Localizer Antenna Array' },
  { key: 'glide', file: 'glide.glb', id: 'ils-glide-path-antenna-15d814', title: 'ILS Glide Path Antenna' },
  { key: 'papi', file: 'papi.glb', id: 'papi-unit-adc7c4', title: 'PAPI Unit' },
  { key: 'rlight', file: 'rlight.glb', id: 'runway-edge-light-run-ebe7e1', title: 'Runway Edge Light Run' },
  { key: 'tlight', file: 'tlight.glb', id: 'taxiway-edge-light-run-92f7eb', title: 'Taxiway Edge Light Run' },
  { key: 'sign', file: 'sign.glb', id: 'lit-taxiway-sign-206955', title: 'Lit Taxiway Sign' },
  { key: 'guard', file: 'guard.glb', id: 'runway-guard-light-5a6541', title: 'Runway Guard Light' },
  { key: 'distance', file: 'distance.glb', id: 'runway-distance-remaining-board-9681aa', title: 'Runway Distance Remaining Board' },
  { key: 'blast', file: 'blast.glb', id: 'jet-blast-deflector-run-393c60', title: 'Jet Blast Deflector Run' },
  { key: 'fence', file: 'fence.glb', id: 'perimeter-security-fence-run-f4e838', title: 'Perimeter Security Fence Run' },
  { key: 'approach', file: 'approach.glb', id: 'approach-lighting-bar-6bb554', title: 'Approach Lighting Bar' },
  { key: 'flood', file: 'flood.glb', id: 'apron-floodlight-mast-e0d04a', title: 'Apron Floodlight Mast' },
  { key: 'followme', file: 'followme.glb', id: 'follow-me-car-b3c6a5', title: 'Follow-Me Car' },
  { key: 'tug', file: 'tug.glb', id: 'baggage-tug-fb69f7', title: 'Baggage Tug' },
  { key: 'bus', file: 'bus.glb', id: 'apron-passenger-bus-c46aef', title: 'Apron Passenger Bus' },
  { key: 'tanker', file: 'tanker.glb', id: 'aviation-fuel-tanker-truck-37ed29', title: 'Aviation Fuel Tanker Truck' },
  { key: 'catering', file: 'catering.glb', id: 'catering-truck-496150', title: 'Catering Truck' },
  { key: 'pushback', file: 'pushback.glb', id: 'pushback-tug-8eab46', title: 'Pushback Tug' },
];

const VEHICLES = new Set([
  'bizjet', 'airliner', 'turboprop', 'lightplane', 'heli',
  'followme', 'tug', 'bus', 'tanker', 'catering', 'pushback',
]);

function prepareMaterials(root) {
  root.traverse((node) => {
    if (!node.isMesh) return;
    const mats = [].concat(node.material);
    for (const mat of mats) {
      if (!mat) continue;
      mat.vertexColors = true;
      if (mat.color) mat.color.set(0xffffff);
      mat.metalness = 0;
      mat.roughness = Math.max(mat.roughness ?? 0.85, 0.72);
      mat.side = THREE.FrontSide;
    }
    node.castShadow = false;
    node.receiveShadow = true;
  });
}

/** Angle from local +Z to the nose, measured with the model unrotated. */
function measureNose(root) {
  root.updateMatrixWorld(true);
  const nose = root.getObjectByName('gear-nose')
    || root.getObjectByName('wheel-nose')
    || root.getObjectByName('steer-nose');
  if (!nose) return 0;
  const box = new THREE.Box3().setFromObject(root);
  const center = box.getCenter(new THREE.Vector3());
  const point = new THREE.Vector3();
  nose.getWorldPosition(point);
  const dx = point.x - center.x;
  const dz = point.z - center.z;
  if (dx * dx + dz * dz < 0.2) return 0;
  return Math.atan2(dx, dz);
}

export async function loadAssets(onProgress) {
  const loader = new GLTFLoader();
  const base = import.meta.env.BASE_URL;
  const out = {};
  let done = 0;
  await Promise.all(ASSETS.map(async (asset) => {
    const gltf = await loader.loadAsync(`${base}models/${asset.file}`);
    const root = gltf.scene;
    root.name = asset.key;
    prepareMaterials(root);
    root.userData.noseYaw = VEHICLES.has(asset.key) ? measureNose(root) : 0;
    root.userData.asset = asset.key;
    out[asset.key] = root;
    done += 1;
    onProgress?.(done / ASSETS.length);
  }));
  return out;
}

export function collectMeshes(root) {
  root.updateMatrixWorld(true);
  const meshes = [];
  root.traverse((node) => {
    if (node.isMesh) meshes.push(node);
  });
  return meshes;
}

/** One instanced draw per mesh inside a model. Transforms are {x,y,z,ry,s}. */
export function instanceOf(root, transforms, { cast = false, receive = true } = {}) {
  const group = new THREE.Group();
  if (!transforms.length) return group;
  const dummy = new THREE.Object3D();
  for (const mesh of collectMeshes(root)) {
    const geo = mesh.geometry.clone();
    geo.applyMatrix4(mesh.matrixWorld);
    const mat = mesh.material;
    const inst = new THREE.InstancedMesh(geo, mat, transforms.length);
    inst.castShadow = cast;
    inst.receiveShadow = receive;
    transforms.forEach((t, i) => {
      dummy.position.set(t.x, t.y || 0, t.z);
      dummy.rotation.set(0, t.ry || 0, 0);
      dummy.scale.setScalar(t.s || 1);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    group.add(inst);
  }
  return group;
}
