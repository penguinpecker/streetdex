import bs58 from 'bs58'

const STORAGE_KEY = 'streetdex_seeker_wallet'
const APP_IDENTITY = {
  name: 'StreetDex',
  uri: 'https://streetdex.pages.dev',
  icon: '/mark.svg',
}

const pending = new Map()

if (typeof window !== 'undefined') {
  window.__streetDexSeekerReply = (payload) => {
    const entry = pending.get(payload?.id)
    if (!entry) return
    pending.delete(payload.id)
    if (payload.error) entry.reject(new Error(payload.error))
    else entry.resolve(payload.data || {})
  }
}

function base64ToBytes(b64) {
  const bin = atob(b64)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

function bytesToBase64(bytes) {
  let s = ''
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i])
  return btoa(s)
}

function randomHex(len = 16) {
  const arr = new Uint8Array(len)
  crypto.getRandomValues(arr)
  return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('')
}

export function hasNativeSeekerBridge() {
  return typeof window !== 'undefined' && typeof window.StreetDexSeeker?.postMessage === 'function'
}

function callNativeSeeker(action, params = {}) {
  return new Promise((resolve, reject) => {
    if (!hasNativeSeekerBridge()) {
      reject(new Error('Native Seeker bridge unavailable'))
      return
    }
    const id = 'sd_' + randomHex(8)
    const timer = setTimeout(() => {
      pending.delete(id)
      reject(new Error('Wallet request timed out'))
    }, 95000)
    pending.set(id, {
      resolve: (data) => {
        clearTimeout(timer)
        resolve(data)
      },
      reject: (err) => {
        clearTimeout(timer)
        reject(err)
      },
    })
    window.StreetDexSeeker.postMessage(JSON.stringify({ id, action, ...params }))
  })
}

export function loadSavedSeekerWallet() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function saveSeekerWallet(wallet) {
  if (wallet) localStorage.setItem(STORAGE_KEY, JSON.stringify(wallet))
  else localStorage.removeItem(STORAGE_KEY)
}

function getInjectedSolanaProvider() {
  if (typeof window === 'undefined') return null
  if (window.phantom?.solana?.isPhantom) return { provider: window.phantom.solana, label: 'Phantom' }
  if (window.solflare?.isSolflare) return { provider: window.solflare, label: 'Solflare' }
  if (window.backpack?.isBackpack) return { provider: window.backpack, label: 'Backpack' }
  if (window.solana) return { provider: window.solana, label: window.solana.isPhantom ? 'Phantom' : 'Solana Wallet' }
  return null
}

export async function detectSeekerAvailability() {
  if (hasNativeSeekerBridge()) {
    try {
      const r = await callNativeSeeker('isAvailable')
      return { available: Boolean(r.available), mode: 'native-mwa' }
    } catch {
      return { available: false, mode: 'native-mwa' }
    }
  }
  if (typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent)) {
    return { available: true, mode: 'web-mwa' }
  }
  const injected = getInjectedSolanaProvider()
  if (injected) return { available: true, mode: 'injected', label: injected.label }
  return { available: false, mode: 'none' }
}

export async function connectSeekerWallet() {
  const challenge = randomHex(16)

  // 1. Native Android Solana Seeker MWA 2.0.7 Bridge (APK)
  if (hasNativeSeekerBridge()) {
    const res = await callNativeSeeker('connect', { cluster: 'devnet', challenge })
    const address = bs58.encode(base64ToBytes(res.publicKeyBase64))
    const wallet = {
      address,
      label: res.label || 'Solana Seeker',
      cluster: 'devnet',
      adapter: 'Solana Seeker MWA',
      signature: res.signatureBase64 ? bs58.encode(base64ToBytes(res.signatureBase64)) : null,
    }
    saveSeekerWallet(wallet)
    return wallet
  }

  // 2. Android Mobile Browser MWA (@solana-mobile/mobile-wallet-adapter-protocol-web3js)
  if (typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent)) {
    const { transact } = await import('@solana-mobile/mobile-wallet-adapter-protocol-web3js')
    const wallet = await transact(async (mobileWallet) => {
      const auth = await mobileWallet.authorize({
        cluster: 'devnet',
        identity: APP_IDENTITY,
      })
      const acct = auth.accounts[0]
      const pubBytes = typeof acct.address === 'string' ? base64ToBytes(acct.address) : new Uint8Array(acct.address)
      const address = bs58.encode(pubBytes)
      return {
        address,
        label: acct.label || 'Solana Seeker',
        cluster: 'devnet',
        adapter: 'Solana Seeker MWA',
        authToken: auth.auth_token,
      }
    })
    saveSeekerWallet(wallet)
    return wallet
  }

  // 3. Desktop / Browser External Solana Wallet (Phantom, Solflare, Backpack, Wallet Standard)
  const injected = getInjectedSolanaProvider()
  if (!injected) {
    throw new Error('No Solana wallet detected. Open on Solana Seeker or install Phantom / Solflare.')
  }
  const res = await injected.provider.connect()
  const pubkey = res?.publicKey?.toBase58?.() || injected.provider.publicKey?.toBase58?.()
  if (!pubkey) throw new Error('Wallet connection declined')
  const wallet = {
    address: pubkey,
    label: injected.label,
    cluster: 'devnet',
    adapter: injected.label + ' (Solana)',
  }
  saveSeekerWallet(wallet)
  return wallet
}

export async function signSeekerMessage(messageText) {
  if (hasNativeSeekerBridge()) {
    const res = await callNativeSeeker('signMessage', { message: messageText })
    return {
      address: bs58.encode(base64ToBytes(res.publicKeyBase64)),
      signature: bs58.encode(base64ToBytes(res.signatureBase64)),
    }
  }
  if (typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent)) {
    const saved = loadSavedSeekerWallet()
    const { transact } = await import('@solana-mobile/mobile-wallet-adapter-protocol-web3js')
    return transact(async (mobileWallet) => {
      const auth = await mobileWallet.authorize({
        cluster: 'devnet',
        identity: APP_IDENTITY,
        auth_token: saved?.authToken,
      })
      const acct = auth.accounts[0]
      const payload = new TextEncoder().encode(messageText)
      const [sigBytes] = await mobileWallet.signMessages({
        addresses: [acct.address],
        payloads: [payload],
      })
      return {
        address: bs58.encode(base64ToBytes(acct.address)),
        signature: bs58.encode(new Uint8Array(sigBytes)),
      }
    })
  }
  const injected = getInjectedSolanaProvider()
  if (!injected?.provider?.signMessage) throw new Error('Connected wallet does not support message signing')
  const encoded = new TextEncoder().encode(messageText)
  const signed = await injected.provider.signMessage(encoded, 'utf8')
  const sigBytes = signed?.signature || signed
  return {
    address: injected.provider.publicKey.toBase58(),
    signature: bs58.encode(new Uint8Array(sigBytes)),
  }
}

export async function signAndSendSeekerTransaction(serializedTxBytes) {
  if (hasNativeSeekerBridge()) {
    const res = await callNativeSeeker('signAndSendTransaction', {
      transactionBase64: bytesToBase64(serializedTxBytes),
    })
    return bs58.encode(base64ToBytes(res.signatureBase64))
  }
  throw new Error('Transaction signing requires Solana Seeker Mobile Wallet Adapter')
}

export async function disconnectSeekerWallet() {
  try {
    if (hasNativeSeekerBridge()) {
      await callNativeSeeker('disconnect').catch(() => {})
    } else {
      const injected = getInjectedSolanaProvider()
      await injected?.provider?.disconnect?.().catch(() => {})
    }
  } finally {
    saveSeekerWallet(null)
  }
}
