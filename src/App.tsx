import { QueryClientProvider, useQuery } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { BrowserRouter, Navigate, NavLink, Route, Routes, useLocation } from 'react-router'
import { ErrorBoundary } from './components/ErrorBoundary'
import { Icon, Mascot } from './components/Icon'
import { TxSheetProvider } from './components/TxSheet'
import { explain, queryClient } from './lib/api'
import { useAuth } from './lib/auth'
import { MoneyProvider } from './lib/money'
import { supabase } from './lib/supabase'
import { useToast } from './lib/toast'
import { Categories } from './pages/Categories'
import { Charts } from './pages/Charts'
import { Export } from './pages/Export'
import { Groups } from './pages/Groups'
import { Ledger } from './pages/Ledger'
import { Login, SecondStep } from './pages/Login'
import { More } from './pages/More'
import { PasscodeGate, PasscodeSettings } from './pages/Passcode'
import { Security } from './pages/Security'
import { WalletDetail } from './pages/WalletDetail'
import { EditGroup, EditWallet, NewWallet } from './pages/WalletForm'
import { Wallets } from './pages/Wallets'

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <MoneyProvider>
        <ErrorBoundary><Gate /></ErrorBoundary>
        <Toast />
      </MoneyProvider>
    </QueryClientProvider>
  )
}

function Gate() {
  const auth = useAuth()
  if (auth === 'loading') return <Splash />
  if (auth === 'signed-out') return <Login />
  if (auth === 'needs-code') return <SecondStep />
  return <PasscodeGate><Ready /></PasscodeGate>
}

const Splash = () => <main className="gate"><Mascot size={88} /></main>

/** Creates the starter groups and categories on the very first login. */
function Ready() {
  const setup = useQuery({
    queryKey: ['setup'],
    staleTime: Infinity,
    queryFn: async () => {
      const { error } = await supabase.rpc('setup_account')
      if (error) throw error
      return true
    },
  })
  if (setup.isError) {
    return (
      <main className="gate">
        <Mascot size={88} /><h1>Can’t open CORA</h1><p>{explain(setup.error)}</p>
        <button type="button" className="primary" onClick={() => setup.refetch()}>Try again</button>
      </main>
    )
  }
  if (!setup.data) return <Splash />
  return (
    <BrowserRouter>
      <TxSheetProvider>
        <ScrollToTop />
        <Routes>
          <Route path="/" element={<Ledger />} />
          <Route path="/wallets" element={<Wallets />} />
          <Route path="/wallets/new" element={<NewWallet />} />
          <Route path="/wallets/:id" element={<WalletDetail />} />
          <Route path="/wallets/:id/edit" element={<EditWallet />} />
          <Route path="/groups" element={<Groups />} />
          <Route path="/groups/:id" element={<EditGroup />} />
          <Route path="/categories" element={<Categories />} />
          <Route path="/charts/:tab?" element={<Charts />} />
          <Route path="/export" element={<Export />} />
          <Route path="/more" element={<More />} />
          <Route path="/security" element={<Security />} />
          <Route path="/passcode" element={<PasscodeSettings />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        <TabBar />
      </TxSheetProvider>
    </BrowserRouter>
  )
}

function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  return null
}

const TABS = [['/', 'ledger', 'Ledger'], ['/wallets', 'wallet', 'Wallets'], ['/charts', 'charts', 'Charts'], ['/more', 'more', 'More']]

function TabBar() {
  const { pathname } = useLocation()
  const main = pathname === '/' || pathname === '/wallets' || pathname === '/more' || pathname.startsWith('/charts')
  return (
    <div className={main ? 'tab-bar' : 'tab-bar sub'}>
      <nav aria-label="Main">
        {TABS.map(([to, icon, text]) => <NavLink key={to} to={to} end={to === '/'} aria-label={text}><Icon name={icon} size={22} /><span>{text}</span></NavLink>)}
      </nav>
    </div>
  )
}

function Toast() {
  const text = useToast()
  const ref = useRef<HTMLDivElement>(null)
  // A popover, because a plain element would hide behind an open pop-up.
  useEffect(() => {
    const el = ref.current
    if (!el?.showPopover) return
    el.hidePopover()
    if (text) el.showPopover()
  }, [text])
  return <div ref={ref} className="toast" role="status" popover="manual">{text}</div>
}
