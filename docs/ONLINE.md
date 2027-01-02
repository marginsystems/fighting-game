# Online fights

After a solo match, choose **Find opponent** to play someone online with your current fighter. **Opponent waiting** means another player with compatible rules is already looking for a public fight. They can still leave or match with someone else. You only join when you choose to search.

The search goes on while you play. Take the next solo fight, practise or walk around the open world: a line under the clock shows how long you have been searching, and a tap on it cancels. When an opponent is found, the line says who it is and counts three seconds down before the fight you are in makes room. If the other player leaves before the duel starts, you are back where you were and the search goes on. If a fighter cannot load, you are back where you were. After the online fight **Back to the ladder** continues the run at the same fight with the same streak.

You can also choose **Open world**. Up to 24 people share a hall. You see the others walk around with their names over their heads. While no other player is there, or none of them has moved for a while, the next rival of the ladder waits in the hall. The name over its head says **Computer**, and the line below says which fight of the ladder it is. Walk up to it and press **Space**, or tap its name. It never comes for you, and it makes room as soon as a real player walks in. After the fight **Open world** brings you back, and the next rival waits. If you are alone, **Find opponent** searches the same public queue while you stay in the hall, so somebody who comes in can still challenge you. While the search runs, you can fight the rival of the ladder at once, wherever it stands.

- **WASD**, the arrows, the left stick or your thumb walk in any direction. `J`, `K` and `L` throw a blow at the air, `U` dances. Press `I` (the Fire binding), a trigger or shoulder button on a gamepad, or the ↑ button on the right on touch to jump. Keep moving for a running jump. In a duel use Up to jump.
- **Space** (View on a gamepad, or a tap on the name) challenges the player who is nearest. They have 20 seconds.
- When the hall is empty, **Space**, View or the button on screen starts a public search. Press it again to fight the rival of the ladder meanwhile. **Backspace** cancels the search.
- When a player elsewhere is already looking for a public fight, the line says **Opponent waiting**, and **Space** joins them. Nobody is taken along without that press.
- When somebody challenges you, **Space** accepts and **Backspace** says not now. An accepted challenge starts a fight.
- After the fight both can ask for a rematch or go back to the open world. When your rival leaves, you are back there by yourself.
- Another fighter is one step away: pause, then **Change fighter**.
- When the connection breaks you go on walking, and the game finds the others again by itself, mostly within a second or two.

For a fight with one friend, open the pause menu there and choose **Invite a friend**. **Private room** gives you a link and an eight-character code. A friend can open the link, pick a fighter and select **Join**. The first player waits up to five minutes. **Fight the computer** keeps the room open meanwhile: the line at the top counts the time, your friend is announced with their name, and three seconds later the two of you fight. Share the invite privately.

Use player one's controls on either side. The HUD marks your side with YOU. Opening the exit menu leaves the match running. Both players must request a rematch. Leaving closes the room. A dropped connection ends the fight and has no effect on ladder scores.

A guest can play immediately. Choose **Sign up to save** during fighter selection to keep a favorite across devices. Arcade accounts can choose a username and add an optional public X handle. The handle appears on the matchup screen and is self-reported.

## The open world

My own place lives in [src/game/roam.ts](../src/game/roam.ts): the floors one can walk on, what stands in the way, and how somebody speeds up, turns and stops. Each arena has a floor of its own there (`GROUNDS`): a new arena needs one as well. Two players may stand in different arenas, each sees the other one on their own ground. The silent match underneath only plays my blows. It hears the attack buttons and one Up press per jump, and what a blow moves in its lane happens along the way I look.

The others get my place about ten times a second while I move and every two seconds while I stand (`at`: x, z, heading, speed, dancing). They draw it .14 seconds late, so there is nearly always a next place to go to (`Trace`). Blows and jumps travel as held buttons (`do`), and a silent match of their own (`Shadow` in [src/game/floor.ts](../src/game/floor.ts)) turns them into the same movement again. So everybody in a hall sees everybody, also with different versions of the game. Only a fighter that this version does not know yet is left out. Only a duel needs the same one, and a challenge says so.

One walk, one run and one way of standing fit every fighter: [src/anim/roam](../src/anim/roam/gait.ts) keeps the turn of each bone away from the T pose, and each skeleton wears it with its own lengths. `tools/roam/strides.ts` makes them out of the Universal Animation Library. The idle is fitted to each skeleton before blending, with planted ankle targets and knees aligned with the toes. The length of a step follows the ground, so the feet do not slide.

Up to four others have a body on a computer, two when it is slow, one on a phone or with the light picture (`guests.most` in [src/game/game.ts](../src/game/game.ts)). They leave the picture before a duel begins. Everybody else is a name over the place where they are, and can be challenged as well. Twenty-four players share one hall, then the server opens another. An accepted challenge turns both connections into a duel, from step 2 below.

## Client and server

The source download includes Sable, Mako and offline play. The Arcade build adds Vesper, Flint, Wren, Bram and Grok, each with their own moves. Both players need the same build: whoever does not have the body of the other one is asked to reload (builds from before Wren and Bram say "Connection lost"). Its match server and recorded character files are separate from this repository.

The embedded client asks its parent for a short-lived ticket. It accepts a matching response from an Arcade host and connects to the Last Rites WebSocket endpoint. Account credentials stay in the parent. A local preview can supply a loopback fixture.

1. The client sends a version 1 hello with a ticket, fighter, mode (world, create, join, watch or quick) and `rules`, the mark of its rules (`RULES` in `src/game/replay.ts`). A join includes the code. Each browser calculates the fight by itself, so the server must pair only players with the same mark and answer others with the `version` error. The mark changes with every number in `src/sim/moves.ts` and with `REVISION` in `src/sim/match.ts`.
2. A `watch` connection receives only a boolean public availability signal for compatible rules. It expires after two minutes, and the client opens a new one as long as the result or the open world is on the screen. It cannot claim a seat. The `quick` connection joins the public queue. Neither mode shares a private room code.
3. The server assigns seats. Each player loads both bodies and sends ready. Start resets the input sequence and clock.
4. Players send button masks on change and refresh a hold every 150 ms. Both clients advance combat only from consecutive input pairs for 60 simulation steps per second. Duplicate frames are ignored. A gap ends the connection. A page behind another one draws nothing, so its steps pile up (three minutes of them at most) and are caught up with when it is looked at again.
5. Both rematch requests trigger another ready exchange. A fresh connection needs a fresh ticket.

The server orders inputs. Each browser calculates hits and damage, so this mode is for casual play. It has no ranked results, rollback or mid-match reconnect. See [the client](../src/game/online.ts) and [two-seat tests](../test/online.test.ts).
