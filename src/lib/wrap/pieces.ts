import { snapUp } from './units';

export type Axis = 'length' | 'width' | 'height';

export interface Gift {
	id: string;
	name: string;
	length: number | null;
	width: number | null;
	height: number | null;
	quantity: number | null;
}

export interface Sheet {
	around: number;
	ends: number;
	through: Axis;
}

export interface Placement {
	sheet: Sheet;
	across: number;
	along: number;
}

const AXES: Axis[] = ['length', 'width', 'height'];

export function giftDimensions(gift: Gift): Record<Axis, number> | null {
	const { length, width, height } = gift;
	if (!length || !width || !height || length <= 0 || width <= 0 || height <= 0) return null;
	return { length, width, height };
}

// Paper circles the box once plus a seam overlap; each end's flaps only need to
// reach halfway across the end face's shorter side, so `ends` adds min(y, z).
// The classic wrap folds the two smallest faces, so the longest side runs through.
export function sheetsFor(gift: Gift, overlap: number, step: number, classic = false): Sheet[] {
	const dims = giftDimensions(gift);
	if (!dims) return [];
	const longest = Math.max(...AXES.map((axis) => dims[axis]));
	const sheets: Sheet[] = [];
	for (const through of AXES) {
		if (classic && dims[through] < longest) continue;
		const [y, z] = AXES.filter((axis) => axis !== through).map((axis) => dims[axis]);
		const sheet: Sheet = {
			around: snapUp(2 * (y + z) + overlap, step),
			ends: snapUp(dims[through] + Math.min(y, z) + overlap, step),
			through
		};
		const duplicate = sheets.some(
			(other) => other.around === sheet.around && other.ends === sheet.ends
		);
		if (!duplicate) sheets.push(sheet);
	}
	return sheets;
}

export function placementsFor(sheets: Sheet[], rollWidth: number): Placement[] {
	const placements: Placement[] = [];
	for (const sheet of sheets) {
		const rotations: [number, number][] = [
			[sheet.around, sheet.ends],
			[sheet.ends, sheet.around]
		];
		for (const [across, along] of rotations) {
			if (across > rollWidth + 1e-9) continue;
			if (placements.some((p) => p.across === across && p.along === along)) continue;
			placements.push({ sheet, across, along });
		}
	}
	return placements;
}
