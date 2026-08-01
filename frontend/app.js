const API = ""; // same-origin, backend serves this file too

let members = []; // [{id, name, balance, status}]

const el = (id) => document.getElementById(id);

// ---------------------------------------------------------
// Group setup
// ---------------------------------------------------------
el("create-group-btn").addEventListener("click", async () => {
  const raw = el("member-names").value.trim();
  const names = raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  el("setup-error").textContent = "";

  if (names.length < 2) {
    el("setup-error").textContent = "Enter at least 2 names, comma separated.";
    return;
  }

  try {
    const res = await fetch(`${API}/api/group`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ names }),
    });
    const data = await res.json();
    if (!data.ok) throw new Error(data.error);

    members = data.members;
    populatePaidBySelect();
    renderBalances();
    renderShareInputs(); // reset inputs container for EQUAL default
    el("expense-card").hidden = false;
    el("balances-card").hidden = false;
    el("history-card").hidden = false;
    el("history-list").innerHTML = "";
    el("settle-result").innerHTML = "";
  } catch (err) {
    el("setup-error").textContent = err.message;
  }
});

function populatePaidBySelect() {
  const select = el("paid-by");
  select.innerHTML = members
    .map((m) => `<option value="${m.id}">${m.name}</option>`)
    .join("");
}

// ---------------------------------------------------------
// Dynamic per-member inputs for EXACT / PERCENT split types
// ---------------------------------------------------------
el("split-type").addEventListener("change", renderShareInputs);

function renderShareInputs() {
  const type = el("split-type").value;
  const container = el("inputs-container");

  if (type === "EQUAL") {
    container.innerHTML = `<p class="hint">Amount will be split equally among all ${members.length} members.</p>`;
    return;
  }

  const label = type === "EXACT" ? "Amount" : "Percent (%)";
  container.innerHTML = members
    .map(
      (m) => `
      <div class="share-input-row">
        <span>${m.name}</span>
        <input type="number" step="0.01" min="0" class="share-input" data-id="${m.id}" placeholder="${label}" />
      </div>`
    )
    .join("");
}

// ---------------------------------------------------------
// Add expense
// ---------------------------------------------------------
el("add-expense-btn").addEventListener("click", async () => {
  el("expense-error").textContent = "";

  const paidBy = Number(el("paid-by").value);
  const total = Number(el("total-amount").value);
  const type = el("split-type").value;
  const note = el("expense-note").value.trim();

  if (!total || total <= 0) {
    el("expense-error").textContent = "Enter a valid total amount.";
    return;
  }

  let inputs = [];
  if (type !== "EQUAL") {
    const rows = [...document.querySelectorAll(".share-input")];
    inputs = rows
      .sort((a, b) => Number(a.dataset.id) - Number(b.dataset.id))
      .map((r) => Number(r.value || 0));
  }

  try {
    const res = await fetch(`${API}/api/expense`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ paidBy, total, type, inputs, note }),
    });
    const data = await res.json();
    if (!data.ok) throw new Error(data.error);

    members = data.members;
    renderBalances();
    await refreshHistory();

    // reset expense form
    el("total-amount").value = "";
    el("expense-note").value = "";
    renderShareInputs();
    el("settle-result").innerHTML = "";
  } catch (err) {
    el("expense-error").textContent = err.message;
  }
});

// ---------------------------------------------------------
// Render balances table
// ---------------------------------------------------------
function renderBalances() {
  const tbody = document.querySelector("#balances-table tbody");
  tbody.innerHTML = members
    .map((m) => {
      const statusLabel =
        m.status === "owes"
          ? "Owes"
          : m.status === "is_owed"
          ? "Is owed"
          : "Settled";
      const amount =
        m.status === "settled" ? "—" : Math.abs(m.balance).toFixed(2);
      return `
        <tr>
          <td>${m.name}</td>
          <td><span class="status-${m.status}">${statusLabel}</span></td>
          <td>${amount}</td>
        </tr>`;
    })
    .join("");
}

// ---------------------------------------------------------
// Settle up
// ---------------------------------------------------------
el("settle-btn").addEventListener("click", async () => {
  try {
    const res = await fetch(`${API}/api/settle`);
    const data = await res.json();
    if (!data.ok) throw new Error(data.error);

    const result = el("settle-result");
    if (data.transactions.length === 0) {
      result.innerHTML = `<p class="hint">Everyone is settled up.</p>`;
      return;
    }
    result.innerHTML = data.transactions
      .map(
        (t) =>
          `<div class="txn">${t.from} &rarr; ${t.to} : <strong>${t.amount.toFixed(
            2
          )}</strong></div>`
      )
      .join("");
  } catch (err) {
    el("settle-result").innerHTML = `<p class="error">${err.message}</p>`;
  }
});

// ---------------------------------------------------------
// History
// ---------------------------------------------------------
async function refreshHistory() {
  const res = await fetch(`${API}/api/state`);
  const data = await res.json();
  if (!data.ok || !data.exists) return;

  const list = el("history-list");
  list.innerHTML = data.history
    .slice()
    .reverse()
    .map(
      (h) =>
        `<li><strong>${h.paidByName}</strong> paid <strong>${h.total.toFixed(
          2
        )}</strong> (${h.type}${h.note ? " — " + h.note : ""})</li>`
    )
    .join("");
}

// ---------------------------------------------------------
// On load: restore existing group state if backend still has one
// ---------------------------------------------------------
(async function init() {
  try {
    const res = await fetch(`${API}/api/state`);
    const data = await res.json();
    if (data.ok && data.exists) {
      members = data.members;
      populatePaidBySelect();
      renderBalances();
      renderShareInputs();
      el("expense-card").hidden = false;
      el("balances-card").hidden = false;
      el("history-card").hidden = false;
      await refreshHistory();
    }
  } catch (_) {
    // backend not reachable yet; ignore
  }
})();
