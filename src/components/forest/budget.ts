export const PARTICLE_BUDGET = {
  desktop: { hero: 1000, security: 1160, arches: 200, ambient: 140 },
  mobile: { hero: 190, security: 210, arches: 40, ambient: 60 },
} as const;

export function isMobileDevice() {
  return window.matchMedia("(max-width: 767px), (pointer: coarse)").matches;
}

export function pixelRatio() {
  return Math.min(window.devicePixelRatio || 1, 2);
}
