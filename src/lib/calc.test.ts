import { describe, expect, it } from 'vitest'
import { calcError, evaluate, MAX_EXPR_LEN, prettyExpr, pressKey, type CalcKey } from './calc'

describe('evaluate', () => {
  const cases: [string, number | null][] = [
    ['', 0],
    ['2+3*4', 14],
    ['10-2-3', 5],
    ['100/3', 33],
    ['1000/8', 125],
    ['12.5*3', 38],
    ['0.5*1', 1],
    ['5+', 5],
    ['1.5+1.5', 3],
    ['5-8', -3],
    ['5/0', null],
    ['999999999999+1', null],
  ]
  it.each(cases)('%j -> %j', (expr, want) => {
    expect(evaluate(expr)).toBe(want)
  })

  it('ignores a trailing dot and handles negatives from equals', () => {
    expect(evaluate('5.')).toBe(5)
    expect(evaluate('-3')).toBe(-3)
    expect(evaluate('-3+5')).toBe(2)
  })

  it('rounds half away from zero once at the end', () => {
    expect(evaluate('-12.5*3')).toBe(-38)
    expect(evaluate('10/3*3')).toBe(10)
  })

  it('explains invalid results', () => {
    expect(calcError('5/0')).toBe("Can't divide by zero")
    expect(calcError('999999999999+1')).toBe('Too large')
    expect(calcError('2+3')).toBeNull()
  })
})

describe('pressKey', () => {
  it('collapses leading zeros', () => {
    expect(pressKey('0', '5')).toBe('5')
    expect(pressKey('0', '0')).toBe('0')
    expect(pressKey('5+0', '5')).toBe('5+5')
  })
  it('handles 000', () => {
    expect(pressKey('', '000')).toBe('')
    expect(pressKey('0', '000')).toBe('0')
    expect(pressKey('5', '000')).toBe('5000')
  })
  it('handles decimal point', () => {
    expect(pressKey('', '.')).toBe('0.')
    expect(pressKey('5', '.')).toBe('5.')
    expect(pressKey('1.2', '.')).toBe('1.2')
    expect(pressKey('5.', '.')).toBe('5.')
  })
  it('handles operators', () => {
    expect(pressKey('', '+')).toBe('')
    expect(pressKey('', '-')).toBe('')
    expect(pressKey('5+', '*')).toBe('5*')
    expect(pressKey('5.', '+')).toBe('5+')
    expect(pressKey('5/', '+')).toBe('5+')
  })
  it('refuses digits beyond limits', () => {
    expect(pressKey('123456789012', '3')).toBe('123456789012')
    expect(pressKey('1.23', '4')).toBe('1.23')
    expect(pressKey('123456789012.', '5')).toBe('123456789012.5')
  })
  it('never exceeds MAX_EXPR_LEN', () => {
    let expr = ''
    const keys: CalcKey[] = ['9', '9', '9', '+', '1', '2', '3', '*', '.', '5', '000', '8', '/', '7', '-']
    for (let i = 0; i < 200; i++) {
      for (const k of keys) {
        expr = pressKey(expr, k)
        expect(expr.length).toBeLessThanOrEqual(MAX_EXPR_LEN)
      }
    }
  })
  it('handles equals, clear and back', () => {
    expect(pressKey('2+3*4', 'equals')).toBe('14')
    expect(pressKey('5/0', 'equals')).toBe('5/0')
    expect(pressKey('5-8', 'equals')).toBe('-3')
    expect(pressKey('12+3', 'clear')).toBe('')
    expect(pressKey('12+3', 'back')).toBe('12+')
  })
})

describe('prettyExpr', () => {
  it('formats Indonesian numbers and operators', () => {
    expect(prettyExpr('12500.5*3')).toBe('12.500,5×3')
    expect(prettyExpr('25000+18000/2-100')).toBe('25.000+18.000÷2−100')
    expect(prettyExpr('0.50*2')).toBe('0,50×2')
    expect(prettyExpr('')).toBe('')
  })
})
