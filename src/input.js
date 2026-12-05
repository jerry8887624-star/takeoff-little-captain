const STEER_KEYS_LEFT = new Set(['ArrowLeft', 'KeyA']);
const STEER_KEYS_RIGHT = new Set(['ArrowRight', 'KeyD']);
const UP_KEYS = new Set(['ArrowUp', 'KeyW']);
const DOWN_KEYS = new Set(['ArrowDown', 'KeyS']);

export function createInput(dom, hooks) {
  const keys = new Set();
  let throttle = 0;
  let throttleCut = false;
  let steerTouch = 0;
  let throttleTouch = 0;
  let touchingSteer = false;
  let touchingThrottle = false;
  let brakeTouch = false;
  let steerPointer = null;
  let throttlePointer = null;

  const stick = dom.stick;
  const stickKnob = dom.stickKnob;
  const track = dom.track;
  const throttleKnob = dom.throttleKnob;
  const brake = dom.brake;

  function setKnob() {
    const travel = Math.max(16, stick.clientWidth * 0.32);
    const shown = touchingSteer ? steerTouch : (keysHasSteer() || 0);
    stickKnob.style.transform = `translate(calc(-50% + ${shown * travel}px), -50%)`;
    throttleKnob.style.bottom = `${throttle * 100}%`;
  }

  function keysHasSteer() {
    let s = 0;
    if ([...keys].some((k) => STEER_KEYS_LEFT.has(k))) s -= 1;
    if ([...keys].some((k) => STEER_KEYS_RIGHT.has(k))) s += 1;
    return s;
  }

  function steerFromEvent(event) {
    const rect = stick.getBoundingClientRect();
    const x = event.clientX - (rect.left + rect.width / 2);
    return Math.max(-1, Math.min(1, x / (rect.width * 0.34)));
  }

  function throttleFromEvent(event) {
    const rect = track.getBoundingClientRect();
    const y = event.clientY - rect.top;
    return Math.max(0, Math.min(1, 1 - y / rect.height));
  }

  function onKeyDown(event) {
    const relevant = STEER_KEYS_LEFT.has(event.code) || STEER_KEYS_RIGHT.has(event.code)
      || UP_KEYS.has(event.code) || DOWN_KEYS.has(event.code) || event.code === 'Space';
    if (relevant) event.preventDefault();
    if (event.repeat) {
      keys.add(event.code);
      return;
    }
    keys.add(event.code);
    if (event.code === 'Escape') hooks.onPause?.();
    if (event.code === 'KeyM') hooks.onMute?.();
  }

  function onKeyUp(event) {
    keys.delete(event.code);
  }

  function onSteerDown(event) {
    event.preventDefault();
    steerPointer = event.pointerId;
    touchingSteer = true;
    steerTouch = steerFromEvent(event);
    stick.setPointerCapture(event.pointerId);
    setKnob();
  }

  function onSteerMove(event) {
    if (event.pointerId !== steerPointer) return;
    steerTouch = steerFromEvent(event);
    setKnob();
  }

  function onSteerUp(event) {
    if (event.pointerId !== steerPointer) return;
    touchingSteer = false;
    steerPointer = null;
    steerTouch = 0;
    setKnob();
  }

  function onThrottleDown(event) {
    event.preventDefault();
    throttlePointer = event.pointerId;
    touchingThrottle = true;
    throttleTouch = throttleFromEvent(event);
    throttle = throttleTouch;
    track.setPointerCapture(event.pointerId);
    setKnob();
  }

  function onThrottleMove(event) {
    if (event.pointerId !== throttlePointer) return;
    throttleTouch = throttleFromEvent(event);
    throttle = throttleTouch;
    setKnob();
  }

  function onThrottleUp(event) {
    if (event.pointerId !== throttlePointer) return;
    touchingThrottle = false;
    throttlePointer = null;
  }

  function onBrakeDown(event) {
    event.preventDefault();
    brakeTouch = true;
    brake.classList.add('held');
  }

  function onBrakeUp() {
    brakeTouch = false;
    brake.classList.remove('held');
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', () => keys.clear());
  stick.addEventListener('pointerdown', onSteerDown);
  stick.addEventListener('pointermove', onSteerMove);
  stick.addEventListener('pointerup', onSteerUp);
  stick.addEventListener('pointercancel', onSteerUp);
  track.addEventListener('pointerdown', onThrottleDown);
  track.addEventListener('pointermove', onThrottleMove);
  track.addEventListener('pointerup', onThrottleUp);
  track.addEventListener('pointercancel', onThrottleUp);
  brake.addEventListener('pointerdown', onBrakeDown);
  brake.addEventListener('pointerup', onBrakeUp);
  brake.addEventListener('pointerleave', onBrakeUp);
  brake.addEventListener('pointercancel', onBrakeUp);

  return {
    /** Integrate keyboard and touch. Only call while the aircraft is live. */
    sample(dt) {
      let steer = touchingSteer ? steerTouch : 0;
      const keySteer = keysHasSteer();
      if (keySteer) steer = keySteer;
      const up = [...keys].some((k) => UP_KEYS.has(k));
      const down = [...keys].some((k) => DOWN_KEYS.has(k));
      const holdingThrottle = touchingThrottle || up;
      if (throttleCut) {
        throttle = 0;
        if (!holdingThrottle) throttleCut = false;
      } else if (touchingThrottle) throttle = throttleTouch;
      else if (up) throttle = Math.min(1, throttle + dt * 0.8);
      else if (down) throttle = Math.max(0, throttle - dt * 0.95);
      const brakeOn = brakeTouch || keys.has('Space');
      brake.classList.toggle('held', brakeOn);
      setKnob();
      // Knob space is "finger / key direction": left is negative.
      // Heading space is the opposite: positive steer increases heading,
      // which swings the nose toward world +X. The chase camera looks along
      // the nose from behind, and in that view world +X is the left side of
      // the screen (Three.js camera +X axis points to world -X when it looks
      // toward +Z). Negating here makes left-on-screen match left-on-the-stick.
      return { steer: -steer, throttle, brake: brakeOn };
    },
    peekThrottle() {
      return throttle;
    },
    setThrottle(value) {
      throttle = Math.max(0, Math.min(1, value));
      throttleCut = false;
      setKnob();
    },
    /** Drop the throttle and keep it there until the player lets go and presses again. */
    cutThrottle() {
      throttle = 0;
      throttleCut = true;
      setKnob();
    },
    show(steer, throttleValue, brakeOn) {
      throttle = throttleValue;
      // `steer` is heading space (positive = screen left). The knob leans
      // the way the nose should go, so screen-left is a negative offset.
      steerTouch = -steer;
      touchingSteer = Math.abs(steer) > 0.02;
      brake.classList.toggle('held', brakeOn);
      setKnob();
    },
    refresh() {
      setKnob();
    },
  };
}
