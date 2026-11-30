import { describe, expect, it } from 'vitest';
import { lowerBound, pack, type PackItem, type Packing } from './packing';
import { placementsFor, sheetsFor, type Gift } from './pieces';
import { makeMeasure } from './measure';
import { makePlan, type Settings } from './plan';
import { convert, formatLength, formatLong, snapUp } from './units';

const STRIPS: Settings = { unit: 'in', rollWidth: 30, overlap: 1, style: 'strips', grid: null };

function gift(id: string, length: number, width: number, height: number, quantity = 1): Gift {
	return { id, name: id, length, width, height, quantity };
}

function expectValid(packing: Packing, count: number) {
	expect(packing.pieces).toHaveLength(count);
	for (const piece of packing.pieces) {
		const { across, along } = piece.placement;
		expect(piece.x).toBeGreaterThanOrEqual(0);
		expect(piece.y).toBeGreaterThanOrEqual(0);
		expect(piece.x + across).toBeLessThanOrEqual(packing.width + 1e-9);
		expect(piece.y + along).toBeLessThanOrEqual(packing.length + 1e-9);
	}
	for (let i = 0; i < packing.pieces.length; i++) {
		for (let j = i + 1; j < packing.pieces.length; j++) {
			const a = packing.pieces[i];
			const b = packing.pieces[j];
			const apart =
				a.x + a.placement.across <= b.x + 1e-9 ||
				b.x + b.placement.across <= a.x + 1e-9 ||
				a.y + a.placement.along <= b.y + 1e-9 ||
				b.y + b.placement.along <= a.y + 1e-9;
			expect(apart, `${a.key} overlaps ${b.key}`).toBe(true);
		}
	}
}

function items(gifts: Gift[], width: number, overlap = 1): PackItem[] {
	return gifts.flatMap((g) =>
		Array.from({ length: g.quantity ?? 1 }, (_, copy) => ({
			key: `${g.id}:${copy}`,
			placements: placementsFor(sheetsFor(g, overlap, 0.25), width)
		}))
	);
}

describe('sheetsFor', () => {
	it('gives one sheet per axis the box can run along', () => {
		const sheets = sheetsFor(gift('shirt', 12, 8, 3), 1, 0.25);
		expect(sheets).toEqual([
			{ around: 23, ends: 16, through: 'length' },
			{ around: 31, ends: 12, through: 'width' },
			{ around: 41, ends: 12, through: 'height' }
		]);
	});

	it('drops duplicates for a cube and rounds up to the cutting grid', () => {
		const sheets = sheetsFor(gift('cube', 5.1, 5.1, 5.1), 0, 0.25);
		expect(sheets).toHaveLength(1);
		expect(sheets[0]).toMatchObject({ around: 20.5, ends: 10.25 });
	});

	it('returns nothing for a box with a missing side', () => {
		expect(sheetsFor({ ...gift('x', 1, 1, 1), height: null }, 1, 0.25)).toEqual([]);
	});
});

describe('placementsFor', () => {
	it('keeps only rotations that fit across the roll', () => {
		const placements = placementsFor(sheetsFor(gift('shirt', 12, 8, 3), 1, 0.25), 20);
		expect(placements.map((p) => [p.across, p.along])).toEqual([
			[16, 23],
			[12, 31],
			[12, 41]
		]);
	});
});

describe('pack', () => {
	it('puts two half-width pieces side by side', () => {
		const square: PackItem['placements'] = [
			{ sheet: { around: 15, ends: 10, through: 'length' }, across: 15, along: 10 }
		];
		const packing = pack(30, [
			{ key: 'a', placements: square },
			{ key: 'b', placements: square }
		]);
		expectValid(packing, 2);
		expect(packing.length).toBe(10);
	});

	it('stacks short pieces inside a strip cut for a long one', () => {
		const tall = {
			sheet: { around: 20, ends: 30, through: 'length' as const },
			across: 20,
			along: 30
		};
		const short = {
			sheet: { around: 10, ends: 15, through: 'length' as const },
			across: 10,
			along: 15
		};
		const packing = pack(30, [
			{ key: 'tall', placements: [tall] },
			{ key: 's1', placements: [short] },
			{ key: 's2', placements: [short] }
		]);
		expectValid(packing, 3);
		expect(packing.length).toBe(30);
	});

	it('is deterministic for the same input', () => {
		const input = items([gift('a', 12, 8, 3, 2), gift('b', 6, 6, 6), gift('c', 18, 14, 4)], 30);
		expect(pack(30, input)).toEqual(pack(30, input));
	});

	it('packs a holiday pile validly and close to the lower bound', () => {
		const pile = [
			gift('shirt', 15, 10, 2, 3),
			gift('shoes', 13, 8, 5),
			gift('book', 9, 6, 1.5, 4),
			gift('mug', 5, 5, 5, 2),
			gift('board game', 16, 16, 3),
			gift('jewelry', 3, 3, 2, 3)
		];
		const input = items(pile, 30);
		const packing = pack(30, input);
		expectValid(packing, input.length);
		const bound = lowerBound(30, input);
		expect(packing.length).toBeGreaterThanOrEqual(bound - 1e-9);
		expect(packing.length / bound).toBeLessThan(1.3);
	});

	it('beats simply cutting each piece off the roll one after another', () => {
		const input = items([gift('book', 9, 6, 1.5, 6)], 30);
		const naive = input.reduce(
			(sum, item) => sum + Math.min(...item.placements.map((p) => p.along)),
			0
		);
		expect(naive).toBe(51);
		// Two strips of three 8½ × 22 and 11½ × 16 pieces side by side.
		expect(pack(30, input).length).toBe(44);
	});
});

describe('makePlan', () => {
	it('reports waste, cut strips and lettered pieces', () => {
		const plan = makePlan([gift('Shirt', 12, 8, 3, 2)], STRIPS)!;
		expect(plan.pieces.map((p) => p.letter)).toEqual(['A', 'B']);
		expect(plan.pieces.every((p) => p.giftName === 'Shirt' && p.copies === 2)).toBe(true);
		expect(plan.wasteArea).toBeCloseTo(plan.paperArea - plan.piecesArea);
		expect(plan.efficiency).toBeGreaterThan(0.7);
		const cut = plan.strips.flatMap((s) => s.columns.flatMap((c) => c.pieces));
		expect(cut).toHaveLength(2);
		expect(plan.strips.reduce((sum, s) => sum + s.length, 0)).toBe(plan.length);
	});

	it('flags a box that is too big for the roll and skips unfinished ones', () => {
		const plan = makePlan(
			[
				gift('Bike', 60, 40, 10),
				{ ...gift('Draft', 1, 1, 1), length: null },
				gift('Book', 9, 6, 1)
			],
			STRIPS
		)!;
		expect(plan.tooWide).toEqual([
			{ giftId: 'Bike', giftName: 'Bike', needs: 51, fitsOtherWay: false }
		]);
		expect(plan.incomplete).toEqual(['Draft']);
		expect(plan.pieces).toHaveLength(1);
	});

	it('names unnamed gifts by their position', () => {
		const plan = makePlan([{ ...gift('x', 9, 6, 1), name: ' ' }], {
			...STRIPS
		})!;
		expect(plan.pieces[0].giftName).toBe('Gift 1');
	});

	it('needs a roll width', () => {
		expect(makePlan([gift('a', 1, 1, 1)], { ...STRIPS, rollWidth: null })).toBeNull();
	});
});

describe('units', () => {
	it('formats inches as quarter fractions and long lengths in feet', () => {
		expect(formatLength(24.75, 'in')).toBe('24¾ in');
		expect(formatLength(0.5, 'in')).toBe('½ in');
		expect(formatLong(75.5, 'in')).toBe('6 ft 3½ in');
		expect(formatLong(36, 'in')).toBe('3 ft');
		expect(formatLong(190, 'cm')).toBe('1.9 m');
	});

	it('snaps up to the cutting grid and converts between units', () => {
		expect(snapUp(10.01, 0.25)).toBe(10.25);
		expect(snapUp(10.25, 0.25)).toBe(10.25);
		expect(convert(30, 'in', 'cm')).toBe(76);
		expect(convert(76, 'cm', 'in')).toBe(30);
	});
});

describe('free layouts', () => {
	const fixed = (key: string, across: number, along: number): PackItem => ({
		key,
		placements: [{ sheet: { around: across, ends: along, through: 'length' }, across, along }]
	});

	it('packs a pinwheel that straight strips cannot', () => {
		const pinwheel = [
			fixed('a', 20, 10),
			fixed('b', 10, 20),
			fixed('c', 10, 20),
			fixed('d', 20, 10),
			fixed('e', 10, 10)
		];
		const strips = pack(30, pinwheel, { style: 'strips' });
		const free = pack(30, pinwheel, { style: 'free' });
		expectValid(free, 5);
		expect(strips.length).toBeGreaterThan(30);
		expect(free.length).toBe(30);
		expect(free.style).toBe('free');
	});

	it('is never worse than strips, and keeps strips when they tie', () => {
		const piles = [
			[gift('shirt', 15, 10, 2, 3), gift('shoes', 13, 8, 5), gift('book', 9, 6, 1.5, 4)],
			[gift('mug', 5, 5, 5, 2), gift('board game', 16, 16, 3), gift('jewelry', 3, 3, 2, 3)],
			[gift('book', 9, 6, 1.5, 6)]
		];
		for (const pile of piles) {
			const input = items(pile, 30);
			const strips = pack(30, input, { style: 'strips' });
			const free = pack(30, input, { style: 'free' });
			expectValid(free, input.length);
			expect(free.length).toBeLessThanOrEqual(strips.length);
			if (free.length === strips.length) expect(free.style).toBe('strips');
		}
	});
});

describe('paper grid', () => {
	it('rounds every sheet up to whole grid squares', () => {
		const plan = makePlan([gift('Shirt', 12, 8, 3)], { ...STRIPS, grid: 0.9 })!;
		expect(plan.step).toBe(0.9);
		for (const piece of [...plan.pieces]) {
			expect(piece.around / 0.9).toBeCloseTo(Math.round(piece.around / 0.9));
			expect(piece.ends / 0.9).toBeCloseTo(Math.round(piece.ends / 0.9));
			expect(piece.around).toBeGreaterThanOrEqual(23);
		}
	});

	it('shows lengths in squares and keeps real units for the total', () => {
		const measure = makeMeasure('in', 0.5);
		expect(measure.length(12)).toBe('24 squares');
		expect(measure.length(0.5)).toBe('1 square');
		expect(measure.number(12.25)).toBe('24½');
		expect(measure.long(36)).toBe('72 squares (3 ft)');
		expect(makeMeasure('cm', null).length(30.5)).toBe('30.5 cm');
	});
});

describe('classic wrap', () => {
	it('only runs the longest side through, so the folds land on the smallest faces', () => {
		const sheets = sheetsFor(gift('shoes', 13, 8, 5), 1, 0.25, true);
		expect(sheets).toEqual([{ around: 27, ends: 19, through: 'length' }]);
		expect(sheetsFor(gift('flat', 8, 13, 5), 1, 0.25, true)[0].through).toBe('width');
	});

	it('treats tied longest sides as the same wrap', () => {
		expect(sheetsFor(gift('square', 12, 12, 3), 1, 0.25, true)).toEqual([
			{ around: 31, ends: 16, through: 'length' }
		]);
	});

	it('wraps every shoe box the classic way', () => {
		const plan = makePlan([gift('Shoe box', 13, 8, 5, 4)], { ...STRIPS, classic: true })!;
		expect(plan.pieces).toHaveLength(4);
		expect(plan.pieces.every((p) => p.through === 'length' && p.around === 27)).toBe(true);
	});

	it('says when a box only fits the roll without the classic wrap', () => {
		const plan = makePlan([gift('Frame', 30, 14, 2)], { ...STRIPS, classic: true })!;
		expect(plan.tooWide).toEqual([
			{ giftId: 'Frame', giftName: 'Frame', needs: 33, fitsOtherWay: true }
		]);
		expect(makePlan([gift('Frame', 30, 14, 2)], STRIPS)!.tooWide).toEqual([]);
	});
});
