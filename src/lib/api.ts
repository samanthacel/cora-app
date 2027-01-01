import { MutationCache, QueryCache, QueryClient, useMutation, useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { firstDay, lastDay } from './dates'
import { supabase } from './supabase'
import { toast } from './toast'
import type { Balance, BudgetRow, Category, Entry, FlowRow, Group, Kind, NetFlowRow, Tx, Wallet } from './types'

interface DbError { message: string; code?: string }

/** Turn database errors into something a person can act on. */
export function explain(e: unknown): string {
  const { message = '', code } = (e ?? {}) as DbError
  if (/fetch|network|load failed/i.test(message)) return 'No connection. Check your internet and try again.'
  if (code === '23503') return 'This is still used by other records, so it can’t be deleted.'
  if (code === '42501' || code === 'PGRST301') return 'Your login has expired. Please sign in again.'
  if (code === '23514') return 'Something in this form isn’t valid. Check the amount and name.'
  return message || 'Something went wrong. Please try again.'
}

export const queryClient = new QueryClient({
  // Kept in memory only. Nothing financial is written to the phone's storage.
  queryCache: new QueryCache({ onError: (e) => toast(explain(e)) }),
  mutationCache: new MutationCache({
    onError: (e) => toast(explain(e)),
    // Refresh everything after a change. Deliberately not awaited: a deleted record
    // would take its own edit page away before that page could navigate back.
    onSuccess: () => void queryClient.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'setup' }),
  }),
  defaultOptions: {
    // 'always': without a connection, say so at once instead of waiting silently.
    queries: { staleTime: 30_000, retry: 1, networkMode: 'always' },
    mutations: { networkMode: 'always' },
  },
})

async function ok<T>(request: PromiseLike<{ data: unknown; error: DbError | null }>): Promise<T> {
  const { data, error } = await request
  if (error) throw error
  return data as T
}

/** Supabase returns at most 1000 rows per request, so keep asking until done. */
async function all<T>(page: (from: number, to: number) => PromiseLike<{ data: unknown; error: DbError | null }>) {
  const rows: T[] = []
  for (;;) {
    const batch = await ok<T[]>(page(rows.length, rows.length + 999))
    rows.push(...batch)
    if (batch.length < 1000) return rows
  }
}

// ---- reading ---------------------------------------------------------------

export const useGroups = () =>
  useQuery({
    queryKey: ['groups'],
    queryFn: () => ok<Group[]>(supabase.from('wallet_groups').select('id,name,icon,sort_order').order('sort_order').order('created_at')),
  })

export const useWallets = () =>
  useQuery({
    queryKey: ['wallets'],
    queryFn: () =>
      ok<Wallet[]>(
        supabase.from('wallets').select('id,group_id,name,icon,starting_balance,counted,archived,sort_order').order('sort_order').order('created_at'),
      ),
  })

/** Wallets in the order you see them: group by group. */
export function useOrderedWallets(): Wallet[] | undefined {
  const { data: groups } = useGroups()
  const { data: wallets } = useWallets()
  return useMemo(() => {
    if (!groups || !wallets) return undefined
    const place = new Map(groups.map((g, i) => [g.id, i]))
    return [...wallets].sort((a, b) => (place.get(a.group_id) ?? 0) - (place.get(b.group_id) ?? 0))
  }, [groups, wallets])
}

export const useBalances = () =>
  useQuery({ queryKey: ['balances'], queryFn: () => ok<Balance[]>(supabase.from('wallet_balances').select('*')) })

export const useCategories = () =>
  useQuery({
    queryKey: ['categories'],
    queryFn: () => ok<Category[]>(supabase.from('categories').select('id,kind,name,icon,archived,sort_order').order('sort_order').order('created_at')),
  })

const TX = 'id,type,amount,wallet_id,to_wallet_id,category_id,description,occurred_on,created_at'

export const useMonthTx = (month: number) =>
  useQuery({
    queryKey: ['tx', month],
    queryFn: () =>
      all<Tx>((a, b) =>
        supabase.from('transactions').select(TX)
          .gte('occurred_on', firstDay(month)).lte('occurred_on', lastDay(month))
          .order('occurred_on', { ascending: false }).order('created_at', { ascending: false }).order('id')
          .range(a, b),
      ),
  })

export const useWalletTx = (wallet: string, month: number) =>
  useQuery({
    queryKey: ['tx', 'wallet', wallet, month],
    queryFn: () =>
      all<Tx>((a, b) =>
        supabase.from('transactions').select(TX)
          .or(`wallet_id.eq.${wallet},to_wallet_id.eq.${wallet}`)
          .gte('occurred_on', firstDay(month)).lte('occurred_on', lastDay(month))
          .order('occurred_on', { ascending: false }).order('created_at', { ascending: false }).order('id')
          .range(a, b),
      ),
  })

export const useSearch = (text: string) =>
  useQuery({
    queryKey: ['tx', 'search', text],
    enabled: text.trim().length > 1,
    queryFn: () => ok<Tx[]>(supabase.rpc('search_transactions', { p_query: text })),
  })

export const useCashFlow = (from: number, to: number, bucket: 'day' | 'month') =>
  useQuery({
    queryKey: ['flow', from, to, bucket],
    queryFn: () => ok<FlowRow[]>(supabase.rpc('cash_flow', { p_from: firstDay(from), p_to: lastDay(to), p_bucket: bucket })),
  })

export const useWalletFlow = (wallet: string, month: number) =>
  useQuery({
    queryKey: ['wallet-flow', wallet, month],
    queryFn: () =>
      ok<{ day: string; money_in: number; money_out: number }[]>(
        supabase.rpc('wallet_flow', { p_wallet: wallet, p_from: firstDay(month), p_to: lastDay(month) }),
      ),
  })

export const useBalanceBefore = (month: number, wallet?: string) =>
  useQuery({
    queryKey: ['balance-before', month, wallet ?? 'all'],
    queryFn: () => ok<number>(supabase.rpc('balance_before', { p_day: firstDay(month), p_wallet: wallet ?? null })),
  })

export const useNetWorthBefore = (month: number) =>
  useQuery({
    queryKey: ['net-worth-before', month],
    queryFn: () => ok<number>(supabase.rpc('net_worth_before', { p_day: firstDay(month) })),
  })

export const useNetWorthFlow = (from: number, to: number, bucket: 'day' | 'month') =>
  useQuery({
    queryKey: ['net-worth-flow', from, to, bucket],
    queryFn: () => ok<NetFlowRow[]>(supabase.rpc('net_worth_flow', { p_from: firstDay(from), p_to: lastDay(to), p_bucket: bucket })),
  })

export const useCategoryTotals = (from: number, to: number, kind: Kind) =>
  useQuery({
    queryKey: ['category-totals', from, to, kind],
    queryFn: () =>
      ok<{ category_id: string; total: number }[]>(
        supabase.rpc('category_totals', { p_from: firstDay(from), p_to: lastDay(to), p_kind: kind }),
      ),
  })

export const useBudgets = (month: number) =>
  useQuery({
    queryKey: ['budgets', month],
    queryFn: () => ok<BudgetRow[]>(supabase.rpc('budget_status', { p_month: firstDay(month) })),
  })

export const useEntries = (wallets: string[], months: number[]) =>
  useQuery({
    queryKey: ['entries', [...wallets].sort(), [...months].sort((a, b) => a - b)],
    enabled: wallets.length > 0 && months.length > 0,
    queryFn: async () => {
      const chosen = new Set(months)
      const rows = await all<Entry>((a, b) =>
        supabase.from('wallet_entries').select('*')
          .in('wallet_id', wallets)
          .gte('occurred_on', firstDay(Math.min(...months))).lte('occurred_on', lastDay(Math.max(...months)))
          .order('occurred_on').order('created_at').order('transaction_id').order('wallet_id')
          .range(a, b),
      )
      return rows.filter((r) => chosen.has(Number(r.occurred_on.slice(0, 4)) * 12 + Number(r.occurred_on.slice(5, 7)) - 1))
    },
  })

// ---- writing ---------------------------------------------------------------
// user_id is never sent: the database fills it in from the login.

type Table = 'wallet_groups' | 'wallets' | 'categories' | 'transactions'

export const useSave = (table: Table) =>
  useMutation({
    mutationFn: ({ id, ...row }: { id?: string } & Record<string, unknown>) =>
      ok<{ id: string }>(
        id
          ? supabase.from(table).update(row).eq('id', id).select('id').single()
          : supabase.from(table).insert(row).select('id').single(),
      ),
  })

export const useRemove = (table: Table) =>
  useMutation({
    mutationFn: (id: string) => ok(supabase.from(table).delete().eq('id', id).select('id').single()),
  })

export const useSaveBudget = () =>
  useMutation({
    mutationFn: (b: { category_id: string | null; month: number; amount: number; repeats: boolean }) =>
      ok(
        supabase.from('budgets').upsert(
          { category_id: b.category_id, start_month: firstDay(b.month), amount: b.amount, repeats: b.repeats },
          { onConflict: 'user_id,category_id,start_month' },
        ),
      ),
  })
