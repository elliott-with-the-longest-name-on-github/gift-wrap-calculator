import { formatArea, formatLength, formatLong, formatNumber, fraction, type Unit } from './units';

export interface Measure {
	suffix: string;
	length: (value: number) => string;
	number: (value: number) => string;
	long: (value: number) => string;
	area: (value: number) => string;
	real: (value: number) => string;
}

export function makeMeasure(unit: Unit, grid: number | null): Measure {
	if (!grid || grid <= 0) {
		return {
			suffix: unit,
			length: (value) => formatLength(value, unit),
			number: (value) => formatNumber(value, unit),
			long: (value) => formatLong(value, unit),
			area: (value) => formatArea(value, unit),
			real: (value) => formatLength(value, unit)
		};
	}
	const squares = (value: number) => {
		const count = fraction(value / grid);
		return `${count} ${count === '1' ? 'square' : 'squares'}`;
	};
	return {
		suffix: 'sq',
		length: squares,
		number: (value) => fraction(value / grid),
		long: (value) => `${squares(value)} (${formatLong(value, unit)})`,
		area: (value) => formatArea(value, unit),
		real: (value) => formatLength(value, unit)
	};
}
