/**
 * Group.js
 * ---------------------------------------------------------
 * Core share-splitting logic. Mirrors the C++ balance-vector
 * design: a single flat array `balance[]` (size = number of
 * members) is the entire source of truth.
 *
 *   balance[i] > 0  -> member i owes this amount to the group
 *   balance[i] < 0  -> the group owes member i this amount
 *                       (they overpaid at some point)
 *
 * Every expense update touches each member once (O(n)).
 * Every balance query is O(1).
 * ---------------------------------------------------------
 */

const SplitType = Object.freeze({
  EQUAL: "EQUAL",
  EXACT: "EXACT",
  PERCENT: "PERCENT",
});

/**
 * Given a split type, total amount, and raw inputs, return the
 * share owed by EVERY member, in member-index order.
 *
 * inputs semantics:
 *   EQUAL   -> ignored
 *   EXACT   -> array of exact amounts per member (must include payer's own share)
 *   PERCENT -> array of percentages per member (must include payer's own %)
 */
function computeShares(type, total, inputs, n) {
  switch (type) {
    case SplitType.EQUAL: {
      const each = total / n;
      return new Array(n).fill(each);
    }

    case SplitType.EXACT: {
      if (!Array.isArray(inputs) || inputs.length !== n) {
        throw new Error("Exact split needs an amount for every member.");
      }
      const sum = inputs.reduce((a, b) => a + b, 0);
      if (Math.abs(sum - total) > 1e-6) {
        throw new Error(
          `Exact amounts (${sum}) don't add up to the total (${total}).`
        );
      }
      return inputs.slice();
    }

    case SplitType.PERCENT: {
      if (!Array.isArray(inputs) || inputs.length !== n) {
        throw new Error("Percent split needs a percentage for every member.");
      }
      const sumPct = inputs.reduce((a, b) => a + b, 0);
      if (Math.abs(sumPct - 100) > 1e-6) {
        throw new Error(`Percentages (${sumPct}) don't add up to 100.`);
      }
      return inputs.map((p) => (total * p) / 100);
    }

    default:
      throw new Error(`Unknown split type: ${type}`);
  }
}

class Group {
  /**
   * @param {string[]} names - member display names, index = member id
   */
  constructor(names) {
    if (!Array.isArray(names) || names.length < 2) {
      throw new Error("A group needs at least 2 members.");
    }
    this.names = names.slice();
    this.n = names.length;
    this.balance = new Array(this.n).fill(0);
    this.history = []; // audit trail of every expense added
  }

  /**
   * Add an expense.
   * @param {number} paidBy - index of member who paid
   * @param {number} total - total bill amount
   * @param {string} type - SplitType.EQUAL | EXACT | PERCENT
   * @param {number[]} inputs - see computeShares() semantics
   * @param {string} [note] - optional label, e.g. "Dinner"
   */
  addExpense(paidBy, total, type, inputs = [], note = "") {
    if (paidBy < 0 || paidBy >= this.n) {
      throw new Error("Invalid payer index.");
    }
    if (typeof total !== "number" || total <= 0) {
      throw new Error("Total amount must be a positive number.");
    }

    const shares = computeShares(type, total, inputs, this.n);

    for (let i = 0; i < this.n; i++) {
      this.balance[i] += shares[i]; // everyone owes their share
    }
    this.balance[paidBy] -= total; // payer already covered the total

    this.history.push({
      paidBy,
      paidByName: this.names[paidBy],
      total,
      type,
      shares,
      note,
      timestamp: new Date().toISOString(),
    });
  }

  /** O(1) query: net amount member i owes the group */
  getBalance(i) {
    if (i < 0 || i >= this.n) throw new Error("Invalid member index.");
    return this.balance[i];
  }

  /** Full balance snapshot for all members */
  getAllBalances() {
    return this.names.map((name, i) => ({
      id: i,
      name,
      balance: round2(this.balance[i]),
      status:
        this.balance[i] > 1e-6
          ? "owes"
          : this.balance[i] < -1e-6
          ? "is_owed"
          : "settled",
    }));
  }

  /**
   * Turn the balance vector into concrete "who pays whom" transactions
   * using a greedy largest-creditor / largest-debtor match. Minimizes
   * the number of transactions needed to settle the whole group.
   */
  settleUp() {
    const debtors = []; // { amount > 0, idx } -> owe money
    const creditors = []; // { amount > 0, idx } -> owed money

    this.balance.forEach((b, i) => {
      if (b > 1e-6) debtors.push({ amount: b, idx: i });
      else if (b < -1e-6) creditors.push({ amount: -b, idx: i });
    });

    debtors.sort((a, b) => b.amount - a.amount);
    creditors.sort((a, b) => b.amount - a.amount);

    const transactions = [];
    let di = 0,
      ci = 0;
    while (di < debtors.length && ci < creditors.length) {
      const d = debtors[di];
      const c = creditors[ci];
      const settled = Math.min(d.amount, c.amount);

      transactions.push({
        from: this.names[d.idx],
        to: this.names[c.idx],
        amount: round2(settled),
      });

      d.amount -= settled;
      c.amount -= settled;

      if (d.amount <= 1e-6) di++;
      if (c.amount <= 1e-6) ci++;
    }

    return transactions;
  }

  getHistory() {
    return this.history;
  }
}

function round2(x) {
  return Math.round(x * 100) / 100;
}

module.exports = { Group, SplitType, computeShares };
