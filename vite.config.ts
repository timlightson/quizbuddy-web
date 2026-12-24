/// <reference types="node" />
import { createHash } from 'node:crypto'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

/**
 * Offline support: a service worker that saves every built file up front.
 * Pages always come from the network when there is one, so a deploy shows up on
 * the next load instead of being hidden behind the saved copy.
 */
const offline = (): Plugin => ({
  name: 'offline', apply: 'build', enforce: 'post',
  generateBundle(_, bundle) {
    const files = Object.keys(bundle).filter(f => !f.endsWith('.html') && !f.endsWith('.map'))
    const version = createHash('sha256').update(files.join()).digest('hex').slice(0, 12)
    this.emitFile({ type: 'asset', fileName: 'sw.js', source: `
const CACHE = 'quizbuddy-${version}'
const FILES = ${JSON.stringify(['./', ...files])}
self.addEventListener('install', e => e.waitUntil(
  caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())))
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('quizbuddy-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim())))
self.addEventListener('fetch', e => {
  const { request } = e
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return
  if (request.mode === 'navigate') {
    e.respondWith(fetch(request).catch(() => caches.match('./', { ignoreVary: true })))
  } else {
    e.respondWith(caches.match(request, { ignoreVary: true }).then(hit => hit || fetch(request)))
  }
})
` })
  },
})

// Served from https://timlightson.github.io/quizbuddy-web/, so assets need the
// repo name as a base. Routing is hash-based, which means Pages needs no
// rewrite rules and deep links survive a refresh.
export default defineConfig({
  base: process.env.GITHUB_ACTIONS ? '/quizbuddy-web/' : '/',
  plugins: [react(), offline()],
  server: {
    port: 5173,
    proxy: {
      '/account-api': {
        target: 'https://quizbuddy-account-sync.timmylightson.chatgpt.site',
        changeOrigin: true,
        rewrite: path => path.replace(/^\/account-api/, ''),
        headers: { origin: 'https://timlightson.github.io' },
      },
    },
  },
  build: { chunkSizeWarningLimit: 700 },
})
