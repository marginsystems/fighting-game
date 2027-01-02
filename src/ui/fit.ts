export function lineSizes(long: readonly number[], px: number, full: number): number[] {
  return long.map((m) => (m > 0 && (long.length > 1 || m > full) ? (px * full) / m : px))
}
