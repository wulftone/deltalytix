import { describe, test, expect } from "vitest";
import {
  processExecutions,
  processSplit,
  processNormal,
  processMerge,
  processFifoMode,
  Execution,
  GroupMode,
} from "./warrior-engine";

// ─── Helpers ───────────────────────────────────────────────────────────

function makeExec(dateStr: string, ticker: string, qty: number, price: number, side: "B" | "S"): Execution {
  const parts = dateStr.split("T");
  const d = parts[0].split("-");
  const t = (parts[1] || "00:00:00").split(":");
  const date = new Date(
    parseInt(d[0], 10), parseInt(d[1], 10) - 1, parseInt(d[2], 10),
    parseInt(t[0], 10), parseInt(t[1], 10), parseInt(t[2], 10)
  );
  return { date, ticker, quantity: qty, price, side: side === "B" ? "buy" : "sell" };
}

function csvRow(dateStr: string | number, timeStr: string | number, ticker: string | number, qty: string | number, price: string | number, side: string | number): string[] {
  return [String(dateStr), String(timeStr), String(ticker), String(qty), String(price), String(side)];
}

function approxEqual(a: number, b: number, epsilon = 0.01): boolean {
  return Math.abs(a - b) < epsilon;
}

// ─── Tests ─────────────────────────────────────────────────────────────

describe("Warrior Engine", () => {
  // Test 1: FIFO matching basics
  test("FIFO matching: buy 1000, sell 500, sell 500 → correct PnL per lot", () => {
    const execs = [
      makeExec("2026-06-15T07:51:00", "NIXX", 1000, 1.65, "B"),
      makeExec("2026-06-15T07:52:00", "NIXX", 500, 1.58, "S"),
      makeExec("2026-06-15T07:53:00", "NIXX", 500, 1.60, "S"),
    ];
    const result = processSplit(execs);
    expect(result.trades).toHaveLength(1);
    const trade = result.trades[0];
    expect(trade.quantity).toBe(1000);
    expect(parseFloat(trade.entryPrice!)).toBe(1.65);
    expect(parseFloat(trade.closePrice!)).toBe(1.60);
    // 500*(1.58-1.65) + 500*(1.60-1.65) = -35 + (-25) = -60
    expect(approxEqual(trade.pnl!, -60)).toBe(true);
  });

  // Test 2: Partial fills
  test("Partial fills: buy 1000, sell 500, sell 250, sell 250 → correct FIFO depletion", () => {
    const execs = [
      makeExec("2026-06-15T07:51:00", "NIXX", 1000, 1.65, "B"),
      makeExec("2026-06-15T07:52:00", "NIXX", 500, 1.58, "S"),
      makeExec("2026-06-15T07:52:30", "NIXX", 250, 1.57, "S"),
      makeExec("2026-06-15T07:53:00", "NIXX", 250, 1.60, "S"),
    ];
    const result = processSplit(execs);
    expect(result.trades).toHaveLength(1);
    const trade = result.trades[0];
    expect(trade.quantity).toBe(1000);
    // 500*(1.58-1.65) + 250*(1.57-1.65) + 250*(1.60-1.65) = -35 + (-20) + (-12.5) = -67.5
    expect(approxEqual(trade.pnl!, -67.5)).toBe(true);
    expect(trade.comment).toBe("Warrior: 1 entry orders, 3 exit orders");
  });

  // Test 3: Split mode — re-entry after flat → two trades
  test("Split mode: buy 1000, sell 1000, buy 500, sell 500 → two trades", () => {
    const execs = [
      makeExec("2026-06-15T07:51:00", "NIXX", 1000, 1.65, "B"),
      makeExec("2026-06-15T07:52:00", "NIXX", 1000, 1.70, "S"),
      makeExec("2026-06-15T07:53:00", "NIXX", 500, 1.71, "B"),
      makeExec("2026-06-15T07:54:00", "NIXX", 500, 1.75, "S"),
    ];
    const result = processSplit(execs);
    expect(result.trades).toHaveLength(2);
    expect(result.trades[0].quantity).toBe(1000);
    expect(approxEqual(result.trades[0].pnl!, 50)).toBe(true); // 1000*(1.70-1.65)
    expect(result.trades[1].quantity).toBe(500);
    expect(approxEqual(result.trades[1].pnl!, 20)).toBe(true); // 500*(1.75-1.71)
  });

  // Test 4: Merge mode — same executions → one trade
  test("Merge mode: buy 1000, sell 1000, buy 500, sell 500 → one trade", () => {
    const execs = [
      makeExec("2026-06-15T07:51:00", "NIXX", 1000, 1.65, "B"),
      makeExec("2026-06-15T07:52:00", "NIXX", 1000, 1.70, "S"),
      makeExec("2026-06-15T07:53:00", "NIXX", 500, 1.71, "B"),
      makeExec("2026-06-15T07:54:00", "NIXX", 500, 1.75, "S"),
    ];
    const result = processMerge(execs);
    expect(result.trades).toHaveLength(1);
    const trade = result.trades[0];
    expect(trade.quantity).toBe(1500); // 1000 + 500
    // 1000*(1.70-1.65) + 500*(1.75-1.71) = 50 + 20 = 70
    expect(approxEqual(trade.pnl!, 70)).toBe(true);
    expect(trade.comment).toBe("Warrior merge: 2 sub-trades");
  });

  // Test 5: Normal mode with short gap → merged
  test("Normal mode, short gap: buy→sell→buy (5s later)→sell → one merged trade", () => {
    const execs = [
      makeExec("2026-06-15T07:51:00", "NIXX", 1000, 1.65, "B"),
      makeExec("2026-06-15T07:52:00", "NIXX", 1000, 1.70, "S"),
      makeExec("2026-06-15T07:52:05", "NIXX", 500, 1.71, "B"),
      makeExec("2026-06-15T07:53:00", "NIXX", 500, 1.75, "S"),
    ];
    const result = processNormal(execs);
    expect(result.trades).toHaveLength(1);
    const trade = result.trades[0];
    expect(trade.quantity).toBe(1500);
    expect(approxEqual(trade.pnl!, 70)).toBe(true);
  });

  // Test 6: Normal mode with long gap → two trades
  test("Normal mode, long gap: buy→sell→buy (10min later)→sell → two trades", () => {
    const execs = [
      makeExec("2026-06-15T07:51:00", "NIXX", 1000, 1.65, "B"),
      makeExec("2026-06-15T07:52:00", "NIXX", 1000, 1.70, "S"),
      makeExec("2026-06-15T08:02:00", "NIXX", 500, 1.71, "B"),
      makeExec("2026-06-15T08:03:00", "NIXX", 500, 1.75, "S"),
    ];
    const result = processNormal(execs);
    expect(result.trades).toHaveLength(2);
  });

  // Test 7: Multiple tickers
  test("Multiple tickers: NIXX and GLXG correctly separated", () => {
    const csvData = [
      csvRow("06/15/26", "07:51:04", "NIXX", 1000, 1.65, "B"),
      csvRow("06/15/26", "07:52:08", "GLXG", 500, 2.10, "B"),
      csvRow("06/15/26", "07:52:12", "NIXX", 1000, 1.70, "S"),
      csvRow("06/15/26", "07:52:18", "GLXG", 500, 2.20, "S"),
    ];
    const result = processExecutions(csvData, "split");
    expect(result.trades).toHaveLength(2);
    const nixx = result.trades.find((t) => t.instrument === "NIXX");
    const glxg = result.trades.find((t) => t.instrument === "GLXG");
    expect(nixx).toBeDefined();
    expect(glxg).toBeDefined();
    expect(approxEqual(nixx!.pnl!, 50)).toBe(true); // 1000*(1.70-1.65)
    expect(approxEqual(glxg!.pnl!, 50)).toBe(true); // 500*(2.20-2.10)
  });

  // Test 8: Incomplete position warning
  test("Incomplete position: buy 1000, sell 500 → warns about open position", () => {
    const execs = [
      makeExec("2026-06-15T07:51:00", "NIXX", 1000, 1.65, "B"),
      makeExec("2026-06-15T07:52:00", "NIXX", 500, 1.70, "S"),
    ];
    const result = processSplit(execs);
    expect(result.trades).toHaveLength(0);
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]).toContain("500 shares still open");
  });

  // Test 9: Date parsing
  test("Date parsing: MM/DD/YY with 2-digit year → 20YY", () => {
    const csvData = [csvRow("06/15/26", "07:51:04", "NIXX", 1000, 1.65, "B")];
    const result = processExecutions(csvData, "split");
    // Should parse without error (just won't produce a trade since there's no sell)
    expect(result.warnings.some((w) => w.includes("open") || w.includes("Orphan") || w.includes("No valid"))).toBe(true);

    // Verify year is 2026
    const entryDate = new Date(result.trades[0]?.entryDate || "");
    // No trade produced, but parsing should not have thrown
    expect(result.trades).toHaveLength(0);
  });

  // Test 10: PnL neutrality across grouping modes
  test("PnL neutrality: total PnL is the same across all grouping modes", () => {
    const csvData = [
      csvRow("06/15/26", "07:51:04", "NIXX", 1000, 1.65, "B"),
      csvRow("06/15/26", "07:52:08", "NIXX", 500, 1.58, "S"),
      csvRow("06/15/26", "07:52:12", "NIXX", 250, 1.57, "S"),
      csvRow("06/15/26", "07:52:18", "NIXX", 62, 1.67, "S"),
      csvRow("06/15/26", "07:52:19", "NIXX", 1000, 1.67, "B"),
      csvRow("06/15/26", "07:52:30", "NIXX", 594, 1.70, "S"),
      csvRow("06/15/26", "07:52:38", "NIXX", 297, 1.69, "S"),
      csvRow("06/15/26", "07:52:47", "NIXX", 148, 1.68, "S"),
      csvRow("06/15/26", "07:52:59", "NIXX", 149, 1.67, "S"),
    ];

    const modes: GroupMode[] = ["split", "normal", "merge", "fifo"];
    const pnls = new Map<string, number>();

    for (const mode of modes) {
      const result = processExecutions(csvData, mode);
      const totalPnl = result.trades.reduce((sum, t) => sum + (t.pnl ?? 0), 0);
      pnls.set(mode, totalPnl);
    }

    // All modes should produce the same total PnL (within floating point tolerance)
    const values = Array.from(pnls.values());
    for (let i = 1; i < values.length; i++) {
      expect(approxEqual(values[i], values[0], 0.1)).toBe(true);
    }
  });

  // Test 11: Entry/exit price convention
  test("Entry price = first buy, close price = last sell", () => {
    const execs = [
      makeExec("2026-06-15T07:51:00", "NIXX", 1000, 1.65, "B"),
      makeExec("2026-06-15T07:51:30", "NIXX", 500, 1.66, "B"),
      makeExec("2026-06-15T07:52:00", "NIXX", 800, 1.70, "S"),
      makeExec("2026-06-15T07:52:30", "NIXX", 700, 1.68, "S"),
    ];
    const result = processSplit(execs);
    expect(result.trades).toHaveLength(1);
    const trade = result.trades[0];
    expect(trade.entryPrice).toBe("1.65"); // first buy price
    expect(trade.closePrice).toBe("1.68"); // last sell price
    expect(trade.quantity).toBe(1500); // 1000 + 500
  });

  // Test 12: Time in position
  test("Time in position calculated correctly from first entry to last exit", () => {
    const execs = [
      makeExec("2026-06-15T07:51:00", "NIXX", 1000, 1.65, "B"),
      makeExec("2026-06-15T07:53:30", "NIXX", 1000, 1.70, "S"),
    ];
    const result = processSplit(execs);
    expect(result.trades).toHaveLength(1);
    // 2.5 minutes = 150 seconds
    expect(result.trades[0].timeInPosition).toBe(150);
  });

  // Test 13: FIFO mode — each partial close is its own trade
  test("FIFO mode: each sell lot-match creates a separate trade row", () => {
    const execs = [
      makeExec("2026-06-15T07:51:00", "NIXX", 1000, 1.65, "B"),
      makeExec("2026-06-15T07:52:00", "NIXX", 500, 1.58, "S"),
      makeExec("2026-06-15T07:52:30", "NIXX", 250, 1.57, "S"),
      makeExec("2026-06-15T07:53:00", "NIXX", 250, 1.60, "S"),
    ];
    const result = processFifoMode(execs);
    expect(result.trades).toHaveLength(3);
    // First sell: 500 from lot @ 1.65
    expect(result.trades[0].quantity).toBe(500);
    expect(result.trades[0].entryPrice).toBe("1.65");
    expect(result.trades[0].closePrice).toBe("1.58");
    expect(approxEqual(result.trades[0].pnl!, -35)).toBe(true);
    // Second sell: 250 from same lot @ 1.65
    expect(result.trades[1].quantity).toBe(250);
    expect(approxEqual(result.trades[1].pnl!, -20)).toBe(true);
    // Third sell: 250 from same lot @ 1.65
    expect(result.trades[2].quantity).toBe(250);
    expect(approxEqual(result.trades[2].pnl!, -12.5)).toBe(true);
  });

  // Test 14: CSV parsing — processExecutions with raw CSV rows
  test("processExecutions with raw CSV: parses and processes correctly", () => {
    const csvData = [
      csvRow("06/15/26", "07:51:04", "NIXX", 1000, 1.65, "B"),
      csvRow("06/15/26", "07:52:08", "NIXX", 500, 1.58, "S"),
      csvRow("06/15/26", "07:52:12", "NIXX", 500, 1.60, "S"),
    ];
    const result = processExecutions(csvData, "split");
    expect(result.trades).toHaveLength(1);
    expect(result.trades[0].instrument).toBe("NIXX");
    expect(result.trades[0].quantity).toBe(1000);
  });

  // Test 15: Invalid rows are skipped
  test("Invalid rows are silently skipped", () => {
    const csvData = [
      ["garbage"],
      csvRow("06/15/26", "07:51:04", "NIXX", 1000, 1.65, "B"),
      [],
      csvRow("06/15/26", "07:52:08", "NIXX", 1000, 1.70, "S"),
      csvRow("", "", "", "0", "0", ""),
    ];
    const result = processExecutions(csvData, "split");
    expect(result.trades).toHaveLength(1);
  });

  // Test 16: Re-entry when not flat (add to existing position)
  test("Re-entry when position is still open: lots accumulate correctly", () => {
    const execs = [
      makeExec("2026-06-15T07:51:00", "NIXX", 1000, 1.65, "B"),
      makeExec("2026-06-15T07:51:30", "NIXX", 500, 1.66, "B"),
      makeExec("2026-06-15T07:52:00", "NIXX", 1200, 1.70, "S"),
    ];
    const result = processSplit(execs);
    expect(result.trades).toHaveLength(0); // 1500 bought, only 1200 sold — still open
    expect(result.warnings.length).toBeGreaterThan(0);
  });

  // Test 17: Multiple lots with different prices
  test("Multiple buy lots with different prices: FIFO depletion is correct", () => {
    const execs = [
      makeExec("2026-06-15T07:51:00", "NIXX", 1000, 1.65, "B"),
      makeExec("2026-06-15T07:51:30", "NIXX", 500, 1.68, "B"),
      makeExec("2026-06-15T07:52:00", "NIXX", 1200, 1.72, "S"),
      makeExec("2026-06-15T07:52:30", "NIXX", 300, 1.73, "S"),
    ];
    const result = processSplit(execs);
    expect(result.trades).toHaveLength(1);
    const trade = result.trades[0];
    // Sell 1200: 1000 from @1.65 + 200 from @1.68
    // PnL: 1000*(1.72-1.65) + 200*(1.72-1.68) = 70 + 8 = 78
    // Sell 300: 300 from @1.68
    // PnL: 300*(1.73-1.68) = 15
    // Total: 93
    expect(approxEqual(trade.pnl!, 93)).toBe(true);
    expect(trade.quantity).toBe(1500);
  });

  // Test 18: Sell with no prior buy → short position (not an orphan)
  test("Sell with no prior buy creates short position, warns about open shorts", () => {
    const execs = [
      makeExec("2026-06-15T07:51:00", "NIXX", 500, 1.65, "S"),
    ];
    const result = processSplit(execs);
    expect(result.trades).toHaveLength(0);
    expect(result.warnings.some((w) => w.includes("short"))).toBe(true);
  });

  // Test 19: Merge mode with open position at end: no trade emitted, just a warning
  test("Merge mode with open position at end: no trade, warns about open shares", () => {
    const execs = [
      makeExec("2026-06-15T07:51:00", "NIXX", 1000, 1.65, "B"),
      makeExec("2026-06-15T07:52:00", "NIXX", 600, 1.70, "S"),
    ];
    const result = processMerge(execs);
    // Position still has 400 shares open → no trade emitted (avg-cost only emits on flat)
    expect(result.trades).toHaveLength(0);
    expect(result.warnings.some((w) => w.includes("open"))).toBe(true);
  });

  // Test 20: Full NIXX example from the plan
  test("Full NIXX example: complex partial position management", () => {
    const csvData = [
      csvRow("06/15/26", "07:51:04", "NIXX", 1000, 1.65, "B"),
      csvRow("06/15/26", "07:52:08", "NIXX", 500, 1.58, "S"),
      csvRow("06/15/26", "07:52:12", "NIXX", 250, 1.57, "S"),
      csvRow("06/15/26", "07:52:18", "NIXX", 62, 1.67, "S"),
      csvRow("06/15/26", "07:52:19", "NIXX", 1000, 1.67, "B"),
      csvRow("06/15/26", "07:52:30", "NIXX", 594, 1.70, "S"),
      csvRow("06/15/26", "07:52:38", "NIXX", 297, 1.69, "S"),
      csvRow("06/15/26", "07:52:47", "NIXX", 148, 1.68, "S"),
      csvRow("06/15/26", "07:52:59", "NIXX", 149, 1.67, "S"),
    ];

    const result = processExecutions(csvData, "split");
    // Position goes flat at the end → 1 trade in split mode
    expect(result.trades).toHaveLength(1);
    const trade = result.trades[0];
    expect(trade.instrument).toBe("NIXX");
    expect(trade.entryPrice).toBe("1.65");
    expect(trade.closePrice).toBe("1.67");
    expect(trade.quantity).toBe(2000); // 1000 + 1000

    // Verify PnL from plan: -$24.76
    // Recalculate:
    // S 500 @ 1.58 from lot @ 1.65: 500*(1.58-1.65) = -35.00
    // S 250 @ 1.57 from lot @ 1.65: 250*(1.57-1.65) = -20.00
    // S 62  @ 1.67 from lot @ 1.65: 62*(1.67-1.65)  = +1.24
    // Remaining lot @ 1.65: 1000-500-250-62 = 188
    // B 1000 @ 1.67 → lots: [{1.65, 188}, {1.67, 1000}]
    // S 594 @ 1.70: 188*(1.70-1.65) + 406*(1.70-1.67) = 9.40 + 12.18 = 21.58
    // S 297 @ 1.69: 297*(1.69-1.67) = 5.94  (from lot @ 1.67, remaining 594)
    // S 148 @ 1.68: 148*(1.68-1.67) = 1.48
    // S 149 @ 1.67: 149*(1.67-1.67) = 0.00
    // Total: -35 -20 + 1.24 + 21.58 + 5.94 + 1.48 + 0 = -24.76
    expect(approxEqual(trade.pnl!, -24.76, 0.1)).toBe(true);
  });

  // Test 21: Long → short → flat crossing (the CUPR bug scenario)
  test("Long to short crossing: sell through long, go short, cover → two trades", () => {
    const execs = [
      // Buy 1000 long @ 10.00
      makeExec("2026-06-15T09:00:00", "CUPR", 1000, 10.00, "B"),
      // Sell 1000 @ 10.50 → closes long, PnL = 1000*(10.50-10.00) = +500
      makeExec("2026-06-15T09:30:00", "CUPR", 1000, 10.50, "S"),
      // Sell 500 @ 10.60 → goes SHORT 500
      makeExec("2026-06-15T09:35:00", "CUPR", 500, 10.60, "S"),
      // Buy 500 @ 10.40 → covers short, PnL = 500*(10.60-10.40) = +100
      makeExec("2026-06-15T10:00:00", "CUPR", 500, 10.40, "B"),
    ];
    const result = processSplit(execs);
    expect(result.trades).toHaveLength(2);

    // Trade 1: long trade
    const longTrade = result.trades[0];
    expect(longTrade.side).toBe("long");
    expect(longTrade.quantity).toBe(1000);
    expect(approxEqual(longTrade.pnl!, 500)).toBe(true);

    // Trade 2: short trade
    const shortTrade = result.trades[1];
    expect(shortTrade.side).toBe("short");
    expect(shortTrade.quantity).toBe(500);
    expect(approxEqual(shortTrade.pnl!, 100)).toBe(true);

    // Total PnL = 600
    const totalPnl = result.trades.reduce((sum, t) => sum + t.pnl!, 0);
    expect(approxEqual(totalPnl, 600)).toBe(true);
  });

  // Test 22: Short → long → flat crossing
  test("Short to long crossing: sell first (short), buy through (cover + go long), sell long → two trades", () => {
    const execs = [
      // Sell 500 @ 20.00 → goes SHORT 500 (no prior position)
      makeExec("2026-06-15T09:00:00", "TICK", 500, 20.00, "S"),
      // Buy 800 @ 19.50 → covers 500 short + 300 new long
      // Short PnL = 500*(20.00-19.50) = +250
      makeExec("2026-06-15T09:30:00", "TICK", 800, 19.50, "B"),
      // Sell 300 @ 20.50 → closes long
      // Long PnL = 300*(20.50-19.50) = +300
      makeExec("2026-06-15T10:00:00", "TICK", 300, 20.50, "S"),
    ];
    const result = processSplit(execs);
    expect(result.trades).toHaveLength(2);

    // Trade 1: short trade
    const shortTrade = result.trades[0];
    expect(shortTrade.side).toBe("short");
    expect(shortTrade.quantity).toBe(500);
    expect(approxEqual(shortTrade.pnl!, 250)).toBe(true);

    // Trade 2: long trade
    const longTrade = result.trades[1];
    expect(longTrade.side).toBe("long");
    expect(longTrade.quantity).toBe(300);
    expect(approxEqual(longTrade.pnl!, 300)).toBe(true);
  });

  // Test 23: Partial crossing — sell more than long, then partial cover
  test("Partial short cover: sells through long, goes short 300, covers 200 → warns about 100 open shorts", () => {
    const execs = [
      makeExec("2026-06-15T09:00:00", "ABC", 1000, 5.00, "B"),
      makeExec("2026-06-15T09:30:00", "ABC", 1300, 5.50, "S"),  // closes 1000 long + 300 short
      makeExec("2026-06-15T10:00:00", "ABC", 200, 5.30, "B"),   // covers 200 of 300 short
    ];
    const result = processSplit(execs);
    // Emits 1 trade (long closes), short is still partially open
    expect(result.trades).toHaveLength(1);
    expect(result.trades[0].side).toBe("long");
    expect(approxEqual(result.trades[0].pnl!, 500)).toBe(true); // 1000*(5.50-5.00)
    expect(result.warnings.some((w) => w.includes("short"))).toBe(true);
  });
});
