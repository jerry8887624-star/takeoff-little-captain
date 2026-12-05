/** Arcade taxi handling. Speeds are metres per second. */

export function yawRate(speedMs) {
  const kmh = Math.max(0, speedMs * 3.6);
  // More yaw at taxi speed so a small correction still turns the nose.
  const deg = 70 * Math.exp(-kmh / 34) + 18;
  return (deg * Math.PI) / 180;
}

/** Constant, gentle yaw once airborne. Full stick is a slow arcade turn, not a snap. */
export function airYawRate() {
  return (62 * Math.PI) / 180;
}

/** Stick returns to center when released, and does not slam to full lock on a tap. */
export function smoothSteer(current, target, dt) {
  const rate = target === 0 ? 6.5 : 11;
  let next = current + (target - current) * Math.min(1, dt * rate);
  if (target === 0 && Math.abs(next) < 0.02) next = 0;
  return Math.max(-1, Math.min(1, next));
}

/** Low throttle stays at a walking taxi. Full throttle is still well under takeoff roll. */
export function taxiCap(throttle) {
  if (throttle < 0.04) return 0.8;
  return 2.4 + throttle * 7.6;
}

export function pointExit(px, pz, box, pad = 0) {
  const minX = box.minX - pad;
  const maxX = box.maxX + pad;
  const minZ = box.minZ - pad;
  const maxZ = box.maxZ + pad;
  if (px <= minX || px >= maxX || pz <= minZ || pz >= maxZ) return null;
  const options = [
    { nx: -1, nz: 0, pen: px - minX },
    { nx: 1, nz: 0, pen: maxX - px },
    { nx: 0, nz: -1, pen: pz - minZ },
    { nx: 0, nz: 1, pen: maxZ - pz },
  ];
  options.sort((a, b) => a.pen - b.pen);
  return options[0];
}

export function segmentExitCircle(ax, az, bx, bz, cx, cz, radius) {
  const abx = bx - ax;
  const abz = bz - az;
  const ab2 = abx * abx + abz * abz || 1;
  let t = ((cx - ax) * abx + (cz - az) * abz) / ab2;
  t = Math.max(0, Math.min(1, t));
  const qx = ax + abx * t;
  const qz = az + abz * t;
  let nx = qx - cx;
  let nz = qz - cz;
  const dist = Math.hypot(nx, nz);
  if (dist >= radius) return null;
  if (dist < 1e-4) {
    nx = ax - bx;
    nz = az - bz;
    const back = Math.hypot(nx, nz) || 1;
    return { nx: nx / back, nz: nz / back, pen: radius };
  }
  return { nx: nx / dist, nz: nz / dist, pen: radius - dist };
}
