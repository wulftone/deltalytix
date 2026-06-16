import type { Trade } from "@/prisma/generated/prisma/browser";

export type GroupingMode = "time" | "instrument" | "account" | "creationDate";

export interface GroupedTrade extends Omit<Trade, "entryPrice" | "closePrice" | "side" | "tags" | "images"> {
  entryPrice: number | string;
  closePrice: number | string;
  side: string | null;
  tags: string[];
  images: string[];
  trades: GroupedTrade[];
}

export interface GroupingOptions {
  trades: Trade[];
  groupingMode: GroupingMode;
  groupingGranularity: number;
  groupTrades: boolean;
}

function roundDate(date: Date, granularity: number): Date {
  if (granularity === 0) return date;
  const rounded = new Date(date);
  rounded.setSeconds(Math.floor(date.getSeconds() / granularity) * granularity);
  rounded.setMilliseconds(0);
  return rounded;
}

function buildGroupKey(trade: Trade, groupingMode: GroupingMode, groupingGranularity: number): string {
  if (trade.groupId) return trade.groupId;

  const roundedEntry = roundDate(new Date(trade.entryDate), groupingGranularity);

  if (groupingMode === "instrument") return `instrument-${trade.instrument}`;
  if (groupingMode === "account") return `account-${trade.accountNumber}`;
  if (groupingMode === "creationDate") return `creationDate-${new Date(trade.createdAt).toDateString()}`;
  return `${trade.instrument}-${roundedEntry.toISOString()}`;
}

function tradeToGrouped(trade: Trade): GroupedTrade {
  return {
    ...trade,
    images: trade.images,
    trades: [],
  };
}

/** Post-process a group row: recompute aggregates from sub-trades. */
function aggregateGroup(group: GroupedTrade): void {
  if (group.trades.length === 0) return;

  const totalQty = group.trades.reduce((sum, t) => sum + (t.quantity || 0), 0);

  // Weighted average entry/close price
  if (totalQty > 0) {
    group.entryPrice = group.trades.reduce(
      (sum, t) => sum + (parseFloat(t.entryPrice as string) * (t.quantity || 0)),
      0,
    ) / totalQty;
    group.closePrice = group.trades.reduce(
      (sum, t) => sum + (parseFloat(t.closePrice as string) * (t.quantity || 0)),
      0,
    ) / totalQty;
  }

  // Earliest entry date across all sub-trades
  let earliestEntry = new Date(group.trades[0].entryDate);
  for (const t of group.trades) {
    const d = new Date(t.entryDate);
    if (d < earliestEntry) earliestEntry = d;
  }
  group.entryDate = earliestEntry.toISOString();

  // Latest close date
  let latestClose = new Date(group.trades[0].closeDate);
  for (const t of group.trades) {
    if (t.closeDate) {
      const d = new Date(t.closeDate);
      if (d > latestClose) latestClose = d;
    }
  }
  group.closeDate = latestClose.toISOString();

  // Keep the longest timeInPosition
  let maxTime = group.trades[0].timeInPosition || 0;
  for (const t of group.trades) {
    if ((t.timeInPosition || 0) > maxTime) maxTime = t.timeInPosition || 0;
  }
  group.timeInPosition = maxTime;

  // Side: "MIXED" if sub-trades have different sides
  const sides = new Set(group.trades.map((t) => t.side).filter(Boolean));
  group.side = sides.size > 1 ? "MIXED" : (group.trades[0].side ?? "");

  // Aggregate accountNumbers (deduplicate)
  const accounts = new Set(group.trades.map((t) => t.accountNumber).filter(Boolean));
  const accountsArr = Array.from(accounts);
  group.accountNumber = accountsArr.length > 1 ? accountsArr.join(":") : (accountsArr[0] ?? "");
}

export function groupTrades(options: GroupingOptions): GroupedTrade[] {
  const { trades, groupingMode, groupingGranularity, groupTrades } = options;

  if (!groupTrades) {
    return trades.map((trade) => ({
      ...tradeToGrouped(trade),
      trades: [],
    }));
  }

  const groups = new Map<string, GroupedTrade>();

  for (const trade of trades) {
    const key = buildGroupKey(trade, groupingMode, groupingGranularity);

    if (!groups.has(key)) {
      const roundedEntry = roundDate(new Date(trade.entryDate), groupingGranularity);
      groups.set(key, {
        ...tradeToGrouped(trade),
        entryDate: roundedEntry.toISOString(),
        entryId: null,
        closeId: null,
        id: "",
        videoUrl: null,
        userId: "",
        trades: [tradeToGrouped(trade)],
      });
    } else {
      const group = groups.get(key)!;
      group.trades.push(tradeToGrouped(trade));
      group.pnl += trade.pnl || 0;
      group.commission += trade.commission || 0;
      group.quantity += trade.quantity || 0;
    }
  }

  // Post-process: compute accurate aggregates from sub-trades
  for (const [, group] of groups) {
    aggregateGroup(group);
  }

  return Array.from(groups.values());
}
