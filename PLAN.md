# Share Splitter — Plan

## 1. Problem

A group of `x` members shares expenses. Any member can pay for something and
the cost needs to be divided using one of three methods:

| Split type | How it works |
|---|---|
| **Equal** | Total ÷ number of members, same share for everyone |
| **Exact** | Payer specifies the exact amount each member owes (must sum to total) |
| **Percentage** | Payer specifies a % per member (must sum to 100%) |

At any point, the app must answer: **how much does each person currently owe
the group (or get owed by it)?**

## 2. Core idea — balance vector

Instead of tracking every pairwise IOU (an O(n²) matrix), we keep a single
flat array:

```
balance[i] > 0   -> member i owes this amount to the group
balance[i] < 0   -> the group owes member i this amount (they overpaid)
balance[i] == 0  -> settled
```

**Update rule**, run for every new expense:

```
shares = splitStrategy(total, inputs, n)   // one of Equal / Exact / Percent
for i in 0..n:
    balance[i] += shares[i]     // everyone accrues their share of the cost
balance[paidBy] -= total        // the payer already covered the whole bill
```

This is O(n) per expense and O(1) per balance lookup — no matrix, no
per-pair bookkeeping, and it scales to any group size `x`.

**Settling up:** when the user wants concrete "who pays whom" transactions
instead of just net balances, we derive them on demand with a greedy
largest-creditor / largest-debtor match over the balance vector. This gives
the minimum number of transactions needed to zero everyone out, without
needing any transaction history.

This logic was first prototyped in C++ (see `cpp-reference/`) and then
ported 1:1 to JavaScript for the backend — same algorithm, same
strategy-pattern structure, different host language.

## 3. Architecture

```
┌─────────────┐        HTTP/JSON        ┌──────────────────┐
│  Frontend    │ ──────────────────────▶ │  Backend (Express)│
│  (static     │ ◀────────────────────── │  Group.js logic   │
│  HTML/CSS/JS)│                         │  (in-memory state) │
└─────────────┘                         └──────────────────┘
```

- **Backend owns all the logic.** The frontend never computes a balance
  itself — it only sends raw expense input and renders whatever the API
  returns. This keeps the split math in one place and testable independent
  of any UI.
- **Frontend is plain HTML/CSS/JS** (no build step) so it can be opened
  straight from the Express static file server. It can be swapped for
  React/Vue later without touching the backend contract.
- **State** is a single in-memory `Group` instance on the server for
  simplicity. Swapping in a database (e.g. one row per group, one table for
  expense history) is a drop-in replacement for `currentGroup` in
  `server.js` — the `Group` class itself doesn't care where it's persisted.

## 4. API contract

| Method | Route | Body / Query | Purpose |
|---|---|---|---|
| POST | `/api/group` | `{ names: string[] }` | Create/reset a group |
| GET | `/api/state` | — | Get current members, balances, history (used on page load) |
| POST | `/api/expense` | `{ paidBy, total, type, inputs, note }` | Add an expense |
| GET | `/api/balances` | `?id=` (optional) | Get balance for one or all members |
| GET | `/api/settle` | — | Get minimal "who pays whom" transaction list |

`type` is one of `"EQUAL"`, `"EXACT"`, `"PERCENT"`.
`inputs` semantics:
- `EQUAL` → ignored
- `EXACT` → array of exact amounts, one per member, in member-id order (must include the payer's own share, and must sum to `total`)
- `PERCENT` → array of percentages, one per member, in member-id order (must sum to 100)

## 5. File layout

```
share-splitter/
├── PLAN.md                    <- this file
├── README.md                  <- how to run
├── cpp-reference/
│   └── share_splitter_vector.cpp   <- original algorithm idea, standalone C++
├── backend/
│   ├── package.json
│   ├── server.js               <- Express routes
│   └── src/
│       └── Group.js            <- split strategies + balance-vector logic
└── frontend/
    ├── index.html
    ├── style.css
    └── app.js                  <- calls the API, renders the UI
```

## 6. Possible next steps

- Persist groups in a database instead of a single in-memory instance, and
  support multiple concurrent groups (e.g. by group ID in the URL).
- Add authentication so balances are tied to real user accounts instead of
  free-text names.
- Support editing/deleting a past expense (currently balances are append-only).
- Multi-currency support.
- Push notifications / reminders for outstanding balances.
