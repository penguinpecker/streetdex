import React, { createContext, useContext, useState } from 'react'
import { PrivyProvider, usePrivy } from '@privy-io/react-auth'
import { LogIn, ArrowRight, ShieldCheck } from 'lucide-react'

export const PRIVY_APP_ID = 'cmxxmah1p00hc0gjwmurrwjbw'

const AuthContext = createContext({
  authenticated: false,
  guest: false,
  email: '',
  walletAddress: '',
  login: () => {},
  logout: () => {},
})

export function useStreetDexAuth() {
  return useContext(AuthContext)
}

function AuthShell({ children }) {
  const { ready, authenticated, user, login, logout } = usePrivy()
  const [guest, setGuest] = useState(() => localStorage.getItem('streetdex_guest') === '1')

  const email = user?.email?.address || user?.google?.email || ''
  const walletAddress =
    user?.wallet?.address ||
    user?.linkedAccounts?.find((a) => a.type === 'wallet')?.address ||
    ''

  const enterGuest = () => {
    localStorage.setItem('streetdex_guest', '1')
    setGuest(true)
  }

  const handleLogout = async () => {
    localStorage.removeItem('streetdex_guest')
    setGuest(false)
    if (authenticated) {
      await logout().catch(() => {})
    }
  }

  const ctx = {
    authenticated,
    guest,
    email,
    walletAddress,
    login,
    logout: handleLogout,
  }

  if (!authenticated && !guest) {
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
            disabled={!ready}
            onClick={() => login()}
          >
            <LogIn size={18} />
            {ready ? 'Sign In / Create Account' : 'Loading…'}
          </button>
          <button className="btn full authGuest" onClick={enterGuest}>
            Continue as Guest <ArrowRight size={16} />
          </button>
          <div className="authFoot">
            <ShieldCheck size={14} color="var(--accent)" />
            <span>Powered by Privy · Solana Devnet · MagicBlock</span>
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
