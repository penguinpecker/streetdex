import React, { createContext, useContext, useState } from 'react'
import { PrivyProvider, usePrivy } from '@privy-io/react-auth'
import { LogIn, ArrowRight, ShieldCheck, Smartphone, LoaderCircle } from 'lucide-react'
import {
  connectSeekerWallet,
  disconnectSeekerWallet,
  loadSavedSeekerWallet,
  signSeekerMessage,
} from './seekerWallet'

export const PRIVY_APP_ID = 'cmxxmah1p00hc0gjwmurrwjbw'

const AuthContext = createContext({
  authenticated: false,
  guest: false,
  email: '',
  walletAddress: '',
  seekerWallet: null,
  seekerBusy: false,
  login: () => {},
  connectSeeker: async () => {},
  signSeeker: async () => {},
  disconnectSeeker: async () => {},
  logout: () => {},
})

export function useStreetDexAuth() {
  return useContext(AuthContext)
}

function AuthShell({ children }) {
  const { ready, authenticated, user, login, logout } = usePrivy()
  const [guest, setGuest] = useState(() => localStorage.getItem('streetdex_guest') === '1')
  const [seekerWallet, setSeekerWallet] = useState(() => loadSavedSeekerWallet())
  const [seekerBusy, setSeekerBusy] = useState(false)
  const [seekerErr, setSeekerErr] = useState('')

  const email = user?.email?.address || user?.google?.email || ''
  const walletAddress =
    seekerWallet?.address ||
    user?.wallet?.address ||
    user?.linkedAccounts?.find((a) => a.type === 'wallet')?.address ||
    ''

  const enterGuest = () => {
    localStorage.setItem('streetdex_guest', '1')
    setGuest(true)
  }

  const connectSeeker = async () => {
    if (seekerBusy) return null
    setSeekerBusy(true)
    setSeekerErr('')
    try {
      const w = await connectSeekerWallet()
      setSeekerWallet(w)
      return w
    } catch (e) {
      setSeekerErr(e.message || 'Unable to connect Solana Seeker wallet')
      throw e
    } finally {
      setSeekerBusy(false)
    }
  }

  const disconnectSeeker = async () => {
    await disconnectSeekerWallet()
    setSeekerWallet(null)
  }

  const handleLogout = async () => {
    localStorage.removeItem('streetdex_guest')
    setGuest(false)
    if (seekerWallet) {
      await disconnectSeekerWallet().catch(() => {})
      setSeekerWallet(null)
    }
    if (authenticated) {
      await logout().catch(() => {})
    }
  }

  const isSignedIn = authenticated || Boolean(seekerWallet)

  const ctx = {
    authenticated: isSignedIn,
    privyAuthenticated: authenticated,
    guest,
    email,
    walletAddress,
    seekerWallet,
    seekerBusy,
    login,
    connectSeeker,
    signSeeker: signSeekerMessage,
    disconnectSeeker,
    logout: handleLogout,
  }

  if (!isSignedIn && !guest) {
    return (
      <div className="authScreen">
        <div className="authBackdrop">
          <img src="/images/2hero.webp" alt="Bugatti Bolide" />
        </div>
        <div className="authCard">
          <div className="authLogo">
            <img src="/mark.svg" alt="StreetDex" />
            <span>Street<em>Dex</em></span>
          </div>
          <h1>Spot. Collect. Trade. Battle.</h1>
          <p>
            Capture real cars, collect 3D holographic cards, trade on the marketplace, and battle head-to-head with instant gasless settlement.
          </p>
          <button
            className="btn primary full"
            disabled={!ready || seekerBusy}
            onClick={() => login()}
          >
            <LogIn size={18} />
            {ready ? 'Sign In / Create Account' : 'Loading…'}
          </button>
          <button
            className="btn full"
            style={{ marginTop: 10 }}
            disabled={seekerBusy}
            onClick={() => connectSeeker().catch(() => {})}
          >
            {seekerBusy ? <LoaderCircle size={17} className="spin" /> : <Smartphone size={17} />}
            {seekerBusy ? 'Opening Seeker Wallet…' : 'Connect Solana Seeker Wallet'}
          </button>
          {seekerErr && (
            <p role="alert" style={{ color: '#f87171', fontSize: 12, margin: '10px 0 0' }}>
              {seekerErr}
            </p>
          )}
          <button className="btn full authGuest" onClick={enterGuest}>
            Continue as Guest <ArrowRight size={16} />
          </button>
          <div className="authFoot">
            <ShieldCheck size={14} color="var(--accent)" />
            <span>Privy · Solana Seeker MWA · MagicBlock</span>
          </div>
        </div>
      </div>
    )
  }

  return <AuthContext.Provider value={ctx}>{children}</AuthContext.Provider>
}

export default function AuthGate({ children }) {
  return (
    <PrivyProvider
      appId={PRIVY_APP_ID}
      config={{
        appearance: {
          theme: 'dark',
          accentColor: '#c2fc38',
          logo: '/mark.svg',
          walletChainType: 'solana-only',
        },
        loginMethods: ['email', 'google', 'wallet'],
        embeddedWallets: {
          solana: {
            createOnLogin: 'users-without-wallets',
          },
        },
      }}
    >
      <AuthShell>{children}</AuthShell>
    </PrivyProvider>
  )
}
