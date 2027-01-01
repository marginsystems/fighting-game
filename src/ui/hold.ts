export function createHold() {
  let over: Promise<void> | null = null,
    go = () => {}
  return {
    set(on: boolean) {
      if (on === !!over) return
      if (on) over = new Promise((done) => (go = done))
      else {
        over = null
        go()
      }
    },
    async wait() {
      while (over) await over
    },
  }
}
