/** Low-end switch: touch devices by default, or force with ?lite=1 (off with ?lite=0). */
export function isLite() {
  const q = new URLSearchParams(location.search).get('lite');
  if (q === '1') return true;
  if (q === '0') return false;
  return window.matchMedia('(pointer: coarse)').matches;
}
