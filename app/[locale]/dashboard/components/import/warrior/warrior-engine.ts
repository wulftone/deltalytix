export type GroupMode = "normal" | "merge" | "split" | "fifo";

/** Shape of a trade output by the engine — compatible with Partial<Trade> for createTradeWithDefaults */
export interface PartialTrade {
  instrument: string;
  quantity: number;
  entryPrice: string;
  closePrice: string;
  entryDate: string;
  closeDate: string;
  pnl: number;
  timeInPosition: number;
  side: string;
  comment?: string;
}

export interface Execution {
  date: Date;
  ticker: string;
  quantity: number;
  price: number;
  side: "buy" | "sell";
}

export interface ProcessResult {
  trades: PartialTrade[];
  warnings: string[];
}

// ─── Parsing ───────────────────────────────────────────────────────────

export function parseExecutionRow(row: string[]): Execution | null {
  if (!row || row.length < 6) return null;

  const dateStr = row[0]?.trim();
  const timeStr = row[1]?.trim();
  const ticker = row[2]?.trim();
  const qtyStr = row[3]?.trim();
  const priceStr = row[4]?.trim();
  const sideStr = row[5]?.trim().toUpperCase();

  if (!dateStr || !timeStr || !ticker || !qtyStr || !priceStr || !sideStr) return null;

  const dateParts = dateStr.split("/");
  if (dateParts.length !== 3) return null;

  const month = parseInt(dateParts[0], 10);
  const day = parseInt(dateParts[1], 10);
  let year = parseInt(dateParts[2], 10);
  if (year < 100) year += 2000;

  if (month < 1 || month > 12 || day < 1 || day > 31 || isNaN(year)) return null;

  const timeParts = timeStr.split(":");
  if (timeParts.length !== 3) return null;

  const hours = parseInt(timeParts[0], 10);
  const minutes = parseInt(timeParts[1], 10);
  const seconds = parseInt(timeParts[2], 10);
  if (isNaN(hours) || isNaN(minutes) || isNaN(seconds)) return null;

  const date = new Date(year, month - 1, day, hours, minutes, seconds);
  if (isNaN(date.getTime())) return null;

  const quantity = parseInt(qtyStr, 10);
  const price = parseFloat(priceStr);
  if (isNaN(quantity) || isNaN(price) || quantity <= 0 || price <= 0) return null;

  if (sideStr !== "B" && sideStr !== "S") return null;

  return { date, ticker, quantity, price, side: sideStr === "B" ? "buy" : "sell" };
}

// ─── Running average position (handles long → short crossings) ────────

interface AvgPosition {
  longQty: number;
  longCost: number;

  shortQty: number;
  shortCost: number;

  realizedPnl: number;

  // Total shares that flowed through each side during this trade lifecycle
  longQtyTotal: number;
  shortQtyTotal: number;

  firstEntryDate: Date | null;
  firstEntryPrice: number | null;
  lastExitDate: Date | null;
  lastExitPrice: number | null;
  totalBuyQty: number;
  totalSellQty: number;
  entryCount: number;
  exitCount: number;
}

function createAvgPosition(): AvgPosition {
  return {
    longQty: 0,
    longCost: 0,
    shortQty: 0,
    shortCost: 0,
    realizedPnl: 0,
    longQtyTotal: 0,
    shortQtyTotal: 0,
    firstEntryDate: null,
    firstEntryPrice: null,
    lastExitDate: null,
    lastExitPrice: null,
    totalBuyQty: 0,
    totalSellQty: 0,
    entryCount: 0,
    exitCount: 0,
  };
}

function resetPosState(pos: AvgPosition) {
  pos.realizedPnl = 0;
  pos.totalBuyQty = 0;
  pos.totalSellQty = 0;
  pos.entryCount = 0;
  pos.exitCount = 0;
  pos.longQtyTotal = 0;
  pos.shortQtyTotal = 0;
  pos.firstEntryDate = null;
  pos.firstEntryPrice = null;
}

function makeTradeFromAvg(ticker: string, pos: AvgPosition, pnl: number, side: "long" | "short"): PartialTrade {
  const entryDate = pos.firstEntryDate!;
  const closeDate = pos.lastExitDate!;
  const timeInPosition = Math.max(0, (closeDate.getTime() - entryDate.getTime()) / 1000);

  const totalQty = Math.max(pos.longQtyTotal, pos.shortQtyTotal);

  return {
    instrument: ticker,
    quantity: totalQty,
    entryPrice: pos.firstEntryPrice!.toFixed(2),
    closePrice: pos.lastExitPrice!.toFixed(2),
    entryDate: entryDate.toISOString(),
    closeDate: closeDate.toISOString(),
    pnl: Math.round(pnl * 100) / 100,
    timeInPosition,
    side: side === "short" ? "short" : "long",
    comment: `Warrior: ${pos.entryCount} entry orders, ${pos.exitCount} exit orders`,
  };
}

/**
 * Process executions using Warrior's running average cost method.
 * Handles crossing from long to short and vice versa.
 */
function processWithAvgCost(ticker: string, execs: Execution[]): { trades: PartialTrade[]; warnings: string[] } {
  const trades: PartialTrade[] = [];
  const warnings: string[] = [];
  const pos = createAvgPosition();

  for (const exec of execs) {
    if (!pos.firstEntryDate) {
      pos.firstEntryDate = exec.date;
      pos.firstEntryPrice = exec.price;
    }
    pos.lastExitDate = exec.date;
    pos.lastExitPrice = exec.price;

    if (exec.side === "buy") {
      pos.totalBuyQty += exec.quantity;
      pos.entryCount++;

      if (pos.shortQty > 0) {
        // Covering short position
        const coverQty = Math.min(exec.quantity, pos.shortQty);
        const avgShortPrice = pos.shortCost / pos.shortQty;
        pos.realizedPnl += coverQty * (avgShortPrice - exec.price);

        pos.shortCost -= coverQty * avgShortPrice;
        pos.shortQty -= coverQty;

        const remaining = exec.quantity - coverQty;

        // If short is fully closed, check if we should emit a trade
        if (pos.shortQty === 0 && pos.totalSellQty > 0) {
          const shortTradePnl = pos.realizedPnl;
          trades.push(makeTradeFromAvg(ticker, pos, shortTradePnl, "short"));
          resetPosState(pos);
          pos.firstEntryDate = exec.date;
          pos.firstEntryPrice = exec.price;
        }

        if (remaining > 0) {
          pos.longCost += remaining * exec.price;
          pos.longQty += remaining;
          pos.longQtyTotal += remaining;
        }
      } else {
        // Adding to long position
        pos.longCost += exec.quantity * exec.price;
        pos.longQty += exec.quantity;
        pos.longQtyTotal += exec.quantity;
      }
    } else {
      pos.totalSellQty += exec.quantity;
      pos.exitCount++;

      if (pos.longQty > 0) {
        // Selling long position
        const sellQty = Math.min(exec.quantity, pos.longQty);
        const avgLongPrice = pos.longCost / pos.longQty;
        pos.realizedPnl += sellQty * (exec.price - avgLongPrice);

        pos.longCost -= sellQty * avgLongPrice;
        pos.longQty -= sellQty;

        const remaining = exec.quantity - sellQty;

        if (pos.longQty === 0) {
          if (remaining > 0) {
            // Crossing into short — emit long trade at the crossover point
            trades.push(makeTradeFromAvg(ticker, pos, pos.realizedPnl, "long"));
            resetPosState(pos);
            pos.firstEntryDate = exec.date;
            pos.firstEntryPrice = exec.price;
            pos.shortQty = remaining;
            pos.shortCost = remaining * exec.price;
            pos.shortQtyTotal = remaining;
          } else {
            // Just flat — emit trade
            trades.push(makeTradeFromAvg(ticker, pos, pos.realizedPnl, "long"));
            resetPosState(pos);
          }
        }
      } else {
        // Adding to short position (or new short)
        pos.shortCost += exec.quantity * exec.price;
        pos.shortQty += exec.quantity;
        pos.shortQtyTotal += exec.quantity;
      }
    }
  }

  // Handle remaining open positions
  if (pos.longQty > 0) {
    warnings.push(`${ticker}: ${pos.longQty} shares still open at end of file`);
  } else if (pos.shortQty > 0) {
    warnings.push(`${ticker}: ${pos.shortQty} short shares still open at end of file`);
  }

  return { trades, warnings };
}

// ─── Split mode: avg-cost, emits trades when position goes flat ────────

export function processSplit(execs: Execution[]): ProcessResult {
  if (execs.length === 0) return { trades: [], warnings: [] };
  return processWithAvgCost(execs[0].ticker, execs);
}

// ─── Normal mode: split + merge on short gap ──────────────────────────

export function processNormal(execs: Execution[]): ProcessResult {
  const splitResult = processSplit(execs);
  const { trades, warnings } = splitResult;

  if (trades.length <= 1) return { trades, warnings };

  const merged: PartialTrade[] = [];
  let current = { ...trades[0] };

  for (let i = 1; i < trades.length; i++) {
    const next = trades[i];
    const currentClose = new Date(current.closeDate!).getTime();
    const nextEntry = new Date(next.entryDate!).getTime();
    const gapSeconds = (nextEntry - currentClose) / 1000;

    if (gapSeconds < 300 && next.instrument === current.instrument) {
      current.quantity = (current.quantity ?? 0) + (next.quantity ?? 0);
      current.pnl = (current.pnl ?? 0) + (next.pnl ?? 0);
      current.timeInPosition = (current.timeInPosition ?? 0) + (next.timeInPosition ?? 0);
      current.closeDate = next.closeDate;
      current.closePrice = next.closePrice;
      const baseComment = (current.comment ?? "").replace(/ \+ merged \(.*\)/g, "");
      current.comment = `${baseComment} + merged (${(next.quantity ?? 0)} shares)`;
    } else {
      merged.push(current);
      current = { ...next };
    }
  }
  merged.push(current);

  return { trades: merged, warnings };
}

// ─── Merge mode: one aggregated trade per ticker ───────────────────────

export function processMerge(execs: Execution[]): ProcessResult {
  if (execs.length === 0) return { trades: [], warnings: [] };
  const { trades, warnings } = processWithAvgCost(execs[0].ticker, execs);

  // Merge all trades for this ticker into one
  if (trades.length === 0) return { trades, warnings };

  const merged = { ...trades[0] };
  for (let i = 1; i < trades.length; i++) {
    merged.quantity += trades[i].quantity;
    merged.pnl += trades[i].pnl;
    merged.timeInPosition += trades[i].timeInPosition;
    merged.closeDate = trades[i].closeDate;
    merged.closePrice = trades[i].closePrice;
  }
  merged.pnl = Math.round(merged.pnl * 100) / 100;
  merged.comment = `Warrior merge: ${trades.length} sub-trades`;

  return { trades: [merged], warnings };
}

// ─── FIFO mode (each lot-match is a trade) ─────────────────────────────

export function processFifoMode(execs: Execution[]): ProcessResult {
  const trades: PartialTrade[] = [];
  const warnings: string[] = [];

  interface FifoLot {
    price: number;
    quantity: number;
    entryDate: Date;
  }

  let longLots: FifoLot[] = [];
  let shortLots: FifoLot[] = [];

  for (const exec of execs) {
    if (exec.side === "buy") {
      if (shortLots.length > 0) {
        // Cover short lots (FIFO)
        let remaining = exec.quantity;
        for (let i = 0; i < shortLots.length && remaining > 0; i++) {
          const lot = shortLots[i];
          const fillQty = Math.min(remaining, lot.quantity);
          const pnl = fillQty * (lot.price - exec.price);
          const timeInPosition = Math.max(0, (exec.date.getTime() - lot.entryDate.getTime()) / 1000);

          trades.push({
            instrument: exec.ticker,
            quantity: fillQty,
            entryPrice: lot.price.toString(),
            closePrice: exec.price.toString(),
            entryDate: lot.entryDate.toISOString(),
            closeDate: exec.date.toISOString(),
            pnl: Math.round(pnl * 100) / 100,
            timeInPosition,
            side: "short",
            comment: `Warrior FIFO: ${fillQty} shares covered from short lot @ ${lot.price}`,
          });

          lot.quantity -= fillQty;
          remaining -= fillQty;
        }
        shortLots = shortLots.filter((lot) => lot.quantity > 0);

        if (remaining > 0) {
          longLots.push({ price: exec.price, quantity: remaining, entryDate: exec.date });
        }
      } else {
        longLots.push({ price: exec.price, quantity: exec.quantity, entryDate: exec.date });
      }
    } else {
      if (longLots.length > 0) {
        // Sell long lots (FIFO)
        let remaining = exec.quantity;
        for (let i = 0; i < longLots.length && remaining > 0; i++) {
          const lot = longLots[i];
          const fillQty = Math.min(remaining, lot.quantity);
          const pnl = fillQty * (exec.price - lot.price);
          const timeInPosition = Math.max(0, (exec.date.getTime() - lot.entryDate.getTime()) / 1000);

          trades.push({
            instrument: exec.ticker,
            quantity: fillQty,
            entryPrice: lot.price.toString(),
            closePrice: exec.price.toString(),
            entryDate: lot.entryDate.toISOString(),
            closeDate: exec.date.toISOString(),
            pnl: Math.round(pnl * 100) / 100,
            timeInPosition,
            side: "long",
            comment: `Warrior FIFO: ${fillQty} shares from lot @ ${lot.price}`,
          });

          lot.quantity -= fillQty;
          remaining -= fillQty;
        }
        longLots = longLots.filter((lot) => lot.quantity > 0);

        if (remaining > 0) {
          shortLots.push({ price: exec.price, quantity: remaining, entryDate: exec.date });
        }
      } else {
        shortLots.push({ price: exec.price, quantity: exec.quantity, entryDate: exec.date });
      }
    }
  }

  const totalLongOpen = longLots.reduce((sum, lot) => sum + lot.quantity, 0);
  const totalShortOpen = shortLots.reduce((sum, lot) => sum + lot.quantity, 0);
  if (totalLongOpen > 0) {
    warnings.push(`${execs[0]?.ticker ?? "?"}: ${totalLongOpen} long shares still open at end of file`);
  }
  if (totalShortOpen > 0) {
    warnings.push(`${execs[0]?.ticker ?? "?"}: ${totalShortOpen} short shares still open at end of file`);
  }

  return { trades, warnings };
}

// ─── Public API ────────────────────────────────────────────────────────

export function processExecutions(csvData: string[][], groupMode: GroupMode): ProcessResult {
  const allExecutions: Execution[] = [];
  for (const row of csvData) {
    const exec = parseExecutionRow(row);
    if (exec) allExecutions.push(exec);
  }

  if (allExecutions.length === 0) {
    return { trades: [], warnings: ["No valid executions found in CSV data"] };
  }

  allExecutions.sort((a, b) => a.date.getTime() - b.date.getTime());

  const tickerGroups = new Map<string, Execution[]>();
  for (const exec of allExecutions) {
    if (!tickerGroups.has(exec.ticker)) tickerGroups.set(exec.ticker, []);
    tickerGroups.get(exec.ticker)!.push(exec);
  }

  const trades: PartialTrade[] = [];
  const warnings: string[] = [];

  for (const [, execs] of tickerGroups) {
    let result: ProcessResult;
    switch (groupMode) {
      case "split": result = processSplit(execs); break;
      case "normal": result = processNormal(execs); break;
      case "merge": result = processMerge(execs); break;
      case "fifo": result = processFifoMode(execs); break;
      default: result = processSplit(execs);
    }
    trades.push(...result.trades);
    warnings.push(...result.warnings);
  }

  trades.sort((a, b) => new Date(a.entryDate!).getTime() - new Date(b.entryDate!).getTime());

  return { trades, warnings };
}
