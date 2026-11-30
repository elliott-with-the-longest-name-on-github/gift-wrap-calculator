<script lang="ts">
	import type { Measure } from '#lib/wrap/measure.ts';
	import type { Plan } from '#lib/wrap/plan.ts';

	interface Props {
		plan: Plan;
		measure: Measure;
		grid: number | null;
		colorOf: (giftId: string) => string;
	}

	let { plan, measure, grid, colorOf }: Props = $props();

	const scale = $derived(plan.width);
	const pad = $derived(scale * 0.02);
	const stroke = $derived(scale * 0.004);
	const description = $derived(
		`Roll ${measure.length(plan.width)} wide, ${measure.long(plan.length)} long, cut into ${plural(plan.pieces.length, 'piece')} across ${plural(plan.strips.length, 'strip')}.`
	);

	const gridLines = $derived.by(() => {
		if (!grid || plan.width / grid > 120 || plan.length / grid > 400) return null;
		const across = Array.from({ length: Math.floor(plan.width / grid) }, (_, i) => (i + 1) * grid);
		const along = Array.from({ length: Math.floor(plan.length / grid) }, (_, i) => (i + 1) * grid);
		return { across, along };
	});

	function plural(count: number, word: string) {
		return `${count} ${word}${count === 1 ? '' : 's'}`;
	}

	function letterSize(across: number, along: number) {
		return Math.min(across, along, scale * 0.4) * 0.38;
	}
</script>

<figure class="diagram">
	<p class="diagram-start" aria-hidden="true">Start of the roll ↓</p>
	<svg
		viewBox="{-pad} {-pad} {plan.width + pad * 2} {plan.length + pad * 2}"
		role="img"
		aria-label={description}
	>
		<defs>
			<pattern
				id="scrap"
				patternUnits="userSpaceOnUse"
				width={scale * 0.03}
				height={scale * 0.03}
				patternTransform="rotate(45)"
			>
				<line
					x1="0"
					y1="0"
					x2="0"
					y2={scale * 0.03}
					class="diagram-hatch"
					stroke-width={stroke * 2}
				/>
			</pattern>
		</defs>

		<rect
			x="0"
			y="0"
			width={plan.width}
			height={plan.length}
			class="diagram-roll"
			fill="url(#scrap)"
			stroke-width={stroke * 2}
		/>

		{#each plan.pieces as piece (piece.key)}
			{const size = letterSize(piece.across, piece.along)}
			<g class="diagram-piece">
				<rect
					x={piece.x}
					y={piece.y}
					width={piece.across}
					height={piece.along}
					fill={colorOf(piece.giftId)}
					stroke-width={stroke * 2}
				/>
				<text
					x={piece.x + piece.across / 2}
					y={piece.y + piece.along / 2}
					font-size={size}
					class="diagram-letter"
				>
					{piece.letter}
				</text>
				<text
					x={piece.x + piece.across / 2}
					y={piece.y + piece.along / 2 + size * 0.85}
					font-size={size * 0.32}
					class="diagram-size"
				>
					{measure.number(piece.across)} × {measure.number(piece.along)}
				</text>
			</g>
		{/each}

		{#if gridLines}
			<g class="diagram-grid" stroke-width={stroke}>
				{#each gridLines.across as x (x)}
					<line x1={x} x2={x} y1="0" y2={plan.length} />
				{/each}
				{#each gridLines.along as y (y)}
					<line x1="0" x2={plan.width} y1={y} y2={y} />
				{/each}
			</g>
		{/if}

		{#each plan.strips.slice(1) as strip (strip.number)}
			<line
				x1={-pad}
				x2={plan.width + pad}
				y1={strip.start}
				y2={strip.start}
				class="diagram-cut"
				stroke-width={stroke * 2}
				stroke-dasharray="{scale * 0.02} {scale * 0.015}"
			/>
		{/each}
	</svg>
	<figcaption>
		<span>Pieces left to right as you face the roll</span>
		<span class="diagram-legend">
			<span class="diagram-legend-scrap" aria-hidden="true"></span> Scrap
		</span>
	</figcaption>
</figure>
