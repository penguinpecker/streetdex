const CANDIDATES = ['http://127.0.0.1:5213', 'http://10.0.2.2:5213', 'https://streetdex.pages.dev']

export function isNativeApp() {
  return Boolean(
    window.Capacitor?.isNativePlatform?.() ||
      (location.protocol === 'capacitor:') ||
      (location.hostname === 'localhost' && (!location.port || location.port === '80' || location.port === '443'))
  )
}

let resolvedBase = null

export function getSavedApiBase() {
  return (localStorage.getItem('streetdex_api_base') || '').trim().replace(/\/+$/, '')
}

export function setSavedApiBase(url) {
  const clean = (url || '').trim().replace(/\/+$/, '')
  if (clean) localStorage.setItem('streetdex_api_base', clean)
  else localStorage.removeItem('streetdex_api_base')
  resolvedBase = clean || null
}

export function getCurrentApiBase() {
  if (!isNativeApp()) return ''
  return resolvedBase || getSavedApiBase() || CANDIDATES[0]
}

async function probe(base) {
  const ctrl = new AbortController()
  const t = setTimeout(() => ctrl.abort(), 2200)
  try {
    const r = await fetch(base + '/api/state', { signal: ctrl.signal })
    if (r.ok) return base
  } catch {
    return null
  } finally {
    clearTimeout(t)
  }
  return null
}

async function resolveBase() {
  if (!isNativeApp()) return ''
  const saved = getSavedApiBase()
  if (saved) {
    resolvedBase = saved
    return saved
  }
  if (resolvedBase) return resolvedBase
  for (const c of CANDIDATES) {
    const ok = await probe(c)
    if (ok) {
      resolvedBase = ok
      return ok
    }
  }
  return CANDIDATES[0]
}

export async function api(url, body) {
  const base = await resolveBase()
  const opts = body
    ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
    : {}
  let r
  try {
    r = await fetch(base + '/api/' + url, opts)
  } catch (err) {
    if (isNativeApp() && !getSavedApiBase()) {
      for (const c of CANDIDATES) {
        if (c === base) continue
        try {
          const retry = await fetch(c + '/api/' + url, opts)
          if (retry.ok) {
            resolvedBase = c
            r = retry
            break
          }
        } catch {
          // continue probing
        }
      }
    }
    if (!r) throw err
  }
  const data = await r.json()
  if (!r.ok || data.error) throw Error(data.error || 'Try again')
  return data
}
