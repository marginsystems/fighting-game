import type { Act, Lobby } from './contracts.ts'
import type { Screens } from './screens.ts'
import { el } from './dom.ts'
import { NAME } from './facts.ts'
import { inviteLink, roomCode } from '../game/online.ts'

export function createOnline({ kit, act }: { kit: Screens; act: Act }): (lobby: Lobby) => void {
  const s = kit.sheet('online', { label: 'Online fight' })
  const body = el('div.duel-menu')
  s.box.append(body)
  s.put(body)
  let back: () => void, focus: number, buttons: HTMLButtonElement[]
  const button = (text: string, go: () => void | Promise<void>, tone = '') =>
    el(
      'button.duel-action' + tone,
      {
        type: 'button',
        onclick: () => {
          Promise.resolve(go()).catch((error: unknown) => console.warn('Online menu', error))
        },
      },
      text,
    )
  function fill({ fighter, profile, status, code, invite, message, leaving, friend }: Lobby) {
    const label = el(
      'div.duel-label',
      leaving ? 'Match in progress' : NAME(fighter) + '  /  ' + (profile?.handle || 'Guest'),
    )
    const headline = el('h2.big', leaving ? 'Leave fight?' : status || (invite ? 'You are invited' : 'Play a friend'))
    const note = el('div.duel-note', { role: 'status' }, message || '')
    body.replaceChildren(label, headline)
    back = () => act(leaving ? 'continueOnline' : status ? 'cancelOnline' : friend ? 'world' : 'select')
    if (leaving) {
      note.textContent = 'The fight continues while you decide.'
      body.append(
        button('Keep fighting', back, '.primary'),
        button('Leave match', () => act('world')),
      )
    } else if (status) {
      if (code) {
        const link = inviteLink(code)
        const box = el('input.duel-code', {
          readonly: true,
          'aria-label': 'Room code',
          value: code,
          onclick: (e) => {
            if (e.currentTarget instanceof HTMLInputElement) e.currentTarget.select()
          },
        })
        if (!(box instanceof HTMLInputElement)) throw new Error('Missing room code input')
        const copy = button(
          'Copy invite link',
          async () => {
            try {
              await navigator.clipboard.writeText(link)
              copy.textContent = 'Link copied'
            } catch {
              box.value = link
              box.classList.add('url')
              box.focus()
              box.select()
              note.textContent = 'Copy this link or share code ' + code
            }
          },
          '.primary',
        )
        const close = button('Close', back),
          spar = button('Fight the computer', () => act('spar'))
        body.append(box, copy, el('div.duel-join', spar, close))
        note.textContent = 'Send the link to one friend. The room stays open while you fight.'
      } else body.append(button('Cancel', back))
    } else {
      const input = el('input.duel-entry', {
        type: 'text',
        placeholder: 'Room code',
        'aria-label': 'Room code',
        autocomplete: 'off',
        autocapitalize: 'characters',
        spellcheck: 'false',
        maxlength: '8',
        value: invite,
      })
      if (!(input instanceof HTMLInputElement)) throw new Error('Missing invitation input')
      const join = () => {
        const code = roomCode(input.value)
        if (!code) {
          note.textContent = 'Enter the eight characters from your invite.'
          input.focus()
          return
        }
        act('connect', { mode: 'join', code })
      }
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') return
        e.stopPropagation()
        if (e.key === 'Enter') {
          e.preventDefault()
          join()
        }
      })
      const joinButton = button('Join', join, invite ? '.primary' : '')
      const row = el('div.duel-join', input, joinButton)
      const world = button('Open world', () => act('world'))
      const create = button('Private room', () => act('connect', { mode: 'create' }), invite ? '' : '.primary')
      body.append(...(invite ? [row, create, world] : [create, row, world]))
      body.append(button('Change fighter', () => act('select'), '.subtle'))
      if (!message)
        note.textContent = invite
          ? 'You have an invite. Join when ready.'
          : 'Open a room and send your friend the link.'
    }
    body.append(note)
    buttons = [...body.querySelectorAll('button')]
    focus = 0
    for (const [i, b] of buttons.entries())
      b.onfocus = () => {
        focus = i
      }
    if (kit.now === s) s.came?.()
  }
  s.came = () => buttons[focus].focus({ preventScroll: true })
  s.on = (cmd: string) => {
    if (cmd === 'back') back()
    else if (cmd === 'ok') buttons[focus].click()
    else {
      focus = (focus + (cmd === 'up' || cmd === 'left' ? -1 : 1) + buttons.length) % buttons.length
      buttons[focus].focus()
    }
    return true
  }
  s.went = () => {
    body.inert = true
  }
  return (d: Lobby) => {
    body.inert = false
    fill(d)
    if (kit.now !== s) kit.open(s)
  }
}
