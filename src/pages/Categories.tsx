import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { CATEGORY_ICONS, Icon } from '../components/Icon'
import { cx, Loading, Segmented, Sheet, SubHeader } from '../components/ui'
import { useCategories, useRemove, useSave } from '../lib/api'
import type { Category, Kind } from '../lib/types'

export function Categories() {
  const [params, setParams] = useSearchParams()
  const kind: Kind = params.get('kind') === 'income' ? 'income' : 'expense'
  const categories = useCategories()
  const save = useSave('categories')
  const [name, setName] = useState('')
  const [icon, setIcon] = useState('heart')
  const [editing, setEditing] = useState<Category | null>(null)
  const list = (categories.data ?? []).filter((c) => c.kind === kind)

  const add = () => name.trim() && !save.isPending && save.mutate({ kind, name: name.trim(), icon }, { onSuccess: () => setName('') })

  return (
    <main className="page no-tabs categories">
      <SubHeader title="Categories" fallback="/more" />
      <Segmented wide label="Category type" value={kind} onChange={(k) => setParams({ kind: k }, { replace: true })} options={[['expense', 'Expenses'], ['income', 'Income']]} />
      {categories.isPending ? <Loading /> : (
        <div className="card top-gap">
          {[...list.filter((c) => !c.archived), ...list.filter((c) => c.archived)].map((c) => (
            <button type="button" key={c.id} className={cx('row tight', c.archived && 'faded')} aria-label={`Edit ${c.name}`} onClick={() => setEditing(c)}>
              <span className={cx('tile small', kind === 'income' && 'dark')}><Icon name={c.icon} /></span>
              <b className="grow">{c.name}{c.archived && <small> hidden</small>}</b>
              <Icon name="pencil" size={18} weight={2.2} />
            </button>
          ))}
        </div>
      )}
      <form className="new-category" onSubmit={(e) => { e.preventDefault(); add() }}>
        <h2>New {kind} category</h2>
        <IconStrip value={icon} onChange={setIcon} />
        <div className="line">
          <input className="field" aria-label="Category name" placeholder="Category name" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" enterKeyHint="done" />
          <button className="add" aria-label="Add category" disabled={!name.trim() || save.isPending}><Icon name="plus" size={22} weight={3} /></button>
        </div>
      </form>
      {editing && <EditCategory category={editing} close={() => setEditing(null)} />}
    </main>
  )
}

function IconStrip({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="icon-strip">
      {CATEGORY_ICONS.map((n) => <button type="button" key={n} aria-label={`Icon ${n}`} aria-pressed={n === value} onClick={() => onChange(n)}><Icon name={n} /></button>)}
    </div>
  )
}

function EditCategory({ category: c, close }: { category: Category; close: () => void }) {
  const save = useSave('categories')
  const remove = useRemove('categories')
  const [name, setName] = useState(c.name)
  const [icon, setIcon] = useState(c.icon)
  const busy = save.isPending || remove.isPending
  return (
    <Sheet title="Edit category" onClose={close} className="small">
      <form onSubmit={(e) => { e.preventDefault(); if (name.trim() && !busy) save.mutate({ id: c.id, name: name.trim(), icon }, { onSuccess: close }) }}>
        <label className="field-block"><span className="field-label">Name</span><input className="field" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} /></label>
        <div className="field-block light-strip"><p className="field-label">Icon</p><IconStrip value={icon} onChange={setIcon} /></div>
        <div className="field-block two">
          <button type="button" className="secondary" disabled={busy} onClick={() => save.mutate({ id: c.id, archived: !c.archived }, { onSuccess: close })}>{c.archived ? 'Show again' : 'Hide'}</button>
          <button type="button" className="secondary warn" disabled={busy} onClick={() => remove.mutate(c.id, { onSuccess: close })}>Delete</button>
        </div>
        <p className="hint inset">A category that already has transactions can’t be deleted. Hide it instead.</p>
        <button className="primary" disabled={!name.trim() || busy}><Icon name="check" weight={3} />Save category</button>
      </form>
    </Sheet>
  )
}
