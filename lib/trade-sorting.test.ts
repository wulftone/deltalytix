import { describe, expect, it } from "vitest";
import { sortDatetimeString, sortPrice } from "./trade-sorting";

describe("sortDatetimeString", () => {
	it("09:30 on Jan 16 sorts after 14:00 on Jan 15 (full datetime)", () => {
		expect(sortDatetimeString("2026-01-15T14:00:00.000Z", "2026-01-16T09:30:00.000Z")).toBe(-1);
	});

	it("14:00 on same day sorts after 09:00", () => {
		expect(sortDatetimeString("2026-01-15T09:00:00.000Z", "2026-01-15T14:00:00.000Z")).toBe(-1);
	});

	it("same datetime returns 0", () => {
		expect(sortDatetimeString("2026-01-15T14:00:00.000Z", "2026-01-15T14:00:00.000Z")).toBe(0);
	});

	it("different months: Feb sorts after Jan regardless of day", () => {
		expect(sortDatetimeString("2026-01-31T23:59:00.000Z", "2026-02-01T00:01:00.000Z")).toBe(-1);
	});

	it("reversed order returns positive", () => {
		expect(sortDatetimeString("2026-01-16T09:30:00.000Z", "2026-01-15T14:00:00.000Z")).toBe(1);
	});
});

describe("sortPrice", () => {
	it('string "4000" vs number 4000 returns 0', () => {
		expect(sortPrice("4000", 4000)).toBe(0);
	});

	it('"10.5" > "2.1" numerically (not alphabetically)', () => {
		expect(sortPrice("2.1", "10.5")).toBeLessThan(0);
	});

	it("grouped number 4075 vs string \"4100\" returns negative", () => {
		expect(sortPrice(4075, "4100")).toBeLessThan(0);
	});

	it("zero price", () => {
		expect(sortPrice(0, "1")).toBeLessThan(0);
	});
});
