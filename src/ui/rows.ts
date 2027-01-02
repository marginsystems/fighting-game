interface Named {
  text?: unknown
}
export const rowOf = (rows: readonly Named[], text: string): number =>
  Math.max(
    0,
    rows.findIndex((row) => row.text === text),
  )
