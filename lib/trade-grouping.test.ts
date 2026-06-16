import { describe, expect, it } from "vitest";
import { groupTrades } from "./trade-grouping";
import type { Trade } from "@/prisma/generated/prisma/browser";

function makeTrade(overrides: Partial<Trade>): Trade {
  return {
    id: "id",
    accountNumber: "ACCT1234",
    quantity: 1,
    entryId: null,
    closeId: null,
    instrument: "ES",
    entryPrice: "4000",
    closePrice: "4100",
    entryDate: "2026-01-01T14:00:00.000Z",
    closeDate: "2026-01-01T15:00:00.000Z",
    pnl: 100,
    timeInPosition: 3600,
    userId: "user1",
    side: "long",
    commission: 5,
    createdAt: new Date("2026-01-01T14:00:00.000Z"),
    comment: null,
    tags: [],
    imageBase64: null,
    videoUrl: null,
    imageBase64Second: null,
    groupId: null,
    images: [],
    ...overrides,
  };
}

const baseOptions = {
  groupingGranularity: 0,
  groupTrades: true,
};

describe("groupTrades", () => {
  it("groups by instrument name", () => {
    const trades: Trade[] = [
      makeTrade({ instrument: "ES", entryDate: "2026-01-01T14:00:00.000Z" }),
      makeTrade({ instrument: "ES", entryDate: "2026-01-01T15:00:00.000Z" }),
      makeTrade({ instrument: "NQ", entryDate: "2026-01-01T14:30:00.000Z" }),
    ];

    const result = groupTrades({ trades, groupingMode: "instrument", ...baseOptions });

    expect(result).toHaveLength(2);
    const esGroup = result.find((g) => g.instrument === "ES");
    const nqGroup = result.find((g) => g.instrument === "NQ");
    expect(esGroup!.trades).toHaveLength(2);
    expect(nqGroup!.trades).toHaveLength(1);
  });

  it("parent shows weighted average entry/close price", () => {
    const trades: Trade[] = [
      makeTrade({ instrument: "ES", entryPrice: "4000", closePrice: "4050", quantity: 1 }),
      makeTrade({ instrument: "ES", entryPrice: "4100", closePrice: "4200", quantity: 3 }),
    ];

    const result = groupTrades({ trades, groupingMode: "instrument", ...baseOptions });
    const parent = result[0];

    // (4000*1 + 4100*3) / 4 = 16300/4 = 4075
    expect(parent.entryPrice as number).toBeCloseTo(4075);
    // (4050*1 + 4200*3) / 4 = 16650/4 = 4162.5
    expect(parent.closePrice as number).toBeCloseTo(4162.5);
  });

  it("parent shows MIXED side when trades differ", () => {
    const trades: Trade[] = [
      makeTrade({ instrument: "ES", side: "long" }),
      makeTrade({ instrument: "ES", side: "short" }),
    ];

    const result = groupTrades({ trades, groupingMode: "instrument", ...baseOptions });
    expect(result[0].side).toBe("MIXED");
  });

  it("parent preserves single side when all trades agree", () => {
    const trades: Trade[] = [
      makeTrade({ instrument: "ES", side: "long" }),
      makeTrade({ instrument: "ES", side: "long" }),
    ];

    const result = groupTrades({ trades, groupingMode: "instrument", ...baseOptions });
    expect(result[0].side).toBe("long");
  });

  it("parent entryDate is earliest in group", () => {
    const trades: Trade[] = [
      makeTrade({ instrument: "ES", entryDate: "2026-01-01T15:00:00.000Z" }),
      makeTrade({ instrument: "ES", entryDate: "2026-01-01T14:00:00.000Z" }),
    ];

    const result = groupTrades({ trades, groupingMode: "instrument", ...baseOptions });
    expect(result[0].entryDate).toBe("2026-01-01T14:00:00.000Z");
  });

  it("parent closeDate is latest in group", () => {
    const trades: Trade[] = [
      makeTrade({ instrument: "ES", closeDate: "2026-01-01T15:00:00.000Z" }),
      makeTrade({ instrument: "ES", closeDate: "2026-01-01T16:00:00.000Z" }),
    ];

    const result = groupTrades({ trades, groupingMode: "instrument", ...baseOptions });
    expect(result[0].closeDate).toBe("2026-01-01T16:00:00.000Z");
  });

  it("parent pnl is sum of sub-trades", () => {
    const trades: Trade[] = [
      makeTrade({ instrument: "ES", pnl: 100 }),
      makeTrade({ instrument: "ES", pnl: -50 }),
    ];

    const result = groupTrades({ trades, groupingMode: "instrument", ...baseOptions });
    expect(result[0].pnl).toBe(50);
  });

  it("parent commission is sum of sub-trades", () => {
    const trades: Trade[] = [
      makeTrade({ instrument: "ES", commission: 5 }),
      makeTrade({ instrument: "ES", commission: 3 }),
    ];

    const result = groupTrades({ trades, groupingMode: "instrument", ...baseOptions });
    expect(result[0].commission).toBe(8);
  });

  it("parent quantity is sum of sub-trades", () => {
    const trades: Trade[] = [
      makeTrade({ instrument: "ES", quantity: 1 }),
      makeTrade({ instrument: "ES", quantity: 3 }),
    ];

    const result = groupTrades({ trades, groupingMode: "instrument", ...baseOptions });
    expect(result[0].quantity).toBe(4);
  });

  it("single trade group passes through unchanged", () => {
    const trades: Trade[] = [
      makeTrade({ instrument: "ES", entryPrice: "4000", closePrice: "4100", side: "long", pnl: 100 }),
    ];

    const result = groupTrades({ trades, groupingMode: "instrument", ...baseOptions });
    expect(result).toHaveLength(1);
    const parent = result[0];
    expect(parent.trades).toHaveLength(1);
    expect(parent.pnl).toBe(100);
    expect(parent.side).toBe("long");
    expect(parent.instrument).toBe("ES");
  });

  it("grouping disabled returns flat rows", () => {
    const trades: Trade[] = [
      makeTrade({ instrument: "ES" }),
      makeTrade({ instrument: "ES" }),
    ];

    const result = groupTrades({ trades, groupingMode: "instrument", groupingGranularity: 0, groupTrades: false });
    expect(result).toHaveLength(2);
    result.forEach((row) => {
      expect(row.trades).toHaveLength(0);
    });
  });

  it("manual groupId overrides auto-grouping", () => {
    const trades: Trade[] = [
      makeTrade({ instrument: "ES", groupId: "manual-group-1" }),
      makeTrade({ instrument: "NQ", groupId: "manual-group-1" }),
    ];

    const result = groupTrades({ trades, groupingMode: "instrument", ...baseOptions });
    expect(result).toHaveLength(1);
    // Should be grouped together, so parent has two sub-trades with different instruments
    expect(result[0].trades).toHaveLength(2);
  });

  it("time grouping rounds by granularity", () => {
    const trades: Trade[] = [
      makeTrade({ instrument: "ES", entryDate: "2026-01-01T14:00:00.000Z" }),
      makeTrade({ instrument: "ES", entryDate: "2026-01-01T14:00:03.000Z" }),
    ];

    // granularity=5: both round to second 0 → same group
    const grouped = groupTrades({ trades, groupingMode: "time", groupingGranularity: 5, groupTrades: true });
    expect(grouped).toHaveLength(1);

    // granularity=1: each lands in its own second → two groups
    const separate = groupTrades({ trades, groupingMode: "time", groupingGranularity: 1, groupTrades: true });
    expect(separate).toHaveLength(2);
  });

  it("groups by account number", () => {
    const trades: Trade[] = [
      makeTrade({ accountNumber: "ACCT1", instrument: "ES" }),
      makeTrade({ accountNumber: "ACCT1", instrument: "NQ" }),
      makeTrade({ accountNumber: "ACCT2", instrument: "ES" }),
    ];

    const result = groupTrades({ trades, groupingMode: "account", ...baseOptions });
    expect(result).toHaveLength(2);
    const acct1 = result.find((g) => g.accountNumber.includes("ACCT1"));
    expect(acct1!.trades).toHaveLength(2);
  });

  it("groups by creation date", () => {
    const trades: Trade[] = [
      makeTrade({ createdAt: new Date("2026-01-01T10:00:00Z") }),
      makeTrade({ createdAt: new Date("2026-01-01T15:00:00Z") }),
      makeTrade({ createdAt: new Date("2026-01-02T10:00:00Z") }),
    ];

    const result = groupTrades({ trades, groupingMode: "creationDate", ...baseOptions });
    expect(result).toHaveLength(2);
    expect(result[0].trades).toHaveLength(2);
    expect(result[1].trades).toHaveLength(1);
  });

  it("parent side is MIXED for three different sides", () => {
    const trades: Trade[] = [
      makeTrade({ instrument: "ES", side: "long" }),
      makeTrade({ instrument: "ES", side: "short" }),
      makeTrade({ instrument: "ES", side: "long" }),
    ];

    const result = groupTrades({ trades, groupingMode: "instrument", ...baseOptions });
    expect(result[0].side).toBe("MIXED");
  });

  it("handles single trade with grouping disabled correctly", () => {
    const trades: Trade[] = [
      makeTrade({ instrument: "ES", side: "long", entryPrice: "4000", closePrice: "4100" }),
    ];

    const result = groupTrades({ trades, groupingMode: "instrument", groupingGranularity: 0, groupTrades: false });
    expect(result).toHaveLength(1);
    expect(result[0].side).toBe("long");
    expect(result[0].entryPrice).toBe("4000");
    expect(result[0].closePrice).toBe("4100");
  });
});
