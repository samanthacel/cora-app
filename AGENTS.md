# CORA: instructions for OpenCode

Read this whole file before touching anything. Owner: Matthew (fullstack engineer, Jakarta, MacBook M3, VS Code, Docker).
Put this file in the project root as `AGENTS.md`, replacing the older one (it contains everything the old one did).

---

## 0. Guardrails (hard rules, override everything else)

1. **Never** run `git commit`, `git add`, `git stage`, `git push`, `git stash`, `git reset`, `git checkout -- <file>`, `git restore`, `git rebase`, `git merge` or anything else that writes to git. Leave every change as plain uncommitted edits in the working tree. Matthew reviews and commits himself.
   - Read-only git is fine: `git status`, `git diff`, `git log`.
2. **Never read, write, move, copy or delete anything outside this project's current directory** (the folder that contains `package.json`, `src/`, `supabase/`) without first asking Matthew and getting an explicit "yes". This includes `~`, `/tmp`, other repos, Downloads, and global config. If a command would touch outside paths (for example `npm install -g`, editing `~/.zshrc`, `cd ..`), stop and ask.
3. Never touch `.env`, `.env.*`, or any file with real keys. Never print keys. The app uses only the Supabase **publishable** key (`sb_publishable_…`). Never use, ask for, or write a `sb_secret_…` / service-role key anywhere.
4. Database work is **local only** (`npm run db:start`, Docker). Never run anything that targets the real/remote Supabase project (no `supabase db push --remote`, no `--linked`). Matthew pushes to the real project himself.
5. Do not add dependencies unless this file says so. Neither feature below needs a new package. If you think you need one, stop and ask.
6. Do not weaken security: keep RLS owner-only policies, the restrictive two-step-login (MFA) policy, `security invoker` on views and functions, explicit `grant … to authenticated` only, composite foreign keys. Never use `eval`, `new Function`, or `innerHTML` with user input (the CSP is `script-src 'self'`).
7. Do only what is written here. No unrelated refactors, renames, formatting sweeps, or extra features. When something is ambiguous, pick the smallest reasonable reading, say which one you picked in your final report, and carry on. Ask only if a guardrail is involved or the choice cannot be undone.

---

## 1. Project orientation

CORA is a personal money tracker. Rupiah (IDR) only, **whole integers, never floats**, stored as `bigint`.

- Stack: React 19 + TypeScript, Vite, react-router, @tanstack/react-query, @supabase/supabase-js, vitest. No custom backend. Supabase Postgres with RLS is the backend.
- Commands:
  - `npm run db:start`: start local Supabase (Docker)
  - `npm run dev`: app on http://localhost:5173
  - `npm test`: vitest
  - `npx tsc --noEmit`: type check
  - `npm run build`: production build. If it complains about env, run it as `VITE_SUPABASE_URL=http://127.0.0.1:54321 VITE_SUPABASE_KEY=placeholder CORA_ALLOW_LOCAL_BUILD=1 npm run build`
  - `npm run db:test`: runs `supabase/tests/security.sql`. Must end with ALL SECURITY CHECKS PASSED.
- Key files:
  - `supabase/migrations/20261231000000_init.sql`: schema. **Do not edit it.** Every schema change is a new migration file.
  - `supabase/tests/security.sql`: one single `do $$ … $$` statement. Keep it a single statement.
  - `supabase/seed.sql`: local demo data only.
  - `src/lib/api.ts` (react-query hooks), `src/lib/types.ts`, `src/lib/money.tsx` (`dots`, `rp`, `signed`, `bare`, `useMoney().hidden`)
  - `src/components/ui.tsx` (`Sheet`, `Keypad`, `press`, `Segmented`, …), `src/components/TxSheet.tsx`
  - `src/pages/Wallets.tsx`, `WalletForm.tsx`, `WalletDetail.tsx`, `Charts.tsx`, `Budgets.tsx`, `Export.tsx`
  - `src/styles.css`
- Design tokens: deep `#29104A`, plum `#522C5D`, mauve `#845162`, rose `#E3B8B1`, blush `#FFE3DB`, background `#FFF4F0`, ink `#150016`. Fonts: Fredoka (titles), Nunito (body). Tap targets at least 44px. Follow the look of existing components. Do not invent a new style.
- Reference prototype for Feature B (private link, Matthew can open it): https://claude.ai/artifact/7cb9bv9XmGgf85JRggXPZT (4 phone screens: Wallets, Edit wallet, Charts > Assets, Wallet detail).

## 2. Order of work

1. **Part A: calculator keypad** (front end only, no database change)
2. **Part B: "Count in Total assets" per wallet** (migration + security tests + UI)
3. **Part C: earlier export tasks**: check, and only do what is missing

After each part run: `npx tsc --noEmit`, `npm test`, `npm run build` (placeholder env). After Part B also `npm run db:test`. Fix failures before moving on. Finish with the report in section 6.

---

## 3. Part A: calculator keypad for every money amount

### What Matthew wants
Whenever he types a money nominal, the keypad should work as a calculator like his reference screenshot (a Money+-style pad): digit keys, `.`/decimal, operators `+ − × ÷`, a red clear key `⊗`, backspace, and a confirm/equals key. He can type `25000+18000×2` and see the result live.

### Where it applies
Find all money entry points: `grep -rn "<Keypad\|inputMode=\"numeric\"\|press(" src`. Known ones:
1. `src/components/TxSheet.tsx`: transaction amount (expense / income / transfer)
2. `src/pages/Budgets.tsx`: `BudgetSheet` amount
3. `src/pages/WalletForm.tsx`: Starting balance (currently a plain text input plus a `+/−` sign button)
Any other money input you find gets the same treatment. List it in your report.

### Do NOT add
The reference screenshot also has a note field, TODAY button, emoji button, category button, wallet label and a green "+". CORA already has these as the description input, date pill and category tiles in `TxSheet`. Do not add or move them. Only the keypad and the amount display change.

### Design

**New file `src/lib/calc.ts`** (pure functions, no React, fully unit-tested). The expression is an ASCII string: digits, `.`, and `+ - * /`.

```ts
export const MAX_INT_DIGITS = 12          // per number
export const MAX_DECIMALS = 2
export const MAX_EXPR_LEN = 40
export const LIMIT = 999_999_999_999      // result must be within ±LIMIT
export type CalcKey = '0'|'1'|'2'|'3'|'4'|'5'|'6'|'7'|'8'|'9'|'000'|'.'|'+'|'-'|'*'|'/'|'back'|'clear'|'equals'

export function pressKey(expr: string, key: CalcKey): string
export function evaluate(expr: string): number | null   // whole rupiah, or null if invalid
export function prettyExpr(expr: string): string        // for display, see below
```

`pressKey` rules (return `expr` unchanged when a key is refused):
- **digit**: append. Collapse leading zeros in the current number (`0` then `5` gives `5`; `00` is just `0`). Refuse if the current number already has 12 integer digits or 2 decimals, or the expression would exceed 40 characters.
- **`000`**: only when the current number exists and is not `0`; otherwise ignored. Same length limits.
- **`.`**: if the current number is empty, append `0.`. If it already contains `.`, ignore.
- **operator** (`+ - * /`): ignored when the expression is empty (no unary minus; negative balances are handled in A3 under WalletForm). If the last character is already an operator, replace it. If the last character is `.`, drop the dot first (`5.` then `+` gives `5+`).
- **back**: remove the last character.
- **clear**: return `''`.
- **equals**: `const v = evaluate(expr)`; if `v !== null` return `String(v)` (a plain integer string, can be `'-3'`), else return `expr` unchanged.

`evaluate` rules:
- Tokenise numbers and operators by hand. **No `eval`, no `Function`, no regex-driven `new Function`.**
- Precedence: `* /` before `+ -`, left to right. (Simple two-pass or recursive-descent, both fine.)
- A trailing operator or trailing `.` is ignored for the live preview (`5+` evaluates as `5`).
- Empty string gives `0`.
- Compute with plain numbers, then round **once at the end** to a whole rupiah: half away from zero (`Math.sign(x) * Math.round(Math.abs(x))`). Intermediate values are not rounded.
- Return `null` when the result is not finite (divide by zero), or `Math.abs(result) > LIMIT`.

`prettyExpr(expr)` is for display only. It uses Indonesian formatting: integer parts with `.` thousand separators (reuse `dots` from `src/lib/money.tsx`), decimal comma `,`, and the operators shown as `+`, `−`, `×`, `÷`. Example: `12500.5*3` becomes `12.500,5×3`. Spaces around operators are optional (use thin spacing with CSS, not literal spaces, so screen readers do not read odd text).

**Decimal key label:** it shows `,` (Indonesian convention, because `.` is the thousand separator in this app). It sends `'.'` to `pressKey`.

### A1. Keypad component (`src/components/ui.tsx`)

Replace `press` and the old `Keypad`. New signature:

```tsx
export function Keypad({ expr, onExpr }: { expr: string; onExpr: (next: string) => void })
```
The keypad is fully controlled by `expr` + `onExpr`; it has no other props.

Layout: 4 columns, 5 rows, gap as the current `.keypad`, each key 44px high or more.

```
 ⊗  ÷  ×  ⌫
 7  8  9  −
 4  5  6  +
 1  2  3  ✓   (✓ spans rows 4 and 5)
 000 0 ,
```
- `⊗` is clear (blush-red background, like the red ⊗ in the reference but in the CORA blush/mauve palette, `aria-label="Clear"`).
- `⌫` is backspace (existing `backspace` icon, `aria-label="Delete"`).
- `✓` is equals (deep purple background `#29104A`, white icon, `aria-label="Calculate"`). It is **only** "evaluate". It does not save or close anything. Saving stays on the existing Save/Done button.
- Operator keys use the mauve-on-blush style and `aria-label`s "Divide", "Multiply", "Minus", "Plus". When an operator is pending in `expr`, give the matching key `aria-pressed="true"` and a darker style.
- Use the existing icon set for ⊗/⌫/✓ if present; if `check` or `close` icons are missing from `Icon`, add small SVGs in the same style as the others (stroke, 24px viewBox). Do not add a library.

Keyboard on desktop (window `keydown`, same guard as today: ignore when the target is an `input`, `select`, `textarea`, `button`, or when `metaKey`/`ctrlKey`/`altKey` is pressed):
- `0-9` digits, `+ - * /` (also `x`/`X` as `*`), `.` and `,` as decimal
- `Enter` or `=` as equals (call `preventDefault`)
- `Backspace` as back, `Delete` or `c`/`C` as clear
- Call `preventDefault()` for `/` so Firefox quick-find does not open. Do NOT intercept `Escape` (the sheet closes on it natively) or `Tab`.
- Use a ref for the latest `expr`/`onExpr` like the current code does, so the listener is registered once.

### A2. Amount display
In `.amount-card` (TxSheet and BudgetSheet):
- Big line (existing `<output>`): the **evaluated** value, e.g. `− Rp 86.000` (keep the existing sign prefix by type). If `evaluate` returns `null`, show `Rp —`.
- Small line above it, only when `expr` contains an operator: `prettyExpr(expr)` in rose `#E3B8B1`, 14px, right-aligned, single line, `overflow-x: auto` with no wrapping, and `dir` kept ltr. Give the `<output>` `aria-live="polite"` so the result is announced.
- If the result is invalid (`null`) or (for transactions) `<= 0`, show a one-line hint in the small line instead: "Can't divide by zero", "Too large", or "Result must be above 0", and keep Save disabled.
- Keep the existing 28px shrink rule for short phones.
- Hide-amounts (`useMoney().hidden`) does not apply to what is being typed. Do not change that behaviour.

### A3. Wiring

**TxSheet**: state field `amount: string` stays a string but now holds the **expression**. Editing an existing transaction starts it as `String(tx.amount)`.
- `const value = evaluate(d.amount)`; `ready` requires `value !== null && value > 0`.
- The save payload `amount` must be `value` (an integer). Before saving re-evaluate from the expression; never trust a stale value.
- The "keep state when leaving to add a category" logic stays (the expression is preserved).
- `<Keypad expr={d.amount} onExpr={(x) => set({ amount: x })} />`.
- DB rule to respect: transaction `amount` is a positive bigint.

**BudgetSheet (`Budgets.tsx`)**: same pattern. Keep its existing validation (it saves `Number(amount)` today; replace with the evaluated value, and keep whatever zero/"remove budget" behaviour exists now).

**WalletForm (Starting balance)**: today it is a free text input with a `+/−` sign button.
- Replace the text input with a tappable field (a `button` styled like the other form fields) that shows `Rp 1.234.567` (with the existing `−` prefix when negative) and opens a `Sheet` (reuse `Sheet` from `ui.tsx`) containing an `.amount-card` and the new `Keypad`, plus a "Done" primary button. `aria-label="Starting balance, Rp 1.234.567. Tap to change"`.
- Keep the `+/−` sign button. Put it inside that sheet next to the amount card. Final value = `sign × evaluate(expr)`.
- `evaluate` can return a negative number (for example `5-8`). Allow that here (`allowNegative`), and in that case the sign button applies on top of it. Result limits: between −999,999,999,999 and +999,999,999,999 (same as the DB check). Zero is allowed.
- The saved `starting_balance` must stay a whole-number bigint.
- Keep the rest of `WalletFields` (name, group chips, icon picker, archive/delete) as it is.

### A4. Styling (`src/styles.css`)
- Update `.keypad` to a 4-column grid: `grid-template-columns: repeat(4, 1fr)`, the `✓` key with `grid-row: span 2`, same radius and shadow as today.
- New modifier classes for the operator keys (`.op`), clear key (`.clear`) and equals key (`.eq`), using the tokens above. Keep `@media (max-height: 760px) and (max-width: 700px)` compact behaviour working (the keypad is now 5 rows, so check the TxSheet still fits on a 375×667 screen without scrolling the keypad off. Reduce key height to 40px there if needed, but never below 40px).
- Respect `prefers-reduced-motion`.

### A5. Unit tests (`src/lib/calc.test.ts`, vitest)
`evaluate`:
| expr | result |
|---|---|
| `''` | `0` |
| `2+3*4` | `14` |
| `10-2-3` | `5` |
| `100/3` | `33` |
| `1000/8` | `125` |
| `12.5*3` | `38` (37.5 rounds half up) |
| `0.5*1` | `1` |
| `5+` | `5` (trailing operator ignored) |
| `1.5+1.5` | `3` |
| `5-8` | `-3` |
| `5/0` | `null` |
| `999999999999+1` | `null` |

`pressKey`: `0` then `5` gives `5`; `000` on empty is ignored; `000` after `5` gives `5000`; `.` on empty gives `0.`; a second `.` in the same number is ignored; operator on empty is ignored; `5+` then `*` gives `5*`; `5.` then `+` gives `5+`; a 13th integer digit is refused; a 3rd decimal digit is refused; expression length never exceeds 40; `equals` on `2+3*4` gives `14`; `equals` on `5/0` leaves the expression unchanged; `clear` gives `''`; `back` removes one character.

Also add one small component test if the repo already tests components. If not, skip it (do not add a test library).

### A6. Done when
- In all three places, typing `25000+18000*2` shows `Rp 61.000` live, `✓` collapses the expression to `61000`, and Save stores `61000`.
- Desktop keyboard works as listed; typing in the description field does not trigger the keypad.
- No `eval`/`Function` anywhere (`grep -rn "eval(\|new Function" src` is empty).
- `tsc`, `npm test`, `npm run build` pass.

---

## 4. Part B: "Count in Total assets" per wallet

### Why
Some wallets are not really assets (credit card, pay later, future payments). They should stay visible with their own balance but not count toward Total assets or Net worth. The flag is **per wallet** (not per group), default **on**.

### B1. Database: new migration
Create `supabase/migrations/20270101000000_count_in_total.sql` (timestamp must sort after `20261231000000_init.sql`). Never edit the init file.

```sql
alter table public.wallets add column counted boolean not null default true;
```
The table-level `grant select, insert, update, delete … to authenticated` already covers the new column. Do not add broader grants. RLS policies are unchanged.

**Net-worth functions.** The current `cash_flow` and `balance_before` are account-wide, so they cannot exclude a wallet. Do not change them (Trend, Spend, Income charts and wallet detail still use them). Add two new functions that work from `public.wallet_entries` (it already has a signed `delta` per wallet, and a transfer shows up as two legs), so a transfer from a counted wallet into an uncounted one (paying a credit card) correctly lowers counted net worth:

```sql
-- opening counted net worth at the start of p_day
create function public.net_worth_before(p_day date) returns bigint
language sql stable security invoker set search_path = '' as $$
  select (
    coalesce((select sum(w.starting_balance) from public.wallets w where w.counted), 0)
  + coalesce((select sum(e.delta) from public.wallet_entries e
              join public.wallets w on w.id = e.wallet_id
              where w.counted and e.occurred_on < p_day), 0)
  )::bigint;
$$;

-- signed change of counted net worth per day or month, empty periods filled in
create function public.net_worth_flow(p_from date, p_to date, p_bucket text)
returns table (bucket date, delta bigint, entries int) ...
```
For `net_worth_flow`, open the init migration and **mirror how `cash_flow` builds its buckets** (same `p_bucket` validation for `'day'|'month'`, same `generate_series`, same left join, same ordering). Only the measure differs: `sum(e.delta)` over `wallet_entries` joined to wallets where `counted`, plus `count(...)::int` as `entries`. Use `coalesce(…, 0)`.

Then, in the same migration, add grants the same way the init migration does: `revoke all on function … from public, anon, service_role; grant execute on function … to authenticated;` for the two new functions (by exact signature).

`setup_account()` needs no change. `wallet_balances` (per-wallet balance) needs no change.

Optional, local demo only: in `supabase/seed.sql` add a `Credit` group with a `Credit card` wallet (starting balance −1,850,000, `counted = false`) and a `Pay later` wallet (−420,000, `counted = false`) so Matthew can see the feature locally.

### B2. Security tests (`supabase/tests/security.sql`)
Extend the existing single `do $$` block using its existing style (`raise exception 'FAILED: …'`). Add:
1. New wallet defaults to `counted = true`.
2. Alice sets one wallet `counted = false`; `net_worth_before('2027-01-01')` for Alice equals the counted wallets' starting balances plus counted deltas only (hand-calculated against the existing test data, adjust numbers to match).
3. Mallory cannot flip Alice's wallet: `update public.wallets set counted = false where id = a_wallet` run as Mallory affects 0 rows.
4. Mallory calling `net_worth_before` / `net_worth_flow` sees only Mallory's own data (for a fresh user: `0` and empty/zero rows).
5. `anon` cannot execute `net_worth_before` or `net_worth_flow` (expect `insufficient_privilege`).
6. A transfer counted → uncounted lowers `net_worth_before` of the next day by the transfer amount; a transfer counted → counted changes it by 0.
Run `npm run db:test` and make sure it prints ALL SECURITY CHECKS PASSED. If you changed the seed, also run `supabase db reset` **locally** (local Docker only) and check the app loads.

### B3. Types and data layer
- `src/lib/types.ts`: add `counted: boolean` to `Wallet`.
- `src/lib/api.ts`: add `counted` to the `useWallets` select list. Add hooks `useNetWorthBefore(month)` (rpc `net_worth_before`, `p_day: firstDay(month)`) and `useNetWorthFlow(from, to, bucket)` (rpc `net_worth_flow`), with query keys that are invalidated by whatever already invalidates transactions and wallets on change (look at how `useBalanceBefore` / `useCashFlow` are invalidated and do the same).
- Add a small pure helper (for example in `src/lib/wallets.ts`) and unit-test it:
  `totalCounted(wallets, balanceById)` = sum of `balance` over wallets where `counted`.
  `notCounted(wallets, balanceById)` = `{ count, total, names }` over wallets where `!counted && !archived`.
  Keep the existing behaviour for archived wallets (today's Total assets includes them; do not change that, only apply the `counted` filter).

### B4. UI (follow the prototype screens 1 to 4)

**Edit / New wallet (`WalletForm.tsx`, `WalletFields`)**
- Under Starting balance add a `switch-row` (reuse the existing `.switch-row` / `.switch` classes from `styles.css`; `grep -n "switch-row" src`): title **Count in Total assets**, helper text "Turn off for credit cards, pay later, or money that isn't really yours yet. The wallet stays visible and keeps its own balance." New wallets default to **on**.
- Under it a small "What this changes" card, live, two lines:
  - `Total assets  Rp A → Rp B` (A is today's Total assets, B is what it would be after saving, using the current toggle and the wallet's current balance; for a brand-new wallet use the starting balance typed so far)
  - `Net worth chart  Included` or `Left out`
  Show the card only when the toggle differs from the saved value, or when the toggle is off.
- Save payload gets `counted`. Use the existing save mutation in that file.
- Make the switch a real `<button role="switch" aria-checked>` or a labelled checkbox (whatever the existing switch does). Keyboard and screen-reader accessible.

**Wallets screen (`Wallets.tsx`)**
- Big **Total assets** = counted wallets only (`totalCounted`).
- Under the big number, when at least one wallet is not counted, add a line: `Not counted · N wallets − Rp X` (singular "wallet" when N is 1; `signed()` for the amount; amounts obey hide-amounts via `rp`/`signed`).
- Share bar and legend: use only counted wallets per group. Groups with no counted wallets get no bar segment and no legend dot.
- Group header subtotal: the sum of the group's **counted** wallets. If **every** wallet in the group is uncounted, show the group's full sum and a small pill **Not in total** next to the title (pill: blush background, mauve text, 11px, 999px radius).
- Wallet rows that are uncounted: icon tile gets a dashed 1.5px mauve border on blush background, and a sub-label "Left out of Total assets" under the name. The row still shows its own balance and still links to the wallet detail page.
- The Archived section is unchanged.
- Keep the monthly "+ / − this month" chip as is.

**Charts, Assets tab (`Charts.tsx`, `Assets` component)**
- Net worth line now = `useNetWorthBefore(from)` plus the cumulative sum of `useNetWorthFlow(...).delta`. Keep all existing behaviour: hiding future days/months, `entries > 0` logic from `useSeries`, labels, peak/low, describe text. The simplest route is to make `useSeries` accept a flow source, or to write a small `useNetSeries` beside it. Do not break Trend, Spend or Income, which keep using `cash_flow`.
- When at least one non-archived wallet is uncounted, show a note strip under the Net worth card: `N wallets left out: Credit card, Pay later · Manage`. Names are comma-separated, cut with ellipsis after about 2 names ("+1 more"). "Manage" links to `/wallets`. Dashed mauve outline, 13px text.

**Wallet detail (`WalletDetail.tsx`)**
- For an uncounted wallet, show a dashed strip under the balance: `Not counted in Total assets · Change`. "Change" navigates to that wallet's edit screen (use the existing edit route, see `EditWallet` in `WalletForm.tsx` and the router).
- Everything else on that page (its own balance, flow, month list) is unchanged.

**Unchanged on purpose:** Export (Excel/PDF), Budgets, Spend/Income/Trend charts, transaction entry. Uncounted wallets still appear in the wallet picker and all transaction lists.

### B5. Tests
- Vitest for `totalCounted` and `notCounted` (mixed, all counted, all uncounted, archived ignored in `notCounted`, negative balances).
- Security SQL as in B2.
- Manual check (write what you did in the report): create a wallet "Credit card", starting −1.850.000, turn the toggle off; Total assets drops by nothing extra (it never included it) and the hero shows the "Not counted" line; the Credit group shows "Not in total"; Charts > Assets shows the note strip and the line does not change when you add an expense on the credit card; a transfer from BCA to the credit card lowers Net worth by that amount.

### B6. Done when
`npx tsc --noEmit`, `npm test`, `npm run build`, and `npm run db:test` all pass, the migration applies cleanly on a fresh local database (`supabase db reset`, local only), and the behaviours above work in the browser on a 390px-wide window and on desktop.

---

## 5. Part C: earlier export tasks (check first, do only what is missing)

Check these; if all true, skip Part C entirely.
1. Excel: for a transfer row, the Description column is exactly what the user typed (no "Transfer to/from …" prefix; empty if they typed nothing).
2. Excel has a sixth column **Expenses + income** and the Total row has it as a formula (sum of the expense total cell and the income total cell, not the last data row).
3. Export screen has a **File format** picker (Excel / PDF) and can download `CORA_<span>.pdf`.
4. `npm test` covers the above.

If something is missing:
- `src/lib/report.ts`: in `buildReport` use the raw `e.description` for transfers. Add `grand = expense + income` to `total`. `toExcel` gets the 6th column with the totals-row formula pointing at the **total** row's expense and income cells.
- PDF: add `jspdf` and `jspdf-autotable` (this is the one allowed exception to "no new dependencies"), lazy-loaded with dynamic `import()` inside a `toPDF(report, title)` function. Landscape A4, same columns as Excel, deep `#29104A` header, blush row banding, footer "Expenses + income: Rp …". Use `dots()` for amounts.
- `src/pages/Export.tsx`: add a `Segmented` File format picker, build `CORA_<span>.pdf|xlsx`. `src/pages/More.tsx`: menu item label "Export", sub "By month or wallet · Excel or PDF".
- Update `src/lib/lib.test.ts`.

---

## 6. Final report (write it as your last message, plain text)
1. What you changed, file by file, in one line each.
2. Exact results of `npx tsc --noEmit`, `npm test`, `npm run build`, `npm run db:test`.
3. Decisions you made where this file was ambiguous.
4. Any other money inputs you found in Part A.
5. Anything you could not verify (for example anything needing the real Supabase project or his phone).
6. Reminder line: "Nothing was committed, staged or pushed. Migration `20270101000000_count_in_total.sql` is local only; run `supabase db push --remote` yourself when ready."
