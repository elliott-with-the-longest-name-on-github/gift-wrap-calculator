<script lang="ts">
	import { Button } from '@ui-sdk/svelte/button';
	import { Field, FieldLabel } from '@ui-sdk/svelte/field';
	import { Input } from '@ui-sdk/svelte/input';
	import type { Gift } from '#lib/wrap/pieces.ts';
	import { formatLength, GRID, type Unit } from '#lib/wrap/units.ts';
	import BoxPreview from './BoxPreview.svelte';
	import MeasureField from './MeasureField.svelte';

	interface Props {
		gift: Gift;
		index: number;
		unit: Unit;
		color: string;
		problem?: string;
		canRemove: boolean;
		onremove: () => void;
		ontabpast?: () => boolean;
		onleave?: () => void;
		onescape?: () => void;
	}

	let {
		gift = $bindable(),
		index,
		unit,
		color,
		problem,
		canRemove,
		onremove,
		ontabpast,
		onleave,
		onescape
	}: Props = $props();

	let card = $state<HTMLElement>();

	function lastStop() {
		const stops = card?.querySelectorAll<HTMLElement>('input, button, [tabindex]') ?? [];
		return [...stops]
			.filter(
				(el) =>
					el.tabIndex >= 0 &&
					!el.matches(':disabled, [type="hidden"]') &&
					el.getClientRects().length > 0
			)
			.at(-1);
	}

	function onkeydown(event: KeyboardEvent) {
		if (event.key === 'Escape') {
			onescape?.();
		} else if (event.key === 'Tab' && !event.shiftKey && event.target === lastStop()) {
			if (ontabpast?.()) event.preventDefault();
		}
	}

	function listen(node: HTMLElement) {
		node.addEventListener('keydown', onkeydown);
		node.addEventListener('focusout', onfocusout);
		return () => {
			node.removeEventListener('keydown', onkeydown);
			node.removeEventListener('focusout', onfocusout);
		};
	}

	function onfocusout() {
		// Wait for focus to land: it moves between this card's own fields, and a
		// window that lost focus altogether isn't the person leaving the gift.
		setTimeout(() => {
			if (!document.hasFocus() || card?.contains(document.activeElement)) return;
			onleave?.();
		});
	}

	const prefix = $derived(`Gift ${index + 1}`);
	const displayName = $derived(gift.name.trim() || prefix);
	const format = (value: number) => formatLength(value, unit);
</script>

<article
	bind:this={card}
	class="gift-card"
	style:--gift-color={color}
	aria-labelledby="{gift.id}-title"
	{@attach listen}
>
	<header class="gift-card-header">
		<h3 id="{gift.id}-title" class="gift-card-title">{displayName}</h3>
		{#if canRemove}
			<Button
				class="gift-remove"
				aria-label="Remove {prefix}"
				data-agent-confirm="Removes {displayName} and its measurements from the plan"
				onclick={onremove}
			>
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<path d="M18 6 6 18M6 6l12 12" />
				</svg>
			</Button>
		{/if}
	</header>

	<Field>
		<FieldLabel><span class="sr-only">{`${prefix} `}</span>Name</FieldLabel>
		<Input
			bind:value={gift.name}
			placeholder="e.g. Sweater for Mom"
			autocomplete="off"
			enterkeyhint="next"
		/>
	</Field>

	<div class="gift-dims">
		<MeasureField
			label="Length"
			hiddenPrefix={prefix}
			bind:value={gift.length}
			suffix={unit}
			step={GRID[unit]}
		/>
		<MeasureField
			label="Width"
			hiddenPrefix={prefix}
			bind:value={gift.width}
			suffix={unit}
			step={GRID[unit]}
		/>
		<MeasureField
			label="Height"
			hiddenPrefix={prefix}
			bind:value={gift.height}
			suffix={unit}
			step={GRID[unit]}
		/>
	</div>

	<BoxPreview length={gift.length} width={gift.width} height={gift.height} {color} {format} />

	<div class="gift-quantity">
		<MeasureField
			label="How many"
			hiddenPrefix={prefix}
			bind:value={gift.quantity}
			step={1}
			min={1}
			max={50}
			steppers
		/>
	</div>

	{#if problem}
		<p class="gift-problem" role="status">{problem}</p>
	{/if}
</article>
