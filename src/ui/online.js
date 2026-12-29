import { el } from './dom.js'
import { NAME } from './facts.js'
import { inviteLink, roomCode } from '../game/online.js'

// Keep keyboard/gamepad navigation on the same controls a finger can tap.
export function createOnline({ kit, act }) {
  const s = kit.sheet('online', { label: 'Online fight' })
  const body = el('div.duel-menu')
  s.box.append(body)
  s.put(body)
  let back, focus, buttons
  const button = (text, go, tone = '') => el('button.duel-action' + tone, { type: 'button', onclick: go }, text)
  function fill({ fighter, profile, status, code, invite, message, leaving }) {
    const label = el('div.duel-label', leaving ? 'Match in progress' : NAME(fighter) + '  /  ' + (profile?.handle || 'Guest'))
    const headline = el('h2.big', leaving ? 'Leave fight?' : status || 'Online fight')
    const note = el('div.duel-note', { role: 'status' }, message || '')
    body.replaceChildren(label, headline)
    back = () => act(leaving ? 'continueOnline' : status ? 'cancelOnline' : 'select')
    if (leaving) {
      note.textContent = 'The fight continues while you decide.'
      body.append(button('Keep fighting', back, '.primary'), button('Leave match', () => act('title')))
    } else if (status) {
      if (code) {
        const link = inviteLink(code)
        const box = el('input.duel-code', { readonly: true, 'aria-label': 'Room code', value: code, onclick: e => e.target.select() })
        const copy = button('Copy invite link', async () => {
          try { await navigator.clipboard.writeText(link); copy.textContent = 'Link copied' }
          catch {
            box.value = link; box.classList.add('url'); box.focus(); box.select()
            note.textContent = 'Copy this link or share code ' + code
          }
        }, '.primary')
        body.append(box, copy)
        note.textContent = 'Send the link or code to one friend.'
      }
      body.append(button('Cancel', back))
    } else {
      const input = el('input.duel-entry', { type: 'text', placeholder: 'Room code', 'aria-label': 'Room code', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', maxlength: '8', value: invite })
      function join() {
        const code = roomCode(input.value)
        if (!code) { note.textContent = 'Enter the eight characters from your invite.'; input.focus(); return }
        act('connect', { mode: 'join', code })
      }
      input.addEventListener('keydown', e => {
        if (e.key === 'Escape') return
        e.stopPropagation()
        if (e.key === 'Enter') { e.preventDefault(); join() }
      })
      const joinButton = button('Join', join, invite ? '.primary' : '')
      const row = el('div.duel-join', input, joinButton)
      const quick = button('Quick match', () => act('connect', { mode: 'quick' }), invite ? '' : '.primary')
      const create = button('Private room', () => act('connect', { mode: 'create' }))
      body.append(...(invite ? [row, quick, create] : [quick, create, row]))
      body.append(button('Change fighter', back, '.subtle'))
      if (!message) note.textContent = invite ? 'You have an invite. Join when ready.' : 'Fight a stranger or invite a friend.'
    }
    body.append(note)
    buttons = [...body.querySelectorAll('button')]
    focus = 0
    for (const [i, b] of buttons.entries()) b.onfocus = () => { focus = i }
    if (kit.now === s) s.came()
  }
  s.came = () => buttons[focus].focus({ preventScroll: true })
  s.on = cmd => {
    if (cmd === 'back') back()
    else if (cmd === 'ok') buttons[focus].click()
    else {
      focus = (focus + (cmd === 'up' || cmd === 'left' ? -1 : 1) + buttons.length) % buttons.length
      buttons[focus].focus()
    }
    return true
  }
  s.went = () => { body.inert = true }
  return d => { body.inert = false; fill(d); if (kit.now !== s) kit.open(s) }
}
