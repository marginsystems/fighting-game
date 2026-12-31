# Online fights

On Open Web Arcade, choose **Practice world**, then a fighter. You train at once, in the same hall as everybody else who is online. You see what the others do, with their names over their heads.

- **Space** (View on a gamepad, or a tap on the name) challenges the player who is highlighted. They have 20 seconds.
- When somebody challenges you, **Space** accepts and **Backspace** says not now. An accepted challenge starts a fight.
- After the fight both can ask for a rematch or go back to the practice world. When your rival leaves, you are back there by yourself.
- Without a connection you train alone, and the game looks for the others again by itself.

For a fight with one friend, open the pause menu there and choose **Invite a friend**. **Private room** gives you a link and an eight-character code. A friend can open the link, pick a fighter and select **Join**. The first player waits up to five minutes. Share the invite privately.

Use player one's controls on either side. The HUD marks your side with YOU. Opening the exit menu leaves the match running. Both players must request a rematch. Leaving closes the room. A dropped connection ends the fight and has no effect on ladder scores.

A guest can play immediately. Choose **Sign up to save** during fighter selection to keep a favorite across devices. Arcade accounts can choose a username and add an optional public X handle. The handle appears on the matchup screen and is self-reported.

## The practice world

Everybody runs only their own training. The server passes on what each player holds (`do`: where they and their training partner stand, then runs of buttons and steps, about ten small messages a second while somebody moves and one every two seconds while they stand). Every browser gives each of the others a silent match of its own (`Shadow` in [src/game/floor.js](../src/game/floor.js)) that turns the buttons into the same movement again. Places are corrected in small parts.

The others stand in rows behind your own fight ([src/view/guests.js](../src/view/guests.js)): up to three with a body on a computer, one on a phone or a slow computer. Everybody else is a name in front of the crowd and can be challenged as well. Twelve players share one hall, then the server opens another. An accepted challenge turns both connections into a duel, from step 2 below.

## Client and server

The source download includes Sable, Mako and offline play. The Arcade build adds Vesper, Flint, Wren and Bram, each with their own moves. Both players need the same build: whoever does not have the body of the other one is asked to reload (builds from before Wren and Bram say "Connection lost"). Its match server and recorded character files are separate from this repository.

The embedded client asks its parent for a short-lived ticket. It accepts a matching response from an Arcade host and connects to the Last Rites WebSocket endpoint. Account credentials stay in the parent. A local preview can supply a loopback fixture.

1. The client sends a version 1 hello with a ticket, fighter, mode (floor, create or join) and `rules`, the mark of its rules (`RULES` in `src/game/replay.js`). A join includes the code. Each browser calculates the fight by itself, so the server must pair only players with the same mark and answer others with the `version` error. The mark changes with every number in `src/sim/moves.js` and with `REVISION` in `src/sim/match.js`.
2. The server assigns seats. Each player loads both bodies and sends ready. Start resets the input sequence and clock.
3. Players send button masks on change and refresh a hold every 150 ms. Both clients advance combat only from consecutive input pairs for 60 simulation steps per second. Duplicate frames are ignored. A gap or excessive backlog ends the connection.
4. Both rematch requests trigger another ready exchange. A fresh connection needs a fresh ticket.

The server orders inputs. Each browser calculates hits and damage, so this mode is for casual play. It has no ranked results, rollback or mid-match reconnect. See [the client](../src/game/online.js) and [two-seat tests](../test/online.test.js).
