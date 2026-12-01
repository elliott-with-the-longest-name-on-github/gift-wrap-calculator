<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import { Button } from '@ui-sdk/svelte/button';
	import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from '@ui-sdk/svelte/collapsible';
	import { Field, FieldDescription, FieldLabel } from '@ui-sdk/svelte/field';
	import { Switch, SwitchThumb } from '@ui-sdk/svelte/switch';
	import { Meter, MeterIndicator, MeterLabel, MeterTrack, MeterValue } from '@ui-sdk/svelte/meter';
	import {
		SegmentedControl,
		SegmentedControlIndicator,
		SegmentedControlItem
	} from '@ui-sdk/svelte/segmented-control';
	import CutDiagram from '#lib/components/CutDiagram.svelte';
	import CutSteps from '#lib/components/CutSteps.svelte';
	import GiftCard from '#lib/components/GiftCard.svelte';
	import MeasureField from '#lib/components/MeasureField.svelte';
	import { makeMeasure } from '#lib/wrap/measure.ts';
	import type { CutStyle } from '#lib/wrap/packing.ts';
	import type { Gift } from '#lib/wrap/pieces.ts';
	import { Planner } from '#lib/wrap/planner.svelte.ts';
	import { loadSaved, save } from '#lib/wrap/storage.ts';
	import {
		CM_PER_INCH,
		convert,
		formatLength,
		formatLong,
		GRID,
		type Unit
	} from '#lib/wrap/units.ts';

	const PALETTE = [
		'#f3b0b0',
		'#a9d8b4',
		'#f4d27f',
		'#b1cdee',
		'#d6bdf0',
		'#f6c09a',
		'#b5e3dd',
		'#efb6d3'
	];
	const DEFAULT_WIDTH: Record<Unit, number> = { in: 30, cm: 76 };
	const DEFAULT_OVERLAP: Record<Unit, number> = { in: 1, cm: 2.5 };
	const DEFAULT_GRID: Record<Unit, number> = { in: 1, cm: 2.5 };

	let unit = $state<Unit>('in');
	let rollWidth = $state<number | null>(DEFAULT_WIDTH.in);
	let rollLength = $state<number | null>(null);
	let overlap = $state<number | null>(DEFAULT_OVERLAP.in);
	let style = $state<CutStyle>('free');
	let classic = $state(true);
	let gridOn = $state(true);
	let gridSize = $state<number | null>(DEFAULT_GRID.in);
	let gifts = $state<Gift[]>([blankGift('gift-1')]);
	let loaded = $state(false);
	let nextId = 2;

	function blankGift(id: string): Gift {
		return { id, name: '', length: null, width: null, height: null, quantity: 1 };
	}

	const grid = $derived(gridOn && gridSize && gridSize > 0 ? gridSize : null);
	const measure = $derived(makeMeasure(unit, grid));
	const planner = new Planner();
	const plan = $derived(planner.plan);

	$effect(() => {
		const input = $state.snapshot({
			gifts,
			settings: { unit, rollWidth, overlap, style, grid, classic }
		});
		const timer = setTimeout(() => planner.request(input.gifts, input.settings), 120);
		return () => clearTimeout(timer);
	});

	$effect(() => () => planner.destroy());
	const colors = $derived(
		new Map(gifts.map((gift, index) => [gift.id, PALETTE[index % PALETTE.length]]))
	);
	const colorOf = (id: string) => colors.get(id) ?? PALETTE[0];

	const problems = $derived(
		new Map(
			(plan?.tooWide ?? []).map((item) => [
				item.giftId,
				item.fitsOtherWay
					? `Too big for a classic wrap on this roll: it needs ${measure.length(item.needs)} across. Turn off "Fold in only the short ends" under More options to fit it.`
					: `Too big for this roll: even its narrowest sheet needs ${measure.length(item.needs)} across.`
			])
		)
	);

	onMount(() => {
		const saved = loadSaved();
		if (saved) {
			unit = saved.unit;
			rollWidth = saved.rollWidth;
			rollLength = saved.rollLength;
			overlap = saved.overlap;
			style = saved.style;
			classic = saved.classic;
			gridOn = saved.gridOn;
			gridSize = saved.gridSize;
			gifts = saved.gifts.length ? saved.gifts : [blankGift('gift-1')];
			nextId = Math.max(1, ...gifts.map((gift) => Number(gift.id.split('-')[1]) || 0)) + 1;
		}
		loaded = true;
	});

	$effect(() => {
		const snapshot = {
			unit,
			rollWidth,
			rollLength,
			overlap,
			style,
			classic,
			gridOn,
			gridSize,
			gifts
		};
		if (loaded) save(snapshot);
	});

	function changeUnit(next: Unit | null) {
		if (!next || next === unit) return;
		const to = (value: number | null) => (value == null ? null : convert(value, unit, next));
		rollWidth = to(rollWidth);
		rollLength = to(rollLength);
		overlap = to(overlap);
		if (gridSize != null) {
			const exact = unit === 'in' ? gridSize * CM_PER_INCH : gridSize / CM_PER_INCH;
			gridSize = Math.round(exact * 1000) / 1000;
		}
		gifts = gifts.map((gift) => ({
			...gift,
			length: to(gift.length),
			width: to(gift.width),
			height: to(gift.height)
		}));
		unit = next;
	}

	const tabbedIn = new SvelteSet<string>();

	const isEmpty = (gift: Gift) =>
		!gift.name.trim() &&
		gift.length == null &&
		gift.width == null &&
		gift.height == null &&
		(gift.quantity == null || gift.quantity === 1);

	async function addGift(fromTab = false) {
		const gift = blankGift(`gift-${nextId++}`);
		gifts.push(gift);
		if (fromTab) tabbedIn.add(gift.id);
		await tick();
		const name = document.querySelector<HTMLInputElement>(
			`[aria-labelledby="${gift.id}-title"] input`
		);
		name?.focus({ preventScroll: true });
		// Keep Add gift in view so the list doesn't push it off the bottom of the screen.
		document.querySelector('.add-gift')?.scrollIntoView({ block: 'nearest' });
	}

	function tabPast(gift: Gift) {
		if (isEmpty(gift)) return false;
		void addGift(true);
		return true;
	}

	function leave(gift: Gift) {
		if (tabbedIn.has(gift.id) && isEmpty(gift) && gifts.length > 1) removeGift(gift.id);
	}

	async function escape(gift: Gift) {
		if (!isEmpty(gift) || gifts.length < 2) return;
		removeGift(gift.id);
		await tick();
		document.querySelector<HTMLElement>('.add-gift')?.focus();
	}

	function removeGift(id: string) {
		tabbedIn.delete(id);
		gifts = gifts.filter((gift) => gift.id !== id);
	}

	interface Removal {
		removed: { gift: Gift; index: number }[];
		added?: string;
	}

	let undoStack = $state<Removal[]>([]);
	let redoStack = $state<Removal[]>([]);

	function take(ids: string[]): Removal['removed'] {
		const taken = gifts
			.map((gift, index) => ({ gift: $state.snapshot(gift), index }))
			.filter((entry) => ids.includes(entry.gift.id));
		for (const { gift } of taken) removeGift(gift.id);
		return taken;
	}

	function put(entries: Removal['removed']) {
		for (const { gift, index } of [...entries].sort((a, b) => a.index - b.index)) {
			gifts.splice(Math.min(index, gifts.length), 0, gift);
		}
	}

	function record(removal: Removal) {
		undoStack.push(removal);
		redoStack = [];
	}

	async function deleteGift(gift: Gift) {
		record({ removed: take([gift.id]) });
		await tick();
		document.querySelector<HTMLElement>('.add-gift')?.focus();
	}

	const canReset = $derived(gifts.length > 1 || !isEmpty(gifts[0]));

	function reset() {
		const removed = take(gifts.map((gift) => gift.id));
		const fresh = blankGift(`gift-${nextId++}`);
		gifts.push(fresh);
		record({ removed, added: fresh.id });
	}

	function undo() {
		const removal = undoStack.pop();
		if (!removal) return false;
		const blank = gifts.find((gift) => gift.id === removal.added);
		if (blank && isEmpty(blank)) removeGift(blank.id);
		put(removal.removed);
		redoStack.push(removal);
		return true;
	}

	function redo() {
		const removal = redoStack.pop();
		if (!removal) return false;
		const removed = take(removal.removed.map((entry) => entry.gift.id));
		let added: string | undefined;
		if (removal.added || gifts.length === 0) {
			const fresh = blankGift(`gift-${nextId++}`);
			gifts.push(fresh);
			added = fresh.id;
		}
		undoStack.push({ removed, added });
		return true;
	}

	function onwindowkeydown(event: KeyboardEvent) {
		if (!(event.metaKey || event.ctrlKey) || event.altKey) return;
		const key = event.key.toLowerCase();
		const wantsRedo = (key === 'z' && event.shiftKey) || (key === 'y' && !event.shiftKey);
		const wantsUndo = key === 'z' && !event.shiftKey;
		if (!wantsRedo && !wantsUndo) return;
		const target = event.target as HTMLElement | null;
		if (target?.closest('input, textarea, select, [contenteditable]')) return;
		if (wantsRedo ? redo() : undo()) event.preventDefault();
	}

	const shortBy = $derived(plan && rollLength && rollLength > 0 ? plan.length - rollLength : null);

	const ready = $derived(plan && plan.pieces.length > 0);
</script>

<svelte:window onkeydown={onwindowkeydown} />

<svelte:head>
	<title>Wrap Planner · Gift wrap calculator</title>
	<meta
		name="description"
		content="Enter your gift boxes and roll width to get the cutting layout that wastes the least wrapping paper."
	/>
	<meta name="theme-color" content="#a32222" />
</svelte:head>

<main class="app">
	<header class="app-header">
		<h1>Wrap Planner</h1>
		<p>
			Measure your boxes and your roll, and get the cutting layout that leaves the least paper on
			the floor.
		</p>
	</header>

	<section class="card" aria-labelledby="roll-title">
		<h2 id="roll-title">Your roll</h2>
		<div class="roll-grid">
			<MeasureField
				label="Roll width"
				bind:value={rollWidth}
				suffix={unit}
				step={GRID[unit]}
				min={1}
			/>
			<MeasureField
				label="Paper left on the roll"
				bind:value={rollLength}
				suffix={unit}
				step={GRID[unit]}
				placeholder="Optional"
				description={rollLength
					? `That's ${formatLong(rollLength, unit)}.`
					: 'We will warn you if the plan needs more than this.'}
			/>
		</div>
		<div class="grid-group">
			<Field class="switch-field">
				<Switch bind:checked={gridOn}>
					<SwitchThumb />
				</Switch>
				<FieldLabel>Use the grid on your wrapping paper</FieldLabel>
				<FieldDescription>
					{gridOn
						? 'Sizes are rounded up to whole squares and shown in squares, so you can cut along the printed lines.'
						: `Sizes are shown in ${unit === 'in' ? 'inches' : 'centimeters'}. Turn this on if your paper has a grid printed on the back.`}
				</FieldDescription>
			</Field>
			{#if gridOn}
				<MeasureField
					label="Grid square size"
					bind:value={gridSize}
					suffix={unit}
					step={0.001}
					min={0.001}
					description="For accuracy, measure across 10 squares with a ruler and divide by 10."
				/>
			{/if}
		</div>
		<Field>
			<FieldLabel>Cutting</FieldLabel>
			<SegmentedControl bind:value={style} class="units">
				<SegmentedControlIndicator />
				<SegmentedControlItem value="free">Any layout</SegmentedControlItem>
				<SegmentedControlItem value="strips">Straight strips</SegmentedControlItem>
			</SegmentedControl>
			<FieldDescription>
				{style === 'free'
					? 'Pieces can sit anywhere, so cuts may stop partway across. Uses the least paper.'
					: 'Every cut goes all the way across a sheet. Easier to cut, may use a little more paper.'}
			</FieldDescription>
		</Field>
		<Collapsible class="allowances">
			<CollapsibleTrigger>More options</CollapsibleTrigger>
			<CollapsiblePanel hiddenUntilFound class="options">
				<MeasureField
					label="Overlap"
					bind:value={overlap}
					suffix={unit}
					step={GRID[unit]}
					description="Extra paper for the taped seam and for the folds at each end. {formatLength(
						DEFAULT_OVERLAP[unit],
						unit
					)} is a good amount."
				/>
				<Field class="switch-field">
					<Switch bind:checked={classic}>
						<SwitchThumb />
					</Switch>
					<FieldLabel>Fold in only the short ends</FieldLabel>
					<FieldDescription>
						This is how gifts are usually wrapped, where the initial wrap goes around the long axis
						of the gift and the smallest ends are where the tricky fold-ins go. Turn this off to
						save more paper at the cost of slightly more awkward-looking wrapping jobs where the
						fold-ins may be on one of the long sides.
					</FieldDescription>
				</Field>
				<Field>
					<FieldLabel>Units</FieldLabel>
					<SegmentedControl value={unit} onValueChange={changeUnit} class="units">
						<SegmentedControlIndicator />
						<SegmentedControlItem value="in">Inches</SegmentedControlItem>
						<SegmentedControlItem value="cm">Centimeters</SegmentedControlItem>
					</SegmentedControl>
				</Field>
			</CollapsiblePanel>
		</Collapsible>
	</section>

	<section class="gifts" aria-labelledby="gifts-title">
		<h2 id="gifts-title">Gifts</h2>
		<p class="hint">Measure each box's length, width and height. Any order is fine.</p>
		{#each gifts as gift, index (gift.id)}
			<GiftCard
				bind:gift={gifts[index]}
				{index}
				{unit}
				color={colorOf(gift.id)}
				problem={problems.get(gift.id)}
				canRemove={gifts.length > 1}
				onremove={() => deleteGift(gift)}
				ontabpast={index === gifts.length - 1 ? () => tabPast(gift) : undefined}
				onleave={() => leave(gift)}
				onescape={() => escape(gift)}
			/>
		{/each}
		<Button class="add-gift" data-variant="solid" onclick={() => addGift()}>Add gift</Button>
	</section>

	<section id="plan" class="plan" aria-labelledby="plan-title">
		<h2 id="plan-title">Cutting plan</h2>
		{#if !planner.ready}
			<p class="empty">Working out the best layout…</p>
		{:else if !plan}
			<p class="empty">Enter your roll width to see a plan.</p>
		{:else if !ready}
			<p class="empty">Add a gift's length, width and height to see where to cut.</p>
		{:else}
			{#if shortBy != null && shortBy > 0}
				<div class="shortfall" role="alert">
					<p class="shortfall-title">Not enough paper on this roll</p>
					<p>
						This plan needs {measure.long(plan.length)}, but you have {measure.long(rollLength!)} left:
						{measure.length(shortBy)} short.
						{style === 'strips'
							? 'Try switching Cutting to Any layout, or wrap one of the gifts with another roll.'
							: 'Wrap one of the gifts with another roll, or start a fresh one.'}
					</p>
				</div>
			{/if}
			<dl class="stats">
				<div>
					<dt>Roll needed</dt>
					<dd>{measure.long(plan.length)}</dd>
				</div>
				<div>
					<dt>Pieces</dt>
					<dd>{plan.pieces.length}</dd>
				</div>
				<div>
					<dt>Scrap</dt>
					<dd>{measure.area(plan.wasteArea)}</dd>
				</div>
				{#if shortBy != null && shortBy <= 0}
					<div class="stats-wide">
						<dt>Left on roll after cutting</dt>
						<dd>{measure.long(-shortBy)}</dd>
					</div>
				{/if}
			</dl>
			<Meter value={Math.round(plan.efficiency * 100)} class="efficiency">
				<MeterLabel>Paper that ends up on gifts</MeterLabel>
				<MeterValue />
				<MeterTrack>
					<MeterIndicator />
				</MeterTrack>
			</Meter>
			{#if plan.length - plan.lowerBound > plan.step / 2}
				<p class="hint">
					No layout could use less than {measure.long(plan.lowerBound)} of this roll, so this plan is
					within {measure.length(plan.length - plan.lowerBound)} of perfect.
				</p>
			{:else}
				<p class="hint">This is as little paper as these gifts can possibly use.</p>
			{/if}
			<CutDiagram {plan} {measure} {grid} {colorOf} />
			<h3 class="section-subtitle">Where to cut</h3>
			<CutSteps {plan} {measure} {colorOf} />
		{/if}
	</section>
</main>

<nav class="summary-bar" aria-label="Gift list actions">
	<div class="summary-group">
		<Button
			aria-label="Undo"
			title="Undo (Ctrl+Z)"
			disabled={undoStack.length === 0}
			onclick={() => undo()}
		>
			<svg viewBox="0 0 24 24" aria-hidden="true">
				<path d="M9 14 4 9l5-5" />
				<path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
			</svg>
		</Button>
		<Button
			aria-label="Redo"
			title="Redo (Ctrl+Shift+Z)"
			disabled={redoStack.length === 0}
			onclick={() => redo()}
		>
			<svg viewBox="0 0 24 24" aria-hidden="true">
				<path d="m15 14 5-5-5-5" />
				<path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13" />
			</svg>
		</Button>
	</div>
	<div class="summary-group">
		<Button
			disabled={!canReset}
			data-agent-confirm="Removes every gift from the list"
			onclick={reset}
		>
			Reset
		</Button>
		<a href="#plan">See plan</a>
	</div>
</nav>
