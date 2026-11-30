export type Unit = 'in' | 'cm';

export const CM_PER_INCH = 2.54;

export const GRID: Record<Unit, number> = { in: 0.25, cm: 0.5 };

export function snapUp(value: number, step: number): number {
	return Math.ceil(value / step - 1e-9) * step;
}

export function snapNearest(value: number, unit: Unit): number {
	const grid = GRID[unit];
	return Math.round(value / grid) * grid;
}

export function convert(value: number, from: Unit, to: Unit): number {
	if (from === to) return value;
	const raw = from === 'in' ? value * CM_PER_INCH : value / CM_PER_INCH;
	return snapNearest(raw, to);
}

const FRACTIONS: Record<number, string> = { 0: '', 1: '¼', 2: '½', 3: '¾' };

export function fraction(value: number): string {
	const quarters = Math.round(value * 4);
	const whole = Math.floor(quarters / 4);
	const fraction = FRACTIONS[quarters % 4];
	if (whole === 0 && fraction) return fraction;
	return `${whole}${fraction}`;
}

function centimeters(value: number): string {
	return (Math.round(value * 10) / 10).toLocaleString('en-US', { maximumFractionDigits: 1 });
}

export function formatLength(value: number, unit: Unit): string {
	return unit === 'in' ? `${fraction(value)} in` : `${centimeters(value)} cm`;
}

export function formatNumber(value: number, unit: Unit): string {
	return unit === 'in' ? fraction(value) : centimeters(value);
}

export function formatLong(value: number, unit: Unit): string {
	if (unit === 'in') {
		if (value < 12) return formatLength(value, unit);
		const quarters = Math.round(value * 4);
		const feet = Math.floor(quarters / 48);
		const rest = (quarters - feet * 48) / 4;
		return rest === 0 ? `${feet} ft` : `${feet} ft ${fraction(rest)} in`;
	}
	if (value < 100) return formatLength(value, unit);
	return `${(Math.round(value) / 100).toLocaleString('en-US', { maximumFractionDigits: 2 })} m`;
}

export function formatArea(value: number, unit: Unit): string {
	if (unit === 'in') {
		const feet = value / 144;
		return `${feet.toLocaleString('en-US', { maximumFractionDigits: 1 })} sq ft`;
	}
	const meters = value / 10_000;
	return `${meters.toLocaleString('en-US', { maximumFractionDigits: 2 })} m²`;
}
