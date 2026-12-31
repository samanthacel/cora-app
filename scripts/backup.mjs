// Saves a copy of your real data to backups/. Run it with: npm run backup
// Needs Docker Desktop running, and `npx supabase link` done once.
import { spawnSync } from 'node:child_process'
import { chmodSync, mkdirSync, statSync } from 'node:fs'

const now = new Date()
const stamp = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-')
const file = `backups/cora-${stamp}.sql`
mkdirSync('backups', { recursive: true, mode: 0o700 })

const run = spawnSync('npx', ['supabase', 'db', 'dump', '--remote', '--data-only', '--schema', 'public', '--file', file], { stdio: 'inherit' })
if (run.status !== 0) process.exit(run.status ?? 1)
if (statSync(file).size < 200) {
  console.error('The backup looks empty. Check that you are linked to the right project.')
  process.exit(1)
}
chmodSync(file, 0o600) // readable by your Mac user only
console.log(`Saved ${file}. It is not encrypted: keep it on your Mac, never in git or chat.`)
