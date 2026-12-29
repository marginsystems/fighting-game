# Online fights

On Open Web Arcade, choose **Online fight**, then a fighter. **Quick match** pairs two waiting players. **Private room** gives you a link and an eight-character code. A friend can open the link, pick a fighter and select **Join**. The first player waits up to five minutes. Share the invite privately.

Use player one's controls on either side. The HUD marks your side with YOU. Opening the exit menu leaves the match running. Both players must request a rematch. Leaving closes the room. A dropped connection ends the fight and has no effect on ladder scores.

A guest can play immediately. Choose **Sign up to save** during fighter selection to keep a favorite across devices. Arcade accounts can choose a username and add an optional public X handle. The handle appears on the matchup screen and is self-reported.

## Client and server

The source download includes Sable, Mako and offline play. The Arcade build adds Vesper and Flint, who share their moves with Sable and Mako respectively. Its match server and recorded character files are separate from this repository.

The embedded client asks its parent for a short-lived ticket. It accepts a matching response from an Arcade host and connects to the Last Rites WebSocket endpoint. Account credentials stay in the parent. A local preview can supply a loopback fixture.

1. The client sends a version 1 hello with a ticket, fighter and mode (quick, create or join). A join includes the code.
2. The server assigns seats. Each player loads both bodies and sends ready. Start resets the input sequence and clock.
3. Players send button masks on change and refresh a hold every 150 ms. Both clients advance combat only from consecutive input pairs for 60 simulation steps per second. Duplicate frames are ignored. A gap or excessive backlog ends the connection.
4. Both rematch requests trigger another ready exchange. A fresh connection needs a fresh ticket.

The server orders inputs. Each browser calculates hits and damage, so this mode is for casual play. It has no ranked results, rollback or mid-match reconnect. See [the client](../src/game/online.js) and [two-seat tests](../test/online.test.js).
