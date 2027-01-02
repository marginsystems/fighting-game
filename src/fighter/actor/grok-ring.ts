import { ORBIT } from './grok-shade.ts'

export function unfold(who: string, at: ArrayLike<number> & { [i: number]: number }, uv: ArrayLike<number>): void {
  if (who !== 'grok') return
  for (let v = 0; v * 2 < uv.length; v++) {
    if (uv[v * 2 + 1] >= 0.0625 || uv[v * 2] <= 0.125) continue
    for (let c = 0; c < 3; c++) at[v * 3 + c] = ORBIT.at[c] + (at[v * 3 + c] - ORBIT.at[c]) / ORBIT.shrunk
  }
}
