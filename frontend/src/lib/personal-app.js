// The personal iPhone build (lib/demo.js PERSONAL): a home-screen web app with no server.
// Two things the server or the app stores would otherwise do: fetch a new version when asked,
// and keep every exercise animation on the phone for a gym without signal.
import { EXIDX, imgSrc, gifSrc, isCustomEx, figureOf } from './exercises.ts'
import { MEDIA_CACHE, prefetchMedia } from './media-prefetch.js'

/** Every same-origin still and animation of the catalogue, for the figure in use. */
export function allMediaUrls(S, base = globalThis.location?.href, index = EXIDX) {
  if (!base) return []
  const origin = new URL(base).origin
  const urls = new Set()
  for (const ex of Object.values(index)) {
    if (!ex || isCustomEx(ex)) continue
    for (const src of [ex.gif && gifSrc(ex, figureOf(S)), ex.img && imgSrc(ex, figureOf(S))]) {
      if (!src) continue
      const u = new URL(src, base)
      if (u.origin === origin) urls.add(u.href)
    }
  }
  return [...urls]
}

/** How many of `urls` the media cache holds. */
export async function countCached(urls, cache) {
  if (!cache) return 0
  let n = 0
  for (let i = 0; i < urls.length; i += 200) {
    const hits = await Promise.all(urls.slice(i, i + 200).map(u => cache.match(u).then(Boolean, () => false)))
    n += hits.filter(Boolean).length
  }
  return n
}

/**
 * Fetch every animation the cache lacks, through the service worker that keeps them, in chunks
 * so `progress(done, total)` can be shown. Stops when the network goes.
 */
export async function downloadAllMedia(S, { progress = () => {}, cachesApi = globalThis.caches, nav = globalThis.navigator } = {}) {
  const urls = allMediaUrls(S)
  if (!cachesApi) return { total: urls.length, have: 0 }
  // Ask the browser not to clear this on its own when space runs low.
  try { await nav?.storage?.persist?.() } catch { /* best effort */ }
  const cache = await cachesApi.open(MEDIA_CACHE)
  let have = await countCached(urls, cache)
  progress(have, urls.length)
  const online = () => nav?.onLine !== false
  for (let i = 0; i < urls.length && online(); i += 100) {
    const r = await prefetchMedia(urls.slice(i, i + 100), { cache, allowed: online })
    have += r.fetched
    progress(have, urls.length)
  }
  return { total: urls.length, have }
}

/**
 * Look for a new version: the service worker's script carries the build's hash, so a new build
 * is a new worker. Resolves 'offline', 'latest' or 'updating' (the page reloads on its own).
 */
export async function checkForUpdate({ nav = globalThis.navigator, reload = () => globalThis.location.reload(), wait = 15000 } = {}) {
  if (nav?.onLine === false) return 'offline'
  const reg = await nav?.serviceWorker?.getRegistration?.()
  if (!reg) { reload(); return 'updating' }
  try { await reg.update() } catch { return 'offline' }
  const next = reg.installing || reg.waiting
  if (!next) return 'latest'
  await new Promise(resolve => {
    const done = () => resolve()
    nav.serviceWorker.addEventListener('controllerchange', done, { once: true })
    next.addEventListener?.('statechange', () => { if (next.state === 'activated') done() })
    setTimeout(done, wait)
  })
  reload()
  return 'updating'
}
