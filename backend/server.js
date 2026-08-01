/**
 * server.js
 * ---------------------------------------------------------
 * Minimal Express API wrapping Group.js.
 * State is kept in-memory (single active group) for simplicity.
 * Swap the in-memory `currentGroup` for a DB-backed store to
 * support multiple concurrent groups / persistence.
 * ---------------------------------------------------------
 */

const express = require("express");
const cors = require("cors");
const path = require("path");
const { Group, SplitType } = require("./src/Group");

const app = express();
const PORT = process.env.PORT || 4000;

app.use(cors());
app.use(express.json());

// Serve the frontend as static files
app.use(express.static(path.join(__dirname, "..", "frontend")));

let currentGroup = null; // Group instance

// ---------------------------------------------------------
// POST /api/group
// body: { names: string[] }
// Creates a new group and resets all balances.
// ---------------------------------------------------------
app.post("/api/group", (req, res) => {
  try {
    const { names } = req.body;
    currentGroup = new Group(names);
    res.json({ ok: true, members: currentGroup.getAllBalances() });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

// ---------------------------------------------------------
// GET /api/state
// Returns current members + balances (used on page load / refresh)
// ---------------------------------------------------------
app.get("/api/state", (req, res) => {
  if (!currentGroup) {
    return res.json({ ok: true, exists: false });
  }
  res.json({
    ok: true,
    exists: true,
    members: currentGroup.getAllBalances(),
    history: currentGroup.getHistory(),
  });
});

// ---------------------------------------------------------
// POST /api/expense
// body: { paidBy: number, total: number, type: "EQUAL"|"EXACT"|"PERCENT",
//         inputs?: number[], note?: string }
// ---------------------------------------------------------
app.post("/api/expense", (req, res) => {
  try {
    if (!currentGroup) throw new Error("No group created yet.");
    const { paidBy, total, type, inputs, note } = req.body;

    if (!Object.values(SplitType).includes(type)) {
      throw new Error(`Invalid split type: ${type}`);
    }

    currentGroup.addExpense(
      Number(paidBy),
      Number(total),
      type,
      (inputs || []).map(Number),
      note || ""
    );

    res.json({ ok: true, members: currentGroup.getAllBalances() });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

// ---------------------------------------------------------
// GET /api/balances
// Returns balance for every member (or a single member via ?id=)
// ---------------------------------------------------------
app.get("/api/balances", (req, res) => {
  try {
    if (!currentGroup) throw new Error("No group created yet.");
    const { id } = req.query;

    if (id !== undefined) {
      const balance = currentGroup.getBalance(Number(id));
      return res.json({ ok: true, id: Number(id), balance });
    }

    res.json({ ok: true, members: currentGroup.getAllBalances() });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

// ---------------------------------------------------------
// GET /api/settle
// Returns the minimal set of "who pays whom" transactions
// ---------------------------------------------------------
app.get("/api/settle", (req, res) => {
  try {
    if (!currentGroup) throw new Error("No group created yet.");
    res.json({ ok: true, transactions: currentGroup.settleUp() });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

app.listen(PORT, () => {
  console.log(`Share Splitter backend running on http://localhost:${PORT}`);
});
