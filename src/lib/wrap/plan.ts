import { lowerBound, pack, type CutStyle, type PackItem, type Packing } from './packing';
import {
	giftDimensions,
	placementsFor,
	sheetsFor,
	type Axis,
	type Gift,
	type Placement
} from './pieces';
import { GRID, type Unit } from './units';

export interface Settings {
	unit: Unit;
	rollWidth: number | null;
	overlap: number | null;
	style: CutStyle;
	// The size of one square on the back of the paper, or null to cut to the unit.
	grid: number | null;
	// Only fold the box's two smallest faces, the way gifts are usually wrapped.
	classic?: boolean;
}

export interface PlanPiece {
	letter: string;
	key: string;
	giftId: string;
	giftName: string;
	copy: number;
	copies: number;
	x: number;
	y: number;
	across: number;
	along: number;
	around: number;
	ends: number;
	through: Axis;
	throughSize: number;
}

export interface CutColumn {
	width: number;
	pieces: PlanPiece[];
	scrap: number;
}

export interface CutStrip {
	number: number;
	start: number;
	length: number;
	columns: CutColumn[];
	scrapWidth: number;
}

export interface TooWide {
	giftId: string;
	giftName: string;
	needs: number;
	fitsOtherWay: boolean;
}

export interface Plan {
	style: CutStyle;
	step: number;
	width: number;
	length: number;
	pieces: PlanPiece[];
	strips: CutStrip[];
	paperArea: number;
	piecesArea: number;
	wasteArea: number;
	efficiency: number;
	lowerBound: number;
	tooWide: TooWide[];
	incomplete: string[];
}

export function giftLabel(gift: Gift, index: number): string {
	return gift.name.trim() || `Gift ${index + 1}`;
}

function letterFor(index: number): string {
	let label = '';
	let n = index;
	do {
		label = String.fromCharCode(65 + (n % 26)) + label;
		n = Math.floor(n / 26) - 1;
	} while (n >= 0);
	return label;
}

export function makePlan(gifts: Gift[], settings: Settings, iterations?: number): Plan | null {
	const width = settings.rollWidth;
	if (!width || width <= 0) return null;
	const overlap = Math.max(0, settings.overlap ?? 0);
	const step = settings.grid && settings.grid > 0 ? settings.grid : GRID[settings.unit];

	const items: PackItem[] = [];
	const info = new Map<string, { gift: Gift; name: string; copy: number; copies: number }>();
	const tooWide: TooWide[] = [];
	const incomplete: string[] = [];

	gifts.forEach((gift, index) => {
		const name = giftLabel(gift, index);
		const copies = Math.max(0, Math.floor(gift.quantity ?? 0));
		if (!giftDimensions(gift) || copies === 0) {
			incomplete.push(gift.id);
			return;
		}
		const sheets = sheetsFor(gift, overlap, step, settings.classic ?? false);
		const placements = placementsFor(sheets, width);
		if (placements.length === 0) {
			tooWide.push({
				giftId: gift.id,
				giftName: name,
				needs: Math.min(...sheets.map((sheet) => Math.min(sheet.around, sheet.ends))),
				fitsOtherWay:
					!!settings.classic && placementsFor(sheetsFor(gift, overlap, step), width).length > 0
			});
			return;
		}
		for (let copy = 1; copy <= copies; copy++) {
			const key = `${gift.id}:${copy}`;
			items.push({ key, placements });
			info.set(key, { gift, name, copy, copies });
		}
	});

	const packing: Packing = pack(width, items, { iterations, style: settings.style });

	const ordered = [...packing.pieces].sort((a, b) => a.y - b.y || a.x - b.x);
	const pieceByKey = new Map<string, PlanPiece>();
	ordered.forEach((placed, index) => {
		const { gift, name, copy, copies } = info.get(placed.key)!;
		const dims = giftDimensions(gift)!;
		const placement: Placement = placed.placement;
		pieceByKey.set(placed.key, {
			letter: letterFor(index),
			key: placed.key,
			giftId: gift.id,
			giftName: name,
			copy,
			copies,
			x: placed.x,
			y: placed.y,
			across: placement.across,
			along: placement.along,
			around: placement.sheet.around,
			ends: placement.sheet.ends,
			through: placement.sheet.through,
			throughSize: dims[placement.sheet.through]
		});
	});

	const strips: CutStrip[] = packing.shelves.map((shelf, index) => {
		const columns = shelf.columns.map((column) => {
			const pieces = column.pieces.map((p) => pieceByKey.get(p.key)!);
			const used = pieces.reduce((sum, piece) => sum + piece.along, 0);
			return { width: column.width, pieces, scrap: shelf.height - used };
		});
		const usedWidth = columns.reduce((sum, column) => sum + column.width, 0);
		return {
			number: index + 1,
			start: shelf.y,
			length: shelf.height,
			columns,
			scrapWidth: width - usedWidth
		};
	});

	const pieces = ordered.map((p) => pieceByKey.get(p.key)!);
	const seen = new Map<string, number>();
	for (const piece of pieces) {
		const copy = (seen.get(piece.giftId) ?? 0) + 1;
		seen.set(piece.giftId, copy);
		piece.copy = copy;
	}
	const piecesArea = pieces.reduce((sum, piece) => sum + piece.across * piece.along, 0);
	const paperArea = width * packing.length;

	return {
		style: packing.style,
		step,
		width,
		length: packing.length,
		pieces,
		strips,
		paperArea,
		piecesArea,
		wasteArea: paperArea - piecesArea,
		efficiency: paperArea > 0 ? piecesArea / paperArea : 0,
		lowerBound: items.length ? lowerBound(width, items) : 0,
		tooWide,
		incomplete
	};
}
