export function getIsDesktopPlayfield() {
  if (typeof window === 'undefined') return false;
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  return !coarse && window.innerWidth >= 1024;
}
