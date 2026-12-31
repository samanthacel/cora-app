import { Link, useNavigate } from 'react-router'
import { Icon } from '../components/Icon'
import { Loading, RoundButton, SubHeader } from '../components/ui'
import { useGroups, useWallets } from '../lib/api'

export function Groups() {
  const navigate = useNavigate()
  const groups = useGroups()
  const wallets = useWallets()
  return (
    <main className="page no-tabs">
      <SubHeader title="Wallet groups" fallback="/more" right={<RoundButton icon="plus" label="New group" dark onClick={() => navigate('/wallets/new?what=group')} />} />
      {!groups.data ? <Loading /> : (
        <div className="card top-gap">
          {groups.data.map((g) => (
            <Link key={g.id} to={`/groups/${g.id}`} className="row slim">
              <span className="tile small"><Icon name={g.icon} /></span>
              <span className="grow"><b>{g.name}</b><small>{wallets.data?.filter((w) => w.group_id === g.id).map((w) => w.name).join(', ') || 'No wallets yet'}</small></span>
              <Icon name="pencil" size={18} weight={2.2} />
            </Link>
          ))}
        </div>
      )}
    </main>
  )
}
