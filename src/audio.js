const STORE = 'takeoff-muted';

export function createAudio() {
  let ctx = null;
  let engine = null;
  let gain = null;
  let filter = null;
  let master = null;
  let muted = localStorage.getItem(STORE) === '1';

  function applyMaster() {
    if (!master || !ctx) return;
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.value = muted ? 0 : 1;
  }

  function ensure() {
    if (ctx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    ctx = new AudioCtx();
    engine = ctx.createOscillator();
    engine.type = 'sawtooth';
    engine.frequency.value = 90;
    filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    gain = ctx.createGain();
    gain.gain.value = 0;
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 1;
    engine.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    master.connect(ctx.destination);
    engine.start();
  }

  function blip(freq, dur = 0.12, type = 'sine', volume = 0.07) {
    if (!ctx || muted || !master) return;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.setValueAtTime(volume, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0008, ctx.currentTime + dur);
    osc.connect(g);
    g.connect(master);
    osc.start();
    osc.stop(ctx.currentTime + dur);
  }

  return {
    get muted() {
      return muted;
    },
    get masterGain() {
      return master ? master.gain.value : null;
    },
    get contextState() {
      return ctx ? ctx.state : 'none';
    },
    resume() {
      ensure();
      ctx?.resume();
      applyMaster();
    },
    toggle() {
      muted = !muted;
      localStorage.setItem(STORE, muted ? '1' : '0');
      if (gain && muted) gain.gain.value = 0;
      applyMaster();
      return muted;
    },
    update(throttle, speed) {
      if (!ctx || !gain) return;
      const now = ctx.currentTime;
      const freq = 78 + throttle * 90 + Math.min(speed, 50) * 1.15;
      engine.frequency.setTargetAtTime(freq, now, 0.08);
      filter.frequency.setTargetAtTime(380 + throttle * 900, now, 0.1);
      const vol = muted ? 0 : 0.012 + throttle * 0.04 + Math.min(speed, 40) * 0.0004;
      gain.gain.setTargetAtTime(vol, now, 0.08);
      applyMaster();
    },
    checkpoint() {
      blip(620, 0.09);
      setTimeout(() => blip(880, 0.1), 70);
    },
    hit() {
      blip(90, 0.22, 'triangle', 0.09);
    },
    success() {
      [523, 659, 784].forEach((f, i) => setTimeout(() => blip(f, 0.16, 'sine', 0.06), i * 120));
    },
    fail() {
      blip(220, 0.2, 'sine', 0.04);
      setTimeout(() => blip(160, 0.24, 'sine', 0.035), 120);
    },
    collect() {
      blip(740, 0.08, 'sine', 0.06);
      setTimeout(() => blip(980, 0.1, 'sine', 0.05), 60);
    },
    liftoff() {
      [392, 523, 659].forEach((f, i) => setTimeout(() => blip(f, 0.14, 'sine', 0.05), i * 90));
    },
    bump() {
      blip(140, 0.12, 'triangle', 0.04);
    },
  };
}
