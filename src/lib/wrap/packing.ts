import type { Placement } from './pieces';

export interface PackItem {
	key: string;
	placements: Placement[];
}

export interface PlacedPiece {
	key: string;
	placement: Placement;
	x: number;
	y: number;
}

export interface Column {
	x: number;
	width: number;
	pieces: PlacedPiece[];
}

export interface Shelf {
	y: number;
	height: number;
	columns: Column[];
}

export type CutStyle = 'strips' | 'free';

export interface Packing {
	width: number;
	length: number;
	style: CutStyle;
	shelves: Shelf[];
	pieces: PlacedPiece[];
}

interface Spot {
	index: number;
	x: number;
	y: number;
}

interface Decoded {
	cost: number;
	shelves?: WorkShelf[];
	spots?: Spot[];
}

interface Rect {
	x: number;
	y: number;
	w: number;
	h: number;
}

interface WorkColumn {
	width: number;
	used: number;
	items: number[];
}

interface WorkShelf {
	height: number;
	usedWidth: number;
	columns: WorkColumn[];
}

const EPSILON = 1e-9;

// Strip, then column, then piece: three rounds of straight cuts, which is what
// someone can actually do with scissors on a roll.
function decodeStrips(
	width: number,
	items: PackItem[],
	order: number[],
	choice: number[]
): Decoded {
	const shelves: WorkShelf[] = [];
	for (const index of order) {
		const { across, along } = items[index].placements[choice[index]];
		let best: { shelf: WorkShelf; column?: WorkColumn; score: number } | undefined;
		for (const shelf of shelves) {
			if (along > shelf.height + EPSILON) continue;
			for (const column of shelf.columns) {
				if (across > column.width + EPSILON) continue;
				if (column.used + along > shelf.height + EPSILON) continue;
				const score = (column.width - across) * along;
				if (!best || score < best.score - EPSILON) best = { shelf, column, score };
			}
			if (shelf.usedWidth + across <= width + EPSILON) {
				const score = (shelf.height - along) * across;
				if (!best || score < best.score - EPSILON) best = { shelf, score };
			}
		}
		if (best?.column) {
			best.column.used += along;
			best.column.items.push(index);
		} else if (best) {
			best.shelf.usedWidth += across;
			best.shelf.columns.push({ width: across, used: along, items: [index] });
		} else {
			shelves.push({
				height: along,
				usedWidth: across,
				columns: [{ width: across, used: along, items: [index] }]
			});
		}
	}
	return { cost: stripCost(shelves), shelves };
}

function stripCost(shelves: WorkShelf[]): number {
	let length = 0;
	let cuts = 0;
	for (const shelf of shelves) {
		length += shelf.height;
		cuts += shelf.columns.length;
		for (const column of shelf.columns) cuts += column.items.length;
	}
	return length + cuts * 1e-4;
}

const contains = (a: Rect, b: Rect) =>
	b.x >= a.x - EPSILON &&
	b.y >= a.y - EPSILON &&
	b.x + b.w <= a.x + a.w + EPSILON &&
	b.y + b.h <= a.y + a.h + EPSILON;

// Any arrangement of rectangles, kept as the maximal free rectangles left on the
// roll (MaxRects). Each piece goes where its far edge sits closest to the roll end.
function decodeFree(width: number, items: PackItem[], order: number[], choice: number[]): Decoded {
	let free: Rect[] = [{ x: 0, y: 0, w: width, h: Number.MAX_SAFE_INTEGER }];
	const spots: Spot[] = [];
	let length = 0;
	let compact = 0;
	for (const index of order) {
		const { across: w, along: h } = items[index].placements[choice[index]];
		let best: { x: number; y: number; end: number } | undefined;
		for (const r of free) {
			if (w > r.w + EPSILON || h > r.h + EPSILON) continue;
			const end = r.y + h;
			if (!best || end < best.end - EPSILON || (end < best.end + EPSILON && r.x < best.x)) {
				best = { x: r.x, y: r.y, end };
			}
		}
		const piece = { x: best!.x, y: best!.y, w, h };
		spots.push({ index, x: piece.x, y: piece.y });
		length = Math.max(length, best!.end);
		compact += best!.end;

		const next: Rect[] = [];
		for (const r of free) {
			const apart =
				piece.x >= r.x + r.w - EPSILON ||
				piece.x + piece.w <= r.x + EPSILON ||
				piece.y >= r.y + r.h - EPSILON ||
				piece.y + piece.h <= r.y + EPSILON;
			if (apart) {
				next.push(r);
				continue;
			}
			if (piece.x > r.x + EPSILON) next.push({ x: r.x, y: r.y, w: piece.x - r.x, h: r.h });
			if (piece.x + piece.w < r.x + r.w - EPSILON) {
				next.push({ x: piece.x + piece.w, y: r.y, w: r.x + r.w - piece.x - piece.w, h: r.h });
			}
			if (piece.y > r.y + EPSILON) next.push({ x: r.x, y: r.y, w: r.w, h: piece.y - r.y });
			if (piece.y + piece.h < r.y + r.h - EPSILON) {
				next.push({ x: r.x, y: piece.y + piece.h, w: r.w, h: r.y + r.h - piece.y - piece.h });
			}
		}
		free = next.filter(
			(r, i) =>
				!next.some((other, j) => j !== i && contains(other, r) && (!contains(r, other) || j < i))
		);
	}
	return { cost: length + compact * 1e-6, spots };
}

function mulberry32(seed: number) {
	let state = seed >>> 0;
	return () => {
		state = (state + 0x6d2b79f5) >>> 0;
		let t = state;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

function hashSeed(width: number, items: PackItem[]): number {
	let hash = 2166136261;
	const text = `${width}|${items.map((item) => item.placements.map((p) => `${p.across}x${p.along}`).join(',')).join(';')}`;
	for (let i = 0; i < text.length; i++) {
		hash ^= text.charCodeAt(i);
		hash = Math.imul(hash, 16777619);
	}
	return hash >>> 0;
}

function initialCandidates(items: PackItem[]): { order: number[]; choice: number[] }[] {
	const policies: ((p: Placement) => number)[] = [
		(p) => p.across * p.along * 1e6 - p.across,
		(p) => p.across * p.along * 1e6 - p.along,
		(p) => p.along,
		(p) => -p.across
	];
	return policies.map((rank) => {
		const choice = items.map((item) => {
			let bestIndex = 0;
			item.placements.forEach((placement, index) => {
				if (rank(placement) < rank(item.placements[bestIndex])) bestIndex = index;
			});
			return bestIndex;
		});
		const order = items
			.map((_, index) => index)
			.sort((a, b) => {
				const pa = items[a].placements[choice[a]];
				const pb = items[b].placements[choice[b]];
				return pb.along - pa.along || pb.across - pa.across;
			});
		return { order, choice };
	});
}

export interface PackOptions {
	style?: CutStyle;
	iterations?: number;
	seed?: number;
}

export function pack(width: number, items: PackItem[], options: PackOptions = {}): Packing {
	const style = options.style ?? 'strips';
	if (items.length === 0) return { width, length: 0, style, shelves: [], pieces: [] };
	if (style === 'free') {
		// A strip layout is also a free one, and much easier to cut, so it wins ties.
		const strips = search(width, items, decodeStrips, options);
		// Each free-form decode costs far more, so it gets a smaller budget.
		const iterations = options.iterations ?? Math.min(12_000, 3_000 + items.length * 500);
		const free = search(width, items, decodeFree, { ...options, iterations });
		return free.length < strips.length - EPSILON ? free : strips;
	}
	return search(width, items, decodeStrips, options);
}

type Decoder = typeof decodeStrips;

function search(width: number, items: PackItem[], decode: Decoder, options: PackOptions): Packing {
	if (items.some((item) => item.placements.length === 0)) {
		throw new Error('Every item needs at least one placement that fits the roll.');
	}

	let best = { order: [] as number[], choice: [] as number[], cost: Infinity };
	for (const candidate of initialCandidates(items)) {
		const value = decode(width, items, candidate.order, candidate.choice).cost;
		if (value < best.cost) best = { ...candidate, cost: value };
	}

	const iterations = options.iterations ?? Math.min(60_000, 4_000 + items.length * 2_000);
	const random = mulberry32(options.seed ?? hashSeed(width, items));
	let order = [...best.order];
	let choice = [...best.choice];
	let current = best.cost;
	const startTemperature = Math.max(current * 0.05, EPSILON);

	for (let step = 0; step < iterations; step++) {
		const temperature = startTemperature * (1 - step / iterations) + EPSILON;
		const nextOrder = [...order];
		const nextChoice = [...choice];
		const move = random();
		if (move < 0.45 && items.length > 1) {
			const a = Math.floor(random() * items.length);
			const b = Math.floor(random() * items.length);
			[nextOrder[a], nextOrder[b]] = [nextOrder[b], nextOrder[a]];
		} else if (move < 0.65 && items.length > 1) {
			const from = Math.floor(random() * items.length);
			const to = Math.floor(random() * items.length);
			const [moved] = nextOrder.splice(from, 1);
			nextOrder.splice(to, 0, moved);
		} else {
			const index = Math.floor(random() * items.length);
			const count = items[index].placements.length;
			if (count < 2) continue;
			nextChoice[index] = (nextChoice[index] + 1 + Math.floor(random() * (count - 1))) % count;
		}
		const value = decode(width, items, nextOrder, nextChoice).cost;
		if (value < current || random() < Math.exp((current - value) / temperature)) {
			order = nextOrder;
			choice = nextChoice;
			current = value;
			if (value < best.cost - EPSILON) best = { order, choice, cost: value };
		}
	}

	const result = decode(width, items, best.order, best.choice);
	if (result.spots) return buildFree(width, items, result.spots, best.choice);
	return buildStrips(width, items, result.shelves!, best.choice);
}

function buildFree(width: number, items: PackItem[], spots: Spot[], choice: number[]): Packing {
	const pieces = spots.map(({ index, x, y }) => ({
		key: items[index].key,
		placement: items[index].placements[choice[index]],
		x,
		y
	}));
	const length = Math.max(0, ...pieces.map((p) => p.y + p.placement.along));
	return { width, length, style: 'free', shelves: [], pieces };
}

function buildStrips(
	width: number,
	items: PackItem[],
	work: WorkShelf[],
	choice: number[]
): Packing {
	const shelves: Shelf[] = [];
	const pieces: PlacedPiece[] = [];
	let y = 0;
	for (const shelf of work) {
		let x = 0;
		const columns: Column[] = [];
		for (const column of shelf.columns) {
			let offset = 0;
			const placed = column.items.map((index) => {
				const placement = items[index].placements[choice[index]];
				const piece: PlacedPiece = { key: items[index].key, placement, x, y: y + offset };
				offset += placement.along;
				return piece;
			});
			pieces.push(...placed);
			columns.push({ x, width: column.width, pieces: placed });
			x += column.width;
		}
		shelves.push({ y, height: shelf.height, columns });
		y += shelf.height;
	}
	return { width, length: y, style: 'strips', shelves, pieces };
}

export function lowerBound(width: number, items: PackItem[]): number {
	let area = 0;
	let tallest = 0;
	for (const item of items) {
		area += Math.min(...item.placements.map((p) => p.across * p.along));
		tallest = Math.max(tallest, Math.min(...item.placements.map((p) => p.along)));
	}
	return Math.max(area / width, tallest);
}
