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

interface Lot {
  price: number;
  quantity: number;
}

interface ActivePosition {
  ticker: string;
  lots: Lot[];
  openQuantity: number;
  totalBuyQuantity: number;
  firstEntryDate: Date;
  firstEntryPrice: number;
  lastExitDate: Date | null;
  lastExitPrice: number | null;
  realizedPnl: number;
  entryCount: number;
  exitCount: number;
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

// ─── Position helpers ──────────────────────────────────────────────────

function createPosition(exec: Execution): ActivePosition {
  return {
    ticker: exec.ticker,
    lots: [{ price: exec.price, quantity: exec.quantity }],
    openQuantity: exec.quantity,
    totalBuyQuantity: exec.quantity,
    firstEntryDate: exec.date,
    firstEntryPrice: exec.price,
    lastExitDate: null,
    lastExitPrice: null,
    realizedPnl: 0,
    entryCount: 1,
    exitCount: 0,
  };
}

function applySell(pos: ActivePosition, exec: Execution): number {
  let remaining = exec.quantity;
  pos.exitCount++;

  for (let i = 0; i < pos.lots.length && remaining > 0; i++) {
    const lot = pos.lots[i];
    const fillQty = Math.min(remaining, lot.quantity);
    pos.realizedPnl += fillQty * (exec.price - lot.price);
    lot.quantity -= fillQty;
    remaining -= fillQty;
  }

  pos.lots = pos.lots.filter((lot) => lot.quantity > 0);
  pos.openQuantity -= exec.quantity;
  pos.lastExitDate = exec.date;
  pos.lastExitPrice = exec.price;
  return pos.openQuantity;
}

function positionToTrade(pos: ActivePosition): PartialTrade {
  const entryDate = pos.firstEntryDate;
  const closeDate = pos.lastExitDate || pos.firstEntryDate;
  const timeInPosition = Math.max(0, (closeDate.getTime() - entryDate.getTime()) / 1000);

  return {
    instrument: pos.ticker,
    quantity: pos.totalBuyQuantity,
    entryPrice: pos.firstEntryPrice.toString(),
    closePrice: (pos.lastExitPrice ?? 0).toString(),
    entryDate: entryDate.toISOString(),
    closeDate: closeDate.toISOString(),
    pnl: pos.realizedPnl,
    timeInPosition,
    side: "long",
    comment: `Warrior: ${pos.entryCount} entry orders, ${pos.exitCount} exit orders`,
  };
}

// ─── Split mode ────────────────────────────────────────────────────────

export function processSplit(execs: Execution[]): ProcessResult {
  const trades: PartialTrade[] = [];
  const warnings: string[] = [];
  let pos: ActivePosition | null = null;

  for (const exec of execs) {
    if (exec.side === "buy") {
      if (!pos || pos.openQuantity === 0) {
        if (pos && pos.entryCount > 0 && pos.exitCount > 0) {
          trades.push(positionToTrade(pos));
        }
        pos = createPosition(exec);
      } else {
        pos.lots.push({ price: exec.price, quantity: exec.quantity });
        pos.openQuantity += exec.quantity;
        pos.totalBuyQuantity += exec.quantity;
        pos.entryCount++;
      }
    } else {
      if (!pos) {
        warnings.push(`${exec.ticker}: Orphan sell ${exec.quantity} @ ${exec.price}`);
        continue;
      }
      const openQty = applySell(pos, exec);
      if (openQty === 0) {
        trades.push(positionToTrade(pos));
        pos = null;
      }
    }
  }

  if (pos && pos.openQuantity > 0) {
    warnings.push(`${pos.ticker}: ${pos.openQuantity} shares still open at end of file`);
  }

  return { trades, warnings };
}

// ─── Normal mode (split + merge on short gap) ──────────────────────────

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

// ─── Merge mode ────────────────────────────────────────────────────────

export function processMerge(execs: Execution[]): ProcessResult {
  const trades: PartialTrade[] = [];
  const warnings: string[] = [];
  let pos: ActivePosition | null = null;

  for (const exec of execs) {
    if (!pos) {
      pos = createPosition(exec);
      continue;
    }

    if (exec.side === "buy") {
      pos.lots.push({ price: exec.price, quantity: exec.quantity });
      pos.openQuantity += exec.quantity;
      pos.totalBuyQuantity += exec.quantity;
      pos.entryCount++;
    } else {
      const openQty = applySell(pos, exec);
      if (openQty === 0) {
        pos.lots = [];
        pos.openQuantity = 0;
      }
    }
  }

  if (pos) {
    if (pos.openQuantity > 0) {
      warnings.push(`${pos.ticker}: ${pos.openQuantity} shares still open at end of file`);
    }
    if (pos.entryCount > 0 && pos.exitCount > 0) {
      trades.push(positionToTrade(pos));
    }
  }

  return { trades, warnings };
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

  let lots: FifoLot[] = [];

  for (const exec of execs) {
    if (exec.side === "buy") {
      lots.push({ price: exec.price, quantity: exec.quantity, entryDate: exec.date });
    } else {
      let remaining = exec.quantity;

      for (let i = 0; i < lots.length && remaining > 0; i++) {
        const lot = lots[i];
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
          pnl,
          timeInPosition,
          side: "long",
          comment: `Warrior FIFO: ${fillQty} shares from lot @ ${lot.price}`,
        });

        lot.quantity -= fillQty;
        remaining -= fillQty;
      }

      lots = lots.filter((lot) => lot.quantity > 0);
    }
  }

  const totalOpenQty = lots.reduce((sum, lot) => sum + lot.quantity, 0);
  if (totalOpenQty > 0) {
    warnings.push(`${execs[0]?.ticker ?? "?"}: ${totalOpenQty} shares still open at end of file`);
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
