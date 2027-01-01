export function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

export function isList(value: unknown): value is unknown[] {
  return Array.isArray(value)
}

export function finite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

export function safe<T>(read: () => T): T | null {
  try {
    return read()
  } catch {
    return null
  }
}

export type SaveStore = Pick<Storage, 'getItem' | 'setItem'>

export function readStored(store: Pick<Storage, 'getItem'> | null, key: string): Record<string, unknown> | null {
  const value: unknown = safe((): unknown => {
    const text = store?.getItem(key)
    return text ? JSON.parse(text) : null
  })
  return isRecord(value) ? value : null
}
