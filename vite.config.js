import { defineConfig } from 'vite'
import { existsSync, readFileSync, rmSync } from 'node:fs'

// Fighters that are recorded in public/local (docs/MOCAP.md) never load their free body: it stays out of the build
const recordedOnly = {
  name: 'recorded-only', apply: 'build',
  closeBundle() {
    if (!existsSync('dist/local/manifest.json')) return
    const own = Object.keys(JSON.parse(readFileSync('dist/local/manifest.json', 'utf8')).fighters || {})
    for (const who of own) for (const f of [`dist/fighters/${who}`, `dist/fighters/base/${who}.glb`]) rmSync(f, { recursive: true, force: true })
  },
}

export default defineConfig({
  plugins: [recordedOnly],
  build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 2000 },
  server: { host: '127.0.0.1', fs: { allow: ['.', '../fighting-game-sources'] } },
})
