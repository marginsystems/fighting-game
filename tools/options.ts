export function parseOptions(args: readonly string[], options: Record<string, string | number | string[]>): void {
  for (let i = 0; i < args.length; i += 2) {
    const key = args[i].replace(/^--/, ''),
      value = args[i + 1]
    if (!Object.hasOwn(options, key)) throw new Error('Unknown option ' + args[i])
    if (value === undefined) throw new Error('Missing value for ' + args[i])
    const current = options[key]
    if (Array.isArray(current)) current.push(value)
    else if (typeof current === 'number') {
      const n = Number(value)
      if (!value.trim() || !Number.isFinite(n)) throw new Error('Expected a number for ' + args[i])
      options[key] = n
    } else options[key] = value
  }
}
