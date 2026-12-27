export const PARTICLE_BUDGET = {
  desktop: { hero: 900, security: 1040, arches: 180, ambient: 380 },
  mobile: { hero: 170, security: 180, arches: 30, ambient: 120 },
} as const;

export function isMobileDevice() {
  return window.matchMedia("(max-width: 767px), (pointer: coarse)").matches;
}

export function pixelRatio() {
  return Math.min(window.devicePixelRatio || 1, 2);
}
