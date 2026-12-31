# CORA

A private money tracker in Rupiah, built for iPhone Safari.

**Stack:** React + TypeScript (Vite) · Supabase (Postgres, login, API) · Vercel (hosting)

There is no separate backend server. The "backend" is the SQL in `supabase/migrations`:
tables, security rules and the functions that add up balances and charts.

---

## Part 1: Run it on your Mac

You need Docker Desktop (running) and Node.js 22.22 or newer. Check with `node -v`;
if it's older or missing, run `brew install node`.

In the VS Code terminal (**Terminal → New Terminal**), inside this folder:

```bash
npm install          # once
npm run db:start     # starts Supabase in Docker. The first time downloads a lot; be patient
npm run dev          # starts the app
```

Open **http://localhost:5173** and sign in with the sample account:

- Email: `demo@cora.local`
- Password: `cora-local-demo`

Check the privacy rules on your own machine, in a second terminal:

```bash
npm run db:test      # must end with: ALL SECURITY CHECKS PASSED
```

| Handy | |
|---|---|
| See the local tables | http://localhost:54323 |
| Reset to fresh sample data | `npm run db:reset` |
| Stop Supabase | `npm run db:stop` |

### Try it on your iPhone (same Wi-Fi)

`npm run dev` prints a **Network** address like `http://192.168.1.20:5173`. Open it in Safari on the iPhone.
If macOS asks to allow incoming connections, choose **Allow**.
The passcode lock doesn't work over this address, because it needs https. It will on the real site.

---

## Part 2: Create your real database (Supabase)

1. Go to **supabase.com/dashboard → New project**.
   - Region: **Southeast Asia (Singapore)**, the closest to Jakarta
   - Database password: generate a strong one and keep it in your password manager
2. In the VS Code terminal:

   ```bash
   npx supabase login
   npx supabase link                 # pick your CORA project
   npx supabase db push --remote     # creates the tables and security rules
   ```

   Keep `--remote`. Without it, the command only touches your local copy.
   The sample data is not sent.
3. **Close the door.** Dashboard → **Authentication → Sign In / Providers** → turn **off** "Allow new users to sign up" → Save.
4. **Create yourself.** Dashboard → **Authentication → Users → Add user → Create new user**.
   Use your email, a long unique password, and tick **Auto Confirm User**.
5. Dashboard → **Settings → API Keys**: copy the **publishable** key (`sb_publishable_…`).
   Your project address is `https://<project-ref>.supabase.co`; the **Connect** button at the top shows it.

> Never put the **secret** key (`sb_secret_…`) in this app. The build refuses it.

---

## Part 3: Put it online (GitHub + Vercel)

1. On github.com, create a new **Private** repository named `cora-app`, with no README.
2. In the VS Code terminal:

   ```bash
   git init
   git add .
   git commit -m "CORA first version"
   git branch -M main
   git remote add origin https://github.com/<your-username>/cora-app.git
   git push -u origin main
   ```
3. On vercel.com: **Add New → Project** → import `cora-app`. The preset **Vite** is detected.
4. Open **Environment Variables** and add both:

   | Name | Value |
   |---|---|
   | `VITE_SUPABASE_URL` | `https://<project-ref>.supabase.co` |
   | `VITE_SUPABASE_KEY` | `sb_publishable_…` |
5. **Deploy.** You get an address like `https://cora-app-xyz.vercel.app`.

From now on, every `git push` updates the site.

---

## Part 4: Set it up on your iPhone

1. Open your Vercel address in **Safari**.
2. **Share → Add to Home Screen**. On newer iOS, Share may be behind the **···** button. Keep **Open as Web App** on.
3. Open CORA from the Home Screen and sign in. It keeps its own login, separate from Safari.
4. **More → Login & security → Turn on** two-step login → **Open in Passwords app** → enter the code.
5. **More → Passcode**: choose six digits.
6. **Wallets → +**: add BCA, SeaBank and so on, each with today's balance as the starting balance.

---

## Looking after it

- **Backups.** The free tier has none. Once a week, with Docker running: `npm run backup`.
  The file lands in `backups/`, unencrypted, and is ignored by git.
- **Pausing.** Supabase pauses free projects after about 7 days of low activity. Your data is kept;
  press **Resume** in the dashboard.
- **Changing the database later.** `npx supabase migration new <name>`, write the SQL, then
  `npm run db:reset`, `npm run db:test`, and finally `npx supabase db push --remote`.
  For a new table, copy the RLS policies **and** the grants from the first migration.

### Locked out?

Supabase dashboard → **SQL Editor**:

```sql
-- Forgot the password
update auth.users
set encrypted_password = extensions.crypt('your-new-long-password', extensions.gen_salt('bf'))
where email = 'you@example.com';

-- Lost the two-step code
delete from auth.mfa_factors
where user_id = (select id from auth.users where email = 'you@example.com');
```

This is also why your Supabase account itself needs two-step login: whoever gets in there can read everything.

---

## How it works

| Rule | Why |
|---|---|
| Money is whole Rupiah (`bigint`) | No rounding errors |
| A transfer is one row with a from and a to wallet | It can't half-save, and never counts as income or spending |
| Balances are calculated, never stored | They can't drift from the transactions |
| Every table has row level security, plus a rule that needs the two-step code once it's on | The database refuses strangers even if the app has a bug |
| The page may only talk to your Supabase project (CSP) | A malicious script couldn't send data elsewhere |
| Only the login, the passcode check and small preferences stay on the phone | No transactions are stored on the device |

```
supabase/migrations   tables, security rules, SQL functions
supabase/seed.sql     sample data, local only
supabase/tests        the privacy tests
src/lib               data access, dates, money, Excel, passcode
src/components        icons, pop-ups, charts, keypad
src/pages             one file per screen
```

`npm test` runs the quick checks for dates, amounts and the Excel report.

### If something goes wrong

| You see | Do this |
|---|---|
| `Cannot connect to the Docker daemon` | Open Docker Desktop, wait until it's running, try again |
| `port is already allocated` | Another Supabase project is running: `npx supabase stop --all` |
| Local login fails | `npm run db:reset`; then compare the publishable key from `npx supabase status` with `.env.development` |
| Vercel build: `VITE_SUPABASE_URL must be set` | Add the variables from Part 3, then **Redeploy** |
| "Can't open CORA" on the real site | Run `npx supabase db push --remote` again and check both variables |
