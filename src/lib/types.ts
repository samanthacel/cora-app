export type TxType = 'expense' | 'income' | 'transfer'
export type Kind = 'expense' | 'income'

export interface Group {
  id: string
  name: string
  icon: string
  sort_order: number
}

export interface Wallet {
  id: string
  group_id: string
  name: string
  icon: string
  starting_balance: number
  counted: boolean
  archived: boolean
  sort_order: number
}

export interface Balance {
  wallet_id: string
  balance: number
  entries: number
}

export interface Category {
  id: string
  kind: Kind
  name: string
  icon: string
  archived: boolean
  sort_order: number
}

export interface Tx {
  id: string
  type: TxType
  amount: number
  wallet_id: string
  to_wallet_id: string | null
  category_id: string | null
  description: string
  occurred_on: string
  created_at: string
}

/** One line per wallet touched; a transfer produces two. `delta` is signed. */
export interface Entry {
  transaction_id: string
  wallet_id: string
  other_wallet_id: string | null
  type: TxType
  category_id: string | null
  description: string
  occurred_on: string
  created_at: string
  delta: number
}

export interface FlowRow {
  bucket: string
  income: number
  expense: number
  entries: number
}

export interface NetFlowRow {
  bucket: string
  delta: number
  entries: number
}

export interface BudgetRow {
  category_id: string | null
  amount: number
  repeats: boolean
  spent: number
}
