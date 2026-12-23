// The interface. Plain bars until the real one lands; the calls are the contract.
export function createUI(root, { onAction = () => {} } = {}) {
  root.innerHTML = '<div style="position:absolute;left:3%;right:3%;top:3%;display:flex;gap:16px;font:600 14px system-ui;color:#eee"><i style="flex:1;height:14px;background:#0008"><b style="display:block;height:100%;background:#d8d2c6"></b></i><span></span><i style="flex:1;height:14px;background:#0008;display:flex;justify-content:flex-end"><b style="display:block;height:100%;background:#d8d2c6"></b></i></div>'
  const [a, b] = root.querySelectorAll('b'), clock = root.querySelector('span'), done = () => Promise.resolve()
  return {
    hud: { show() {}, set({ time, p1, p2 }) { a.style.width = p1.hp * 100 + '%'; b.style.width = p2.hp * 100 + '%'; clock.textContent = time == null ? '' : Math.ceil(time) }, combo() {}, fresh() {} },
    call: done, versus: done, letterbox() {}, prompt() {}, toast() {}, title() {}, select() {}, pause() {}, moves() {}, result() {}, finishers() {}, close: done, open: null, touch: { show() {}, ready() {} }, sound() {}, onAction,
  }
}
