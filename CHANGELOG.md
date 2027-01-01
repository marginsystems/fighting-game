# Changelog

## 2.0.0

### Playing

- A kicking leg comes back in one motion. A recorded fighter turns to face left, keeping the weapon and stance on the same side of the body.
- Play the public edition with Sable, Mako and Dawn Mage. The Arcade edition also supports the recorded cast.
- The TypeScript migration preserves revision 8 damage, timing, input windows and replay rules.

### Building and remixing

- The game, tests and tools use strict TypeScript. Use Node 22.20 or later and run `npm run check` before sending a change.
- The [audit](docs/audit.md) covers the split into smaller modules, shared types, validation of saved data and checks for deployment.
- The [Tomcat walkthrough](REMIX.md) explains how to adapt the model, animate the tail and replace the voice. Its two example checksums account for the new display name.

[Changes since 1.4.0](https://github.com/marginsystems/fighting-game/compare/v1.4.0...v2.0.0)
