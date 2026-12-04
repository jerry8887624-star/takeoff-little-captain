import * as THREE from 'three';
import './style.css';
import { createUI } from './ui.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { loadAssets } from './load.js';
import { buildWorld } from './world.js';
import { createGame } from './game.js';

const root = document.querySelector('#app');
const ui = createUI(root);
const audio = createAudio();
ui.setMuteLabel(audio.muted);

const coarse = window.matchMedia('(pointer: coarse)').matches;
let game = null;

const input = createInput(ui, {
  onPause: () => game?.togglePause(),
  onMute: () => {
    audio.resume();
    ui.setMuteLabel(audio.toggle());
  },
});

window.addEventListener('resize', () => {
  document.body.classList.toggle('show-touch', !!game?.touchAllowed());
});

function makeRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: !coarse,
    alpha: false,
    powerPreference: 'high-performance',
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, coarse ? 1.5 : 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.shadowMap.enabled = !coarse;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.debug.checkShaderErrors = false;
  return renderer;
}

async function main() {
  let renderer;
  try {
    renderer = makeRenderer(ui.canvas);
  } catch (error) {
    ui.setError('這個瀏覽器不支援 WebGL，沒辦法把機場畫出來。');
    return;
  }

  ui.show('loading');
  let assets;
  try {
    assets = await loadAssets((ratio) => ui.setProgress(ratio));
  } catch (error) {
    console.error(error);
    ui.setError('機場模型載入失敗。請重新整理頁面。');
    return;
  }

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(52, window.innerWidth / window.innerHeight, 0.25, 900);
  const world = buildWorld(scene, assets);
  game = createGame({ renderer, scene, camera, world, assets, ui, input, audio, coarse });
  window.addEventListener('resize', () => game.resize());
  game.start();
}

main();
