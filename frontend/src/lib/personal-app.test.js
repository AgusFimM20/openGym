import { describe, expect, it, vi } from 'vitest'
import { allMediaUrls, countCached, checkForUpdate } from './personal-app.js'

const index = {
  '0025': { id: '0025', img: '0025.webp', gif: '0025.mp4' },
  '0047': { id: '0047', img: '0047.webp' },
  mine: { id: 'mine', custom: true, img: 'x.webp' },
}

describe('allMediaUrls', () => {
  it('lists the stills and animations of the catalogue on this origin, never a custom exercise', () => {
    const urls = allMediaUrls({}, 'https://me.github.io/openGym/', index)
    expect(urls.length).toBeGreaterThanOrEqual(3)
    expect(urls.every(u => u.startsWith('https://me.github.io/'))).toBe(true)
    expect(urls.some(u => u.includes('x.webp'))).toBe(false)
  })
})

describe('countCached', () => {
  it('counts what the cache holds', async () => {
    const cache = { match: async u => (u.endsWith('a') ? new Response('') : undefined) }
    expect(await countCached(['1a', '2b', '3a'], cache)).toBe(2)
    expect(await countCached(['1a'], null)).toBe(0)
  })
})

describe('checkForUpdate', () => {
  it('says offline without a network', async () => {
    expect(await checkForUpdate({ nav: { onLine: false } })).toBe('offline')
  })
  it('says latest when no new worker turns up', async () => {
    const reg = { update: vi.fn(async () => {}), installing: null, waiting: null }
    const nav = { onLine: true, serviceWorker: { getRegistration: async () => reg } }
    expect(await checkForUpdate({ nav })).toBe('latest')
    expect(reg.update).toHaveBeenCalled()
  })
  it('reloads once a new version takes over', async () => {
    const listeners = {}
    const next = { state: 'installing', addEventListener: () => {} }
    const reg = { update: async () => {}, installing: next, waiting: null }
    const nav = { onLine: true, serviceWorker: { getRegistration: async () => reg, addEventListener: (k, f) => { listeners[k] = f } } }
    const reload = vi.fn()
    const p = checkForUpdate({ nav, reload, wait: 5000 })
    await new Promise(r => setTimeout(r, 0))
    listeners.controllerchange()
    expect(await p).toBe('updating')
    expect(reload).toHaveBeenCalledOnce()
  })
})
