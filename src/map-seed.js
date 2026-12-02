export function createFreshMapSeed(now = Date.now()) {
  return Math.floor(now % 100000) + 1;
}
