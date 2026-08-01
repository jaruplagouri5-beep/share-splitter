#include <bits/stdc++.h>
using namespace std;

// ---------------------------------------------------------
// Split type enum
// ---------------------------------------------------------
enum class SplitType { EQUAL, EXACT, PERCENT };

// ---------------------------------------------------------
// Strategy interface: given total amount + raw inputs,
// produce the share owed by EVERY member (order = member id 0..n-1)
// ---------------------------------------------------------
class SplitStrategy {
public:
    virtual vector<double> computeShares(double total,
                                          const vector<double>& inputs,
                                          int n) const = 0;
    virtual ~SplitStrategy() = default;
};

class EqualSplit : public SplitStrategy {
public:
    vector<double> computeShares(double total, const vector<double>&, int n) const override {
        return vector<double>(n, total / n);
    }
};

class ExactSplit : public SplitStrategy {
public:
    // inputs = exact amount each member has to pay (must include payer's own share)
    vector<double> computeShares(double total, const vector<double>& inputs, int n) const override {
        if ((int)inputs.size() != n)
            throw invalid_argument("Exact split needs an amount for every member.");
        double sum = accumulate(inputs.begin(), inputs.end(), 0.0);
        if (fabs(sum - total) > 1e-6)
            throw invalid_argument("Exact amounts don't add up to the total.");
        return inputs;
    }
};

class PercentSplit : public SplitStrategy {
public:
    // inputs = percentage each member has to pay (must include payer's own %)
    vector<double> computeShares(double total, const vector<double>& inputs, int n) const override {
        if ((int)inputs.size() != n)
            throw invalid_argument("Percent split needs a percentage for every member.");
        double sumPct = accumulate(inputs.begin(), inputs.end(), 0.0);
        if (fabs(sumPct - 100.0) > 1e-6)
            throw invalid_argument("Percentages don't add up to 100.");
        vector<double> shares(n);
        for (int i = 0; i < n; i++) shares[i] = total * inputs[i] / 100.0;
        return shares;
    }
};

// ---------------------------------------------------------
// Group: x members, single balance vector
// balance[i] > 0  -> member i owes this amount to the group
// balance[i] < 0  -> the group owes member i this amount (they overpaid)
// ---------------------------------------------------------
class Group {
    vector<string> names;
    vector<double> balance;   // size n
    int n;

    unique_ptr<SplitStrategy> strategyFor(SplitType type) const {
        switch (type) {
            case SplitType::EQUAL:   return make_unique<EqualSplit>();
            case SplitType::EXACT:   return make_unique<ExactSplit>();
            case SplitType::PERCENT: return make_unique<PercentSplit>();
        }
        return nullptr;
    }

public:
    Group(const vector<string>& memberNames)
        : names(memberNames), n((int)memberNames.size()) {
        balance.assign(n, 0.0);
    }

    // paidBy   : index of member who paid
    // total    : total bill amount
    // type     : EQUAL / EXACT / PERCENT
    // inputs   : EQUAL -> empty | EXACT -> amounts per member | PERCENT -> % per member
    void addExpense(int paidBy, double total, SplitType type, const vector<double>& inputs = {}) {
        if (paidBy < 0 || paidBy >= n) throw invalid_argument("Invalid payer index.");

        auto strat = strategyFor(type);
        vector<double> shares = strat->computeShares(total, inputs, n);

        for (int i = 0; i < n; i++) balance[i] += shares[i];   // everyone owes their share
        balance[paidBy] -= total;                               // payer already covered the total
    }

    // O(1) query: how much does member i currently owe the group (net)
    double getBalance(int i) const {
        if (i < 0 || i >= n) throw invalid_argument("Invalid member index.");
        return balance[i];
    }

    void printBalances() const {
        for (int i = 0; i < n; i++) {
            cout << names[i] << " : ";
            if (balance[i] > 1e-6)
                cout << "owes " << fixed << setprecision(2) << balance[i] << " to the group\n";
            else if (balance[i] < -1e-6)
                cout << "is owed " << fixed << setprecision(2) << -balance[i] << " by the group\n";
            else
                cout << "settled up\n";
        }
    }

    // Optional: turn the balance vector into concrete "who pays whom"
    // transactions using a greedy largest-creditor/largest-debtor match.
    void settleUp() const {
        vector<double> bal = balance; // copy, since we mutate locally
        // min-heap-ish via multiset of (amount, index)
        auto cmp = [](pair<double,int> a, pair<double,int> b){ return a.first < b.first; };
        priority_queue<pair<double,int>, vector<pair<double,int>>, decltype(cmp)> debtors(cmp);   // owe money (positive)
        priority_queue<pair<double,int>, vector<pair<double,int>>, decltype(cmp)> creditors(cmp);  // owed money (negative -> store as positive)

        for (int i = 0; i < n; i++) {
            if (bal[i] > 1e-6) debtors.push({bal[i], i});
            else if (bal[i] < -1e-6) creditors.push({-bal[i], i});
        }

        bool any = false;
        while (!debtors.empty() && !creditors.empty()) {
            auto [dAmt, dIdx] = debtors.top(); debtors.pop();
            auto [cAmt, cIdx] = creditors.top(); creditors.pop();

            double settled = min(dAmt, cAmt);
            cout << names[dIdx] << " pays " << names[cIdx] << " : "
                 << fixed << setprecision(2) << settled << "\n";
            any = true;

            if (dAmt - settled > 1e-6) debtors.push({dAmt - settled, dIdx});
            if (cAmt - settled > 1e-6) creditors.push({cAmt - settled, cIdx});
        }
        if (!any) cout << "All settled up. No dues.\n";
    }
};

// ---------------------------------------------------------
// Demo (works for any group size, not just 3)
// ---------------------------------------------------------
int main() {
    vector<string> names = {"A", "B", "C"};
    Group group(names);

    // 1) Equal: A pays 300, split equally
    group.addExpense(0, 300, SplitType::EQUAL);

    // 2) Exact: B pays 200, exact shares [A=50, B=100, C=50]
    group.addExpense(1, 200, SplitType::EXACT, {50, 100, 50});

    // 3) Percent: C pays 500, [A=20%, B=30%, C=50%]
    group.addExpense(2, 500, SplitType::PERCENT, {20, 30, 50});

    cout << "----- Balances -----\n";
    group.printBalances();

    cout << "\nA's balance directly: " << group.getBalance(0) << "\n";

    cout << "\n----- Settle up (who pays whom) -----\n";
    group.settleUp();

    return 0;
}
