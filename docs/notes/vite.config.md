# Notes on vite.config

What the code does not say by itself: reasons, measured numbers and traps, by file and function. Update the note when you change the code it is about.

## vite.config.ts

- `recordedOnly`: Fighters that are recorded in public/local (docs/MOCAP.md) never load their free body: it stays out of the build
- `config`: A clean download has no optional cast to request from the local server.
- `closeBundle`: only here: npm run dev shows the free pair
