export function later<T>(makers: Iterable<readonly [name: string, make: () => T]>): Record<string, T> {
  const all: Record<string, T> = {}
  for (const [name, make] of makers) {
    const keep = (value: T) =>
      Object.defineProperty(all, name, { value, writable: true, enumerable: true, configurable: true })
    Object.defineProperty(all, name, {
      enumerable: true,
      configurable: true,
      get() {
        const value = make()
        keep(value)
        return value
      },
      set: keep,
    })
  }
  return all
}
