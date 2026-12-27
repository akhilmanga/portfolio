// Shared wind keeps rain, foliage and the monkey's tail moving together.
export function forestWind(seconds: number) {
  return 0.45 * Math.sin(seconds * 0.37)
    + 0.30 * Math.sin(seconds * 0.83 + 1.4)
    + 0.15 * Math.sin(seconds * 1.71 + 0.6);
}

export function forestTime() {
  return performance.now() / 1000;
}
