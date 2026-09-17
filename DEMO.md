# DEMO.md — Live Demo Guide (Anomaly Detection)

Everything is self-contained in `server/demo-database.db`. Seeding, checking, and
cleaning never touch the real dev database (`server/database.db`) — they use a
separate file that you're free to delete after the demo.

## 1. Prepare

```bash
cd server
node scripts/seed-demo-anomalies.mjs   # builds demo-database.db (~13.6k sales, 90 days)
node scripts/check-demo-anomalies.mjs  # boots the real app + confirms all 3 anomalies fire
```

Start the app against the demo DB (two terminals):

```powershell
# Terminal 1 — backend (port 5000)
cd server
$env:DB_PATH = "$((Get-Location).Path)\demo-database.db"   # PowerShell
npm start

# Terminal 2 — frontend (port 5173, proxies /api to :5000)
cd client
npm run dev
```

Then open http://localhost:5173 and sign in below.

## 2. Login

| Field    | Value                    |
|----------|--------------------------|
| Email    | `demo_admin@demo.local`  |
| Password | `demo#2026`              |

This is a **cross-store admin** (`store_id = NULL`), so the anomaly detector
scores all 15 cashiers across all 5 stores in one population. That population
size is what makes the math work (see §4).

## 3. The demo flow

1. **Land on Dashboard** — shows today's revenue, low-stock, expiring stock.
2. **Open Anomalies tab.** The UI defaults to **30 days / 3.0σ** — no clicks
   needed. All three planted anomalies are already flagged:
   *Demo window: 2026-08-16 → 2026-09-14.*

   | Severity | Type | Cashier | What the card says (30-day) |
   |----------|------|---------|-----------------------------|
   | HIGH | refund-rate | `demo_sneha` | Refunds 24.84% of each sales ₹ vs population mean 3.04% (296 sales). z=+3.72σ |
   | HIGH | reconciliation-shortfall | `demo_suresh` | 30/30 shifts short, avg variance −₹195.67. Population shortfall rate 32.7%. z=+3.45σ |
   | MEDIUM | manual-adjustment | `demo_kavita` | Net −723 units adjusted downward across 27 manual entries vs population mean −61. z=−3.46σ |

3. **Click "90 Days"** — same three offenders, larger sample, slightly different
   z-scores (sneha +3.72σ, suresh +3.62σ, kavita −3.74σ). This is the "bigger
   window, stronger confidence" beat.

4. **Adjust z-threshold** to 2.0σ (High Sensitivity) → more names appear. This
   is a nice credibility moment: the numbers are so clean the system behaves
   predictably when you change sensitivity.

> **Note on the "7 Days" preset:** at 7 days only the refund anomaly shows
> (`demo_sneha` still fires at +3.7σ because refunds happen daily). Recon
> shortfalls and manual stock adjustments need a longer window to accumulate
> enough signal to cross 3σ. Stick to 30/90 days during the demo — that's what
> a real business would review anyway.

## 4. What NOT to show (and why)

- **Do not switch to a single-store view** (store dropdown / X-Store-Id) at any
  of the UI's z-thresholds. Each store has only 3 cashiers, and the maximum
  achievable z-score for one offender among 3 is `√(3−1) = 1.41`. The UI's
  lowest threshold is 2.0σ, so nothing can ever fire store-scoped. This is a
  **property of the detection math**, not a data problem — with 15 cashiers
  cross-store the ceiling is `√14 = 3.74`, which is where the demo lives.

- **Do not say "the system predicts fraud."** It flags statistical outliers
  that are worth a human look. Phrase it as: *"It surfaces where the numbers
  don't add up — a person in a time-poor shop can't eyeball 15 cashiers across
  5 stores, but this ranks who's worth watching, and reconciliations back it up."*

## 5. Condensing the story (90-second pitch)

> "Cashiers process refunds themselves. One refund on its own is nothing — but
> one cashier refunding ~25% of every sales rupee while her peers sit at ~3%
> is 3.7 standard deviations off. Same story for shift reconciliations and for
> stock that keeps getting written down. This screen runs every night, and when
> something crosses the line it shows up here in one glance — no spreadsheets,
> no auditors, no waiting for the end of the month."

## 6. The data behind the demo

- 5 small-format stores (Andheri, Bandra, Juhu, Powai, Vile Parle Mini Marts),
  3 cashiers each, 1 cross-store admin. Offenders: sneha works in Bandra,
  suresh in Powai, kavita in Juhu.
- 90 days (2026-06-17 → 2026-09-14), 13,621 receipts (~28k line items),
  448 refunds, 1,350 reconciliations, 322 manual stock adjustments.
- Three offenders, each divergent in exactly ONE dimension; other 14 cashiers
  are "normal-ish" so the population baseline is honest.
- RNG is seeded — re-running the seed rebuilds the identical demo file.
- **Ethics note for the pitch:** the demo shows the tool catching planted
  patterns. In production it would catch *something*; it is a screening tool,
  not a verdict. The two HIGH findings are → "investigate," not "fire."

## 7. Clean up

```bash
cd server
node scripts/unseed-demo-anomalies.mjs   # deletes demo-database.db* files
```

Your real `server/database.db` and its data are untouched by everything above.