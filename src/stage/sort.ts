interface Kind {
  plain?: boolean
  flakes?: boolean
}

export function sortOf(name: string, kind: string, node: string, { plain, flakes }: Kind = {}): number {
  if (plain) return 1
  if (flakes) return 2
  if (name === 'steel') return /^gear/.test(node) ? 0 : 3
  if (name === 'sheet') return 4
  return name === 'concrete' && kind === 'mapped' ? 5 : 0
}
