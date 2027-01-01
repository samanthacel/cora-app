import { dots } from './money'

export const MAX_INT_DIGITS = 12
export const MAX_DECIMALS = 2
export const MAX_EXPR_LEN = 40
export const LIMIT = 999_999_999_999
export type CalcKey =
  | '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '000' | '.'
  | '+' | '-' | '*' | '/' | 'back' | 'clear' | 'equals'

const isOp = (ch: string | undefined): boolean => ch === '+' || ch === '-' || ch === '*' || ch === '/'
const isDigit = (ch: string | undefined): boolean => !!ch && ch >= '0' && ch <= '9'

/** The trailing number being typed, after the last operator. */
function currentNumber(expr: string): string {
  for (let i = expr.length - 1; i >= 0; i--) {
    if (isOp(expr[i])) return expr.slice(i + 1)
  }
  return expr
}

export const hasOperator = (expr: string): boolean => [...expr].some((ch) => isOp(ch))

export function pressKey(expr: string, key: CalcKey): string {
  if (key === 'clear') return ''
  if (key === 'back') return expr.slice(0, -1)
  if (key === 'equals') {
    const v = evaluate(expr)
    return v !== null ? String(v) : expr
  }
  const cur = currentNumber(expr)
  if (isOp(key)) {
    if (!expr) return expr
    const last = expr.at(-1)
    if (isOp(last) || last === '.') return expr.slice(0, -1) + key
    return expr.length + 1 <= MAX_EXPR_LEN ? expr + key : expr
  }
  if (key === '.') {
    if (cur.includes('.')) return expr
    const add = cur === '' ? '0.' : '.'
    return expr.length + add.length <= MAX_EXPR_LEN ? expr + add : expr
  }
  if (key === '000') {
    if (!cur || cur === '0' || cur.includes('.')) return expr
    if (cur.length + 3 > MAX_INT_DIGITS) return expr
    return expr.length + 3 <= MAX_EXPR_LEN ? expr + '000' : expr
  }
  // Single digit 0-9
  const dot = cur.indexOf('.')
  if (dot >= 0) {
    if (cur.length - dot - 1 >= MAX_DECIMALS) return expr
    return expr.length + 1 <= MAX_EXPR_LEN ? expr + key : expr
  }
  if (cur === '0') return key === '0' ? expr : expr.slice(0, -1) + key
  if (cur.length >= MAX_INT_DIGITS) return expr
  return expr.length + 1 <= MAX_EXPR_LEN ? expr + key : expr
}

type Token = { kind: 'num'; value: number } | { kind: 'op'; op: string }

function tokenize(expr: string): Token[] | null {
  const tokens: Token[] = []
  let i = 0
  while (i < expr.length) {
    const ch = expr[i]
    if (isDigit(ch) || ch === '.') {
      let raw = ''
      let dotsSeen = 0
      let digits = 0
      while (i < expr.length && (isDigit(expr[i]) || expr[i] === '.')) {
        if (expr[i] === '.') dotsSeen++
        else digits++
        raw += expr[i]
        i++
      }
      if (digits === 0 || dotsSeen > 1) return null
      tokens.push({ kind: 'num', value: Number(raw) })
    } else if (isOp(ch)) {
      tokens.push({ kind: 'op', op: ch })
      i++
    } else {
      return null
    }
  }
  return tokens
}

function compute(expr: string): { value: number | null; reason: 'zero' | 'large' | null } {
  let src = expr
  let negative = false
  if (src.startsWith('-')) {
    negative = true
    src = src.slice(1)
  }
  const tokens = tokenize(src)
  if (!tokens) return { value: null, reason: 'large' }
  while (tokens.length && tokens.at(-1)!.kind === 'op') tokens.pop()
  if (tokens.length === 0) return { value: 0, reason: null }
  if (negative) {
    if (tokens[0].kind !== 'num') return { value: null, reason: 'large' }
    tokens[0] = { kind: 'num', value: -tokens[0].value }
  }

  let pos = 0
  let bad = false
  const peekOp = () => {
    const t = tokens[pos]
    return t && t.kind === 'op' ? t.op : ''
  }
  const factor = (): number => {
    const t = tokens[pos]
    if (!t || t.kind !== 'num') { bad = true; return NaN }
    pos++
    return t.value
  }
  const term = (): number => {
    let v = factor()
    while (!bad && (peekOp() === '*' || peekOp() === '/')) {
      const op = peekOp()
      pos++
      const r = factor()
      v = op === '*' ? v * r : v / r
    }
    return v
  }
  let result = term()
  while (!bad && (peekOp() === '+' || peekOp() === '-')) {
    const op = peekOp()
    pos++
    const r = term()
    result = op === '+' ? result + r : result - r
  }
  if (bad || pos !== tokens.length) return { value: null, reason: 'large' }
  if (!Number.isFinite(result)) return { value: null, reason: 'zero' }
  const rounded = Math.sign(result) * Math.round(Math.abs(result))
  if (Math.abs(rounded) > LIMIT) return { value: null, reason: 'large' }
  return { value: rounded, reason: null }
}

export function evaluate(expr: string): number | null {
  return compute(expr).value
}

/** Message for an invalid result, or null when evaluate() succeeds. */
export function calcError(expr: string): string | null {
  const r = compute(expr)
  if (r.value !== null) return null
  return r.reason === 'zero' ? "Can't divide by zero" : 'Too large'
}

const OP_DISPLAY: Record<string, string> = { '+': '+', '-': '−', '*': '×', '/': '÷' }

export function prettyExpr(expr: string): string {
  let out = ''
  let num = ''
  const flush = () => {
    if (!num) return
    const dot = num.indexOf('.')
    if (dot < 0) out += dots(Number(num))
    else out += `${dots(Number(num.slice(0, dot) || '0'))},${num.slice(dot + 1)}`
    num = ''
  }
  for (let i = 0; i < expr.length; i++) {
    const ch = expr[i]
    if (isDigit(ch) || ch === '.') num += ch
    else { flush(); out += OP_DISPLAY[ch] ?? ch }
  }
  flush()
  return out
}
