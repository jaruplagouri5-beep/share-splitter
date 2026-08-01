# Share Splitter

A full-stack expense/share splitter for a group of any size. Supports
**Equal**, **Exact**, and **Percentage** splits, and answers "who owes how
much" (and "who should pay whom") at any point.

See `PLAN.md` for the architecture and the core balance-vector algorithm.
See `cpp-reference/` for the original C++ prototype the logic was ported from.

## Requirements

- Node.js 16+ and npm

## Setup & run

```bash
cd backend
npm install
npm start
```

This starts the server on **http://localhost:4000** and also serves the
frontend from that same URL (no separate frontend server needed).

Open **http://localhost:4000** in a browser:

1. **Create a group** — enter member names, comma separated (e.g. `A, B, C`).
2. **Add an expense** — pick who paid, the total amount, and a split type:
   - *Equal* — just enter the total, it's divided evenly.
   - *Exact* — enter the exact amount each member owes (including the
     payer's own share); it must add up to the total.
   - *Percentage* — enter each member's percentage share (including the
     payer's own); it must add up to 100.
3. **View balances** — see who owes the group and who's owed, updated live.
4. **Settle up** — click "Show settle-up plan" to get the minimal list of
   payments needed to zero out everyone's balance.

## Project structure

```
share-splitter/
├── PLAN.md
├── README.md
├── cpp-reference/share_splitter_vector.cpp
├── backend/   (Express API + split logic)
└── frontend/  (static HTML/CSS/JS UI)
```

## API

See the "API contract" section in `PLAN.md` for full route documentation.
