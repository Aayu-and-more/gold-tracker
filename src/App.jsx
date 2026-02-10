import { useState, useMemo, useEffect } from "react";
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, ReferenceLine, CartesianGrid } from "recharts";

// ==========================================
// GOLD TRADING PROFIT TRACKER - Phase 4
// ==========================================
// Deployed version! Changes from Phase 3:
// - Uses localStorage instead of window.storage (works in any browser)
// - localStorage is built into every browser — it's a simple key:value
//   store that saves data on YOUR device permanently until you clear it
// - Same app, just "unplugged" from Claude's environment

const GOLD = "#D4A843";
const GOLD_DIM = "#8B7232";
const DARK = "#0D0F11";
const CARD = "#151921";
const CARD_BORDER = "#1E2430";
const RED = "#E85454";
const GREEN = "#34D399";
const TEXT = "#E8E6E1";
const TEXT_DIM = "#6B7280";

const uid = () => Math.random().toString(36).slice(2, 10);

const fmtSigned = (n) => {
  if (n > 0) return `+$${n.toFixed(2)}`;
  if (n < 0) return `-$${Math.abs(n).toFixed(2)}`;
  return "$0.00";
};

// ==========================================
// STORAGE — now using localStorage
// ==========================================
// localStorage works just like window.storage but simpler:
// - localStorage.setItem("key", "value") to save
// - localStorage.getItem("key") to load
// - localStorage.removeItem("key") to delete
// It's synchronous (no async/await needed) which makes it easier

const STORAGE_KEY = "xau-tracker-transactions";

function saveTransactions(txs) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(txs));
  } catch (e) {
    console.error("Failed to save:", e);
  }
}

function loadTransactions() {
  try {
    const data = localStorage.getItem(STORAGE_KEY);
    if (data) return JSON.parse(data);
  } catch (e) {
    console.log("No saved data found, starting fresh");
  }
  return null;
}

function clearStorage() {
  localStorage.removeItem(STORAGE_KEY);
}

// ==========================================
// CHART TOOLTIP
// ==========================================
const ChartTooltip = ({ active, payload }) => {
  if (!active || !payload || !payload.length) return null;
  const data = payload[0].payload;
  return (
    <div style={{
      background: CARD, border: `1px solid ${CARD_BORDER}`,
      borderRadius: "8px", padding: "10px 14px", fontSize: "12px",
    }}>
      <p style={{ margin: 0, color: TEXT_DIM, fontSize: "11px" }}>{data.label}</p>
      <p style={{
        margin: "4px 0 0", fontWeight: 700, fontSize: "15px",
        color: data.profit >= 0 ? GREEN : RED,
      }}>
        {fmtSigned(data.profit)}
      </p>
      <p style={{ margin: "2px 0 0", color: TEXT_DIM, fontSize: "11px" }}>
        {data.type === "deposit" ? "↓ Deposited" : "↑ Withdrew"} ${data.amount.toFixed(2)}
      </p>
    </div>
  );
};

// ==========================================
// SAVE INDICATOR
// ==========================================
const SaveIndicator = ({ saving }) => {
  if (!saving) return null;
  return (
    <span style={{
      fontSize: "11px", color: GREEN, fontWeight: 600,
      display: "inline-flex", alignItems: "center", gap: "4px",
    }}>
      ✓ Saved
    </span>
  );
};

// ==========================================
// MAIN APP
// ==========================================
function App() {
  // Initialize state directly from localStorage
  // This is a React pattern: pass a function to useState and it runs once
  // Like setting a cell's default value from a saved file when you open Excel
  const [transactions, setTransactions] = useState(() => {
    const saved = loadTransactions();
    return saved || [];
  });
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [txType, setTxType] = useState("deposit");
  const [activeTab, setActiveTab] = useState("dashboard");
  const [saveFlash, setSaveFlash] = useState(false);

  // Auto-save whenever transactions change
  useEffect(() => {
    saveTransactions(transactions);
    setSaveFlash(true);
    const timer = setTimeout(() => setSaveFlash(false), 1500);
    return () => clearTimeout(timer);
  }, [transactions]);

  // --- CALCULATIONS ---
  const stats = useMemo(() => {
    let totalDeposited = 0;
    let totalWithdrawn = 0;
    const chartData = [];
    let runningDeposits = 0;
    let runningWithdrawals = 0;

    transactions.forEach((tx, i) => {
      if (tx.type === "deposit") {
        totalDeposited += tx.amount;
        runningDeposits += tx.amount;
      } else {
        totalWithdrawn += tx.amount;
        runningWithdrawals += tx.amount;
      }
      chartData.push({
        index: i,
        profit: runningWithdrawals - runningDeposits,
        label: new Date(tx.date).toLocaleDateString("en-US", { month: "short", day: "numeric" }),
        type: tx.type, amount: tx.amount, note: tx.note,
      });
    });

    const netProfit = totalWithdrawn - totalDeposited;
    const roi = totalDeposited > 0 ? (netProfit / totalDeposited) * 100 : 0;

    let cycleResults = [];
    let lastDepositAmount = 0;
    let cycleWithdrawals = 0;
    transactions.forEach((tx) => {
      if (tx.type === "deposit") {
        if (lastDepositAmount > 0) cycleResults.push(cycleWithdrawals > 0 ? "win" : "loss");
        lastDepositAmount = tx.amount;
        cycleWithdrawals = 0;
      } else {
        cycleWithdrawals += tx.amount;
      }
    });
    if (lastDepositAmount > 0) cycleResults.push(cycleWithdrawals > 0 ? "win" : "loss");

    let streak = 0, streakDir = null;
    for (let i = cycleResults.length - 1; i >= 0; i--) {
      if (streakDir === null) { streakDir = cycleResults[i]; streak = 1; }
      else if (cycleResults[i] === streakDir) streak++;
      else break;
    }

    let tempStreak = 0, best = 0;
    cycleResults.forEach((r) => {
      if (r === "win") { tempStreak++; best = Math.max(best, tempStreak); } else tempStreak = 0;
    });

    const winCycles = cycleResults.filter((r) => r === "win").length;

    return {
      totalDeposited, totalWithdrawn, netProfit, roi,
      currentStreak: streak, streakType: streakDir, bestWinStreak: best,
      totalCycles: cycleResults.length, winCycles,
      winRate: cycleResults.length > 0 ? (winCycles / cycleResults.length) * 100 : 0,
      chartData,
    };
  }, [transactions]);

  const addTransaction = () => {
    const parsed = parseFloat(amount);
    if (!parsed || parsed <= 0) return;
    setTransactions((prev) => [
      ...prev,
      {
        id: uid(), type: txType, amount: parsed,
        note: note.trim() || (txType === "deposit" ? "Deposit" : "Withdrawal"),
        date: new Date().toISOString(),
      },
    ]);
    setAmount("");
    setNote("");
  };

  const deleteTx = (id) => {
    setTransactions((prev) => prev.filter((tx) => tx.id !== id));
  };

  const resetAll = () => {
    if (confirm("Clear all transactions? This cannot be undone.")) {
      setTransactions([]);
      clearStorage();
    }
  };

  const loadDemo = () => {
    const now = Date.now();
    const day = 86400000;
    setTransactions([
      { id: uid(), type: "deposit", amount: 50, note: "Starting capital", date: new Date(now - 14 * day).toISOString() },
      { id: uid(), type: "withdrawal", amount: 95, note: "Good NFP week", date: new Date(now - 12 * day).toISOString() },
      { id: uid(), type: "deposit", amount: 50, note: "Reset account", date: new Date(now - 11 * day).toISOString() },
      { id: uid(), type: "withdrawal", amount: 110, note: "CPI pump trade", date: new Date(now - 9 * day).toISOString() },
      { id: uid(), type: "deposit", amount: 50, note: "New cycle", date: new Date(now - 8 * day).toISOString() },
      { id: uid(), type: "withdrawal", amount: 30, note: "Cut losses early", date: new Date(now - 6 * day).toISOString() },
      { id: uid(), type: "deposit", amount: 50, note: "Fresh start", date: new Date(now - 5 * day).toISOString() },
      { id: uid(), type: "withdrawal", amount: 120, note: "Gold breakout", date: new Date(now - 3 * day).toISOString() },
      { id: uid(), type: "deposit", amount: 50, note: "Keep it rolling", date: new Date(now - 2 * day).toISOString() },
      { id: uid(), type: "withdrawal", amount: 85, note: "Steady scalps", date: new Date(now - 1 * day).toISOString() },
    ]);
  };

  // --- STYLES ---
  const s = {
    container: {
      minHeight: "100vh", background: DARK, color: TEXT,
      fontFamily: "'SF Pro Display', 'Segoe UI', -apple-system, sans-serif",
      padding: 0, maxWidth: "100%",
    },
    header: {
      padding: "24px 20px 16px",
      borderBottom: `1px solid ${CARD_BORDER}`,
      background: `linear-gradient(180deg, ${CARD} 0%, ${DARK} 100%)`,
      display: "flex", justifyContent: "space-between", alignItems: "flex-start",
    },
    headerTitle: { fontSize: "13px", letterSpacing: "2px", textTransform: "uppercase", color: GOLD, margin: 0, fontWeight: 600 },
    headerSub: { fontSize: "22px", fontWeight: 700, margin: "4px 0 0", color: TEXT },
    headerRight: { display: "flex", flexDirection: "column", alignItems: "flex-end", gap: "6px" },
    demoBtn: {
      padding: "6px 12px", borderRadius: "8px", fontSize: "11px", fontWeight: 600,
      background: `${GOLD}15`, color: GOLD, border: `1px solid ${GOLD}40`,
      cursor: "pointer", letterSpacing: "0.5px", whiteSpace: "nowrap",
    },
    statsGrid: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px", padding: "16px 20px" },
    statCard: { background: CARD, borderRadius: "12px", padding: "14px 16px", border: `1px solid ${CARD_BORDER}` },
    statLabel: { fontSize: "11px", textTransform: "uppercase", letterSpacing: "1px", color: TEXT_DIM, margin: 0 },
    statValue: { fontSize: "20px", fontWeight: 700, margin: "4px 0 0" },
    bigCard: {
      gridColumn: "1 / -1",
      background: `linear-gradient(135deg, ${CARD} 0%, #1a1f2e 100%)`,
      borderRadius: "12px", padding: "18px 20px",
      border: `1px solid ${GOLD_DIM}33`,
      display: "flex", justifyContent: "space-between", alignItems: "center",
    },
    chartSection: { padding: "0 20px 8px" },
    chartCard: {
      background: CARD, borderRadius: "12px", padding: "16px 8px 8px 0",
      border: `1px solid ${CARD_BORDER}`,
    },
    chartHeader: {
      display: "flex", justifyContent: "space-between", alignItems: "center",
      padding: "0 16px 12px",
    },
    tabs: { display: "flex", gap: 0, padding: "0 20px", borderBottom: `1px solid ${CARD_BORDER}` },
    tab: (active) => ({
      padding: "12px 20px", fontSize: "13px", fontWeight: 600,
      color: active ? GOLD : TEXT_DIM, background: "none", border: "none",
      borderBottom: active ? `2px solid ${GOLD}` : "2px solid transparent",
      cursor: "pointer", letterSpacing: "0.5px",
    }),
    inputSection: { padding: "16px 20px" },
    typeToggle: { display: "flex", gap: "8px", marginBottom: "12px" },
    typeBtn: (active, type) => ({
      flex: 1, padding: "10px", borderRadius: "10px",
      border: active ? `2px solid ${type === "deposit" ? GREEN : GOLD}` : `1px solid ${CARD_BORDER}`,
      background: active ? (type === "deposit" ? `${GREEN}15` : `${GOLD}15`) : CARD,
      color: active ? (type === "deposit" ? GREEN : GOLD) : TEXT_DIM,
      fontSize: "13px", fontWeight: 600, cursor: "pointer",
    }),
    input: {
      width: "100%", padding: "12px 14px", borderRadius: "10px",
      border: `1px solid ${CARD_BORDER}`, background: CARD, color: TEXT,
      fontSize: "15px", outline: "none", boxSizing: "border-box", marginBottom: "8px",
    },
    addBtn: {
      width: "100%", padding: "14px", borderRadius: "10px", border: "none",
      background: `linear-gradient(135deg, ${GOLD} 0%, ${GOLD_DIM} 100%)`,
      color: DARK, fontSize: "14px", fontWeight: 700, cursor: "pointer",
    },
    txItem: {
      display: "flex", justifyContent: "space-between", alignItems: "center",
      padding: "14px 20px", borderBottom: `1px solid ${CARD_BORDER}`,
    },
    txDot: (type) => ({
      width: "8px", height: "8px", borderRadius: "50%",
      background: type === "deposit" ? GREEN : GOLD,
      marginRight: "12px", flexShrink: 0,
    }),
    deleteBtn: {
      background: "none", border: "none", color: TEXT_DIM,
      cursor: "pointer", fontSize: "16px", padding: "4px 8px", borderRadius: "6px",
    },
    emptyState: { textAlign: "center", padding: "40px 20px", color: TEXT_DIM },
    streakBadge: (type) => ({
      display: "inline-flex", alignItems: "center", gap: "4px",
      padding: "3px 10px", borderRadius: "20px", fontSize: "12px", fontWeight: 600,
      background: type === "win" ? `${GREEN}20` : type === "loss" ? `${RED}20` : `${TEXT_DIM}20`,
      color: type === "win" ? GREEN : type === "loss" ? RED : TEXT_DIM,
    }),
  };

  const chartColor = stats.netProfit >= 0 ? GREEN : RED;

  return (
    <div style={s.container}>
      {/* HEADER */}
      <div style={s.header}>
        <div>
          <p style={s.headerTitle}>◆ XAU/USD Tracker</p>
          <h1 style={s.headerSub}>Gold Trading P&L</h1>
        </div>
        <div style={s.headerRight}>
          <SaveIndicator saving={saveFlash} />
          {transactions.length === 0 ? (
            <button style={s.demoBtn} onClick={loadDemo}>Load Demo Data</button>
          ) : (
            <button
              style={{ ...s.demoBtn, color: RED, background: `${RED}15`, border: `1px solid ${RED}40` }}
              onClick={resetAll}
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {/* STATS */}
      <div style={s.statsGrid}>
        <div style={s.bigCard}>
          <div>
            <p style={s.statLabel}>Net Profit</p>
            <p style={{
              ...s.statValue, fontSize: "28px",
              color: stats.netProfit > 0 ? GREEN : stats.netProfit < 0 ? RED : TEXT,
            }}>
              {fmtSigned(stats.netProfit)}
            </p>
          </div>
          <div style={{ textAlign: "right" }}>
            <p style={s.statLabel}>Win Rate</p>
            <p style={{ ...s.statValue, color: GOLD }}>{stats.winRate.toFixed(0)}%</p>
          </div>
        </div>
        <div style={s.statCard}>
          <p style={s.statLabel}>Total In</p>
          <p style={{ ...s.statValue, color: TEXT }}>${stats.totalDeposited.toFixed(2)}</p>
        </div>
        <div style={s.statCard}>
          <p style={s.statLabel}>Total Out</p>
          <p style={{ ...s.statValue, color: GREEN }}>${stats.totalWithdrawn.toFixed(2)}</p>
        </div>
        <div style={s.statCard}>
          <p style={s.statLabel}>Cycles</p>
          <p style={{ ...s.statValue, color: TEXT }}>{stats.totalCycles}</p>
          <p style={{ fontSize: "11px", color: TEXT_DIM, margin: "2px 0 0" }}>{stats.winCycles} profitable</p>
        </div>
        <div style={s.statCard}>
          <p style={s.statLabel}>Streak</p>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", marginTop: "4px" }}>
            <p style={{ ...s.statValue, margin: 0 }}>{stats.currentStreak}</p>
            {stats.streakType && (
              <span style={s.streakBadge(stats.streakType)}>
                {stats.streakType === "win" ? "🔥 W" : "L"}
              </span>
            )}
          </div>
          <p style={{ fontSize: "11px", color: TEXT_DIM, margin: "2px 0 0" }}>Best: {stats.bestWinStreak}W</p>
        </div>
      </div>

      {/* CHART */}
      {stats.chartData.length >= 2 && (
        <div style={s.chartSection}>
          <div style={s.chartCard}>
            <div style={s.chartHeader}>
              <p style={{ ...s.statLabel, margin: 0 }}>Cumulative P&L</p>
              <p style={{ margin: 0, fontSize: "13px", fontWeight: 600, color: stats.netProfit >= 0 ? GREEN : RED }}>
                {fmtSigned(stats.netProfit)}
              </p>
            </div>
            <ResponsiveContainer width="100%" height={180}>
              <AreaChart data={stats.chartData} margin={{ top: 4, right: 16, bottom: 0, left: 8 }}>
                <defs>
                  <linearGradient id="profitGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={chartColor} stopOpacity={0.3} />
                    <stop offset="100%" stopColor={chartColor} stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={CARD_BORDER} vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 10, fill: TEXT_DIM }} tickLine={false} axisLine={{ stroke: CARD_BORDER }} />
                <YAxis tick={{ fontSize: 10, fill: TEXT_DIM }} tickLine={false} axisLine={false} tickFormatter={(v) => `$${v}`} width={45} />
                <ReferenceLine y={0} stroke={TEXT_DIM} strokeDasharray="4 4" strokeOpacity={0.5} />
                <Tooltip content={<ChartTooltip />} cursor={{ stroke: GOLD, strokeWidth: 1, strokeDasharray: "4 4" }} />
                <Area type="monotone" dataKey="profit" stroke={chartColor} strokeWidth={2.5} fill="url(#profitGrad)"
                  dot={{ fill: chartColor, r: 3, strokeWidth: 0 }}
                  activeDot={{ fill: GOLD, r: 5, strokeWidth: 2, stroke: DARK }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
      {stats.chartData.length < 2 && stats.chartData.length > 0 && (
        <div style={{ ...s.chartSection, textAlign: "center" }}>
          <div style={{ ...s.chartCard, padding: "20px", color: TEXT_DIM, fontSize: "13px" }}>
            📊 Chart appears after 2+ transactions
          </div>
        </div>
      )}

      {/* TABS */}
      <div style={s.tabs}>
        <button style={s.tab(activeTab === "dashboard")} onClick={() => setActiveTab("dashboard")}>+ Log Trade</button>
        <button style={s.tab(activeTab === "history")} onClick={() => setActiveTab("history")}>History ({transactions.length})</button>
      </div>

      {/* LOG TRADE */}
      {activeTab === "dashboard" && (
        <div style={s.inputSection}>
          <div style={s.typeToggle}>
            <button style={s.typeBtn(txType === "deposit", "deposit")} onClick={() => setTxType("deposit")}>↓ Deposit</button>
            <button style={s.typeBtn(txType === "withdrawal", "withdrawal")} onClick={() => setTxType("withdrawal")}>↑ Withdraw Profit</button>
          </div>
          <input type="number" placeholder="Amount ($)" value={amount} onChange={(e) => setAmount(e.target.value)} style={s.input} onKeyDown={(e) => e.key === "Enter" && addTransaction()} />
          <input type="text" placeholder="Note (optional) e.g. 'Good NFP trade'" value={note} onChange={(e) => setNote(e.target.value)} style={s.input} onKeyDown={(e) => e.key === "Enter" && addTransaction()} />
          <button style={s.addBtn} onClick={addTransaction}>{txType === "deposit" ? "Log Deposit" : "Log Withdrawal"}</button>
          <p style={{ fontSize: "12px", color: TEXT_DIM, textAlign: "center", marginTop: "12px", lineHeight: "1.5" }}>
            {txType === "deposit" ? "💡 Log when you fund your trading account" : "💡 Log when you take profits out"}
          </p>
        </div>
      )}

      {/* HISTORY */}
      {activeTab === "history" && (
        <div>
          {transactions.length === 0 ? (
            <div style={s.emptyState}>
              <p style={{ fontSize: "28px", margin: "0 0 8px" }}>📭</p>
              <p>No transactions yet</p>
              <p style={{ fontSize: "12px" }}>Start by logging your first deposit</p>
            </div>
          ) : (
            [...transactions].reverse().map((tx) => (
              <div key={tx.id} style={s.txItem}>
                <div style={{ display: "flex", alignItems: "center", flex: 1 }}>
                  <div style={s.txDot(tx.type)} />
                  <div>
                    <p style={{ margin: 0, fontSize: "14px", fontWeight: 500 }}>{tx.note}</p>
                    <p style={{ margin: "2px 0 0", fontSize: "11px", color: TEXT_DIM }}>
                      {new Date(tx.date).toLocaleDateString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
                      {" · "}{tx.type === "deposit" ? "Deposit" : "Withdrawal"}
                    </p>
                  </div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <p style={{ margin: 0, fontSize: "15px", fontWeight: 700, color: tx.type === "deposit" ? TEXT : GREEN }}>
                    {tx.type === "deposit" ? "-" : "+"}${tx.amount.toFixed(2)}
                  </p>
                  <button style={s.deleteBtn} onClick={() => deleteTx(tx.id)} title="Delete">×</button>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}

export default App;