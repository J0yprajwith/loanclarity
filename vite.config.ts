import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

/** Writes sw.js with this build's exact files, so one visit is enough to work offline. */
const serviceWorker = (): Plugin => ({
  name: 'service-worker',
  apply: 'build',
  generateBundle(_, bundle) {
    const files = ['/', '/favicon.svg', '/manifest.webmanifest', ...Object.keys(bundle).filter(f => f.startsWith('assets/')).map(f => '/' + f)]
    const template = readFileSync('src/sw.template.js', 'utf8')
    const version = createHash('sha256').update(files.join() + readFileSync('index.html', 'utf8') + template).digest('hex').slice(0, 10)
    this.emitFile({ type: 'asset', fileName: 'sw.js', source: template.replace('__VERSION__', version).replace('__FILES__', JSON.stringify(files)) })
  },
})

export default defineConfig({ plugins: [react(), serviceWorker()], build: { assetsInlineLimit: 0 } })
