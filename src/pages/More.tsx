import { useState } from 'react'
import { Link } from 'react-router'
import { Icon, Mascot } from '../components/Icon'
import { Confirm, cx } from '../components/ui'
import { signOut } from '../lib/auth'
import { useGroups } from '../lib/api'
import { hasPasscode } from '../lib/passcode'

export function More() {
  const groups = useGroups()
  const [leaving, setLeaving] = useState(false)
  return (
    <main className="page">
      <header className="main-header"><h1>More</h1></header>
      <section className="hero about">
        <i className="blob" />
        <Mascot size={56} ring="#FFE3DB" />
        <div><p className="name">CORA</p><p>CEL’s Organizer for<br />Revenue &amp; Assets</p></div>
      </section>
      <div className="card top-gap">
        <Item to="/categories" icon="tag" title="Categories" sub="Expense and income categories" />
        <Item to="/export" icon="sheet" tone="dark" title="Export to Excel" sub="By month or wallet · .xlsx" />
        <Item to="/charts/budget" icon="target" title="Budgets" sub="Monthly limits per category" />
        <Item to="/groups" icon="wallet" tone="rose" title="Wallet groups" sub={groups.data?.map((g) => g.name).join(', ') || 'Organise your wallets'} />
        <Item to="/security" icon="shield" tone="dark" title="Login & security" sub="Two-step login, password" />
        <Item to="/passcode" icon="lock" title="Passcode" sub={hasPasscode() ? 'On for this device' : 'Lock the app'} />
        <Item icon="coin" title="Currency" sub="Indonesian Rupiah (IDR)" />
        <Item icon="bell" title="Reminders" sub="Daily nudge to log spending · coming later" />
        <button type="button" className="row slim" onClick={() => setLeaving(true)}>
          <span className="tile small rose"><Icon name="out" /></span><b className="grow">Sign out</b>
        </button>
      </div>
      {leaving && <Confirm title="Sign out?" text="You’ll need your password to come back. Your data stays safe in the database." action="Sign out" onClose={() => setLeaving(false)} onConfirm={() => signOut()} />}
    </main>
  )
}

function Item({ to, icon, title, sub, tone }: { to?: string; icon: string; title: string; sub: string; tone?: 'dark' | 'rose' }) {
  const body = (
    <>
      <span className={cx('tile small', tone)}><Icon name={icon} /></span>
      <span className="grow"><b>{title}</b><small>{sub}</small></span>
      {to && <Icon name="right" size={16} weight={2.6} />}
    </>
  )
  return to ? <Link to={to} className="row slim">{body}</Link> : <div className="row slim">{body}</div>
}
