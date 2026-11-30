import type { CutStyle } from './packing';
import type { Gift } from './pieces';
import type { Unit } from './units';

const KEY = 'wrap-planner:v1';

export interface Saved {
	unit: Unit;
	rollWidth: number | null;
	rollLength: number | null;
	overlap: number | null;
	style: CutStyle;
	classic: boolean;
	gridOn: boolean;
	gridSize: number | null;
	gifts: Gift[];
}

const number = (value: unknown) =>
	typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;

export function parseSaved(raw: unknown): Saved | null {
	if (!raw || typeof raw !== 'object') return null;
	const data = raw as Record<string, unknown>;
	if (data.unit !== 'in' && data.unit !== 'cm') return null;
	const gifts = Array.isArray(data.gifts) ? data.gifts : [];
	return {
		unit: data.unit,
		rollWidth: number(data.rollWidth),
		rollLength: number(data.rollLength) || null,
		overlap: number(data.overlap),
		style: data.style === 'strips' ? 'strips' : 'free',
		classic: data.classic !== false,
		gridOn: data.gridOn !== false,
		gridSize: number(data.gridSize) ?? (data.unit === 'in' ? 1 : 2.5),
		gifts: gifts
			.filter((gift): gift is Record<string, unknown> => !!gift && typeof gift === 'object')
			.filter((gift) => typeof gift.id === 'string')
			.map((gift) => ({
				id: gift.id as string,
				name: typeof gift.name === 'string' ? gift.name : '',
				length: number(gift.length),
				width: number(gift.width),
				height: number(gift.height),
				quantity: number(gift.quantity)
			}))
	};
}

export function loadSaved(): Saved | null {
	try {
		const text = localStorage.getItem(KEY);
		return text ? parseSaved(JSON.parse(text)) : null;
	} catch {
		return null;
	}
}

export function save(saved: Saved) {
	try {
		localStorage.setItem(KEY, JSON.stringify(saved));
	} catch {
		// Private browsing or a full quota: the plan still works, it just won't be remembered.
	}
}
