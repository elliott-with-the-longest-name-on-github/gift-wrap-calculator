<script lang="ts">
	import type { Measure } from '#lib/wrap/measure.ts';
	import type { CutColumn, CutStrip, Plan, PlanPiece } from '#lib/wrap/plan.ts';

	interface Props {
		plan: Plan;
		measure: Measure;
		colorOf: (giftId: string) => string;
	}

	let { plan, measure, colorOf }: Props = $props();

	const len = (value: number) => measure.length(value);

	function position(piece: PlanPiece) {
		if (piece.x === 0 && piece.y === 0) return 'Start from the top-left corner of the sheet.';
		if (piece.y === 0) return `Start on the top edge, ${len(piece.x)} in from the left.`;
		if (piece.x === 0) return `Start on the left edge, ${len(piece.y)} down from the top.`;
		return `Start ${len(piece.y)} down from the top and ${len(piece.x)} in from the left.`;
	}

	function pieceName(piece: PlanPiece) {
		return piece.copies > 1
			? `${piece.giftName} (${piece.copy} of ${piece.copies})`
			: piece.giftName;
	}

	function isWhole(column: CutColumn, strip: CutStrip) {
		const [only] = column.pieces;
		return (
			column.pieces.length === 1 && only.along === strip.length && only.across === column.width
		);
	}

	function columnText(column: CutColumn, strip: CutStrip) {
		if (isWhole(column, strip)) return `piece ${column.pieces[0].letter}`;
		return `a strip ${len(column.width)} wide for ${column.pieces.map((p) => p.letter).join(' and ')}`;
	}

	function splitText(column: CutColumn) {
		const parts = column.pieces.map((p) => {
			const trim = column.width - p.across;
			return trim > 0
				? `${p.letter} (${len(p.along)}, then trim ${len(trim)} off the side)`
				: `${p.letter} (${len(p.along)})`;
		});
		const scrap = column.scrap > 0 ? ` The last ${len(column.scrap)} is scrap.` : '';
		const letters = column.pieces.map((p) => p.letter).join(' and ');
		if (column.pieces.length === 1) {
			const [piece] = column.pieces;
			return `Cut the strip for ${piece.letter} to ${len(piece.along)}.${scrap}`;
		}
		return `Cut the strip for ${letters} across into ${parts.join(', then ')}.${scrap}`;
	}
</script>

{#if plan.style === 'free'}
	<ol class="steps">
		<li class="step">
			<p class="step-title">
				Measure <strong>{len(plan.length)}</strong> from the end of the roll and cut straight across.
			</p>
			<p>Lay it face down with the cut edge at the top, as in the diagram.</p>
		</li>
		{#each plan.pieces as piece (piece.key)}
			<li class="step" style:--gift-color={colorOf(piece.giftId)}>
				<p class="step-title">
					<span class="piece-letter" aria-hidden="true">{piece.letter}</span>
					<span class="sr-only">{`Piece ${piece.letter}: `}</span>Cut out
					<strong>{len(piece.across)} across × {len(piece.along)} down</strong> for {pieceName(
						piece
					)}.
				</p>
				<p>{position(piece)}</p>
			</li>
		{/each}
	</ol>
{:else}
	<ol class="steps">
		{#each plan.strips as strip (strip.number)}
			<li class="step">
				<p class="step-title">
					Measure <strong>{len(strip.length)}</strong> from the end of the roll and cut straight across.
				</p>
				{#if strip.columns.length > 1 || strip.scrapWidth > 0}
					<p>
						From left to right, cut that sheet lengthwise into {strip.columns
							.map((column) => columnText(column, strip))
							.join(', ')}{strip.scrapWidth > 0
							? `, leaving ${len(strip.scrapWidth)} of scrap at the edge`
							: ''}.
					</p>
				{/if}
				{#each strip.columns as column, index (index)}
					{#if !isWhole(column, strip)}
						<p>{splitText(column)}</p>
					{/if}
				{/each}
				<ul class="step-pieces" aria-label="Pieces from strip {strip.number}">
					{#each strip.columns.flatMap((c) => c.pieces) as piece (piece.key)}
						<li style:--gift-color={colorOf(piece.giftId)}>
							<span class="piece-letter" aria-hidden="true">{piece.letter}</span>
							<span>
								<span class="sr-only">{`Piece ${piece.letter}: `}</span>{pieceName(piece)}
							</span>
						</li>
					{/each}
				</ul>
			</li>
		{/each}
	</ol>
{/if}

<h3 class="section-subtitle">Wrapping each piece</h3>
<ul class="wrap-list">
	{#each plan.pieces as piece (piece.key)}
		<li class="wrap-item" style:--gift-color={colorOf(piece.giftId)}>
			<span class="piece-letter" aria-hidden="true">{piece.letter}</span>
			<div>
				<p class="wrap-item-title">
					<span class="sr-only">{`Piece ${piece.letter}: `}</span>{pieceName(piece)}
					<span class="wrap-item-size">{len(piece.around)} × {len(piece.ends)}</span>
				</p>
				<p class="wrap-item-text">
					Lay the box so its {piece.through} ({measure.real(piece.throughSize)}) runs along the
					{len(piece.ends)} edge, then wrap the {len(piece.around)} edge around it.
				</p>
			</div>
		</li>
	{/each}
</ul>
