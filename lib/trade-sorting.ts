/** Sorts two ISO datetime strings as full datetime (date + time). */
export function sortDatetimeString(a: string, b: string): number {
	const tA = new Date(a).getTime();
	const tB = new Date(b).getTime();
	return tA < tB ? -1 : tA > tB ? 1 : 0;
}

/** Sorts price values that may be number or string as pure numbers. */
export function sortPrice(a: number | string, b: number | string): number {
	return Number(a) - Number(b);
}
