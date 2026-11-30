<script lang="ts">
	import { Field, FieldDescription, FieldLabel } from '@ui-sdk/svelte/field';
	import {
		NumberInput,
		NumberInputControl,
		NumberInputDecrement,
		NumberInputGroup,
		NumberInputIncrement
	} from '@ui-sdk/svelte/number-input';

	interface Props {
		label: string;
		hiddenPrefix?: string;
		value: number | null;
		suffix?: string;
		step: number;
		min?: number;
		max?: number;
		steppers?: boolean;
		description?: string;
		placeholder?: string;
	}

	let {
		label,
		hiddenPrefix,
		value = $bindable(),
		suffix,
		step,
		min = 0,
		max,
		steppers = false,
		description,
		placeholder
	}: Props = $props();
</script>

<Field class="measure-field">
	<FieldLabel>
		{#if hiddenPrefix}<span class="sr-only">{`${hiddenPrefix} `}</span>{/if}{label}
	</FieldLabel>
	<NumberInput bind:value {step} {min} {max} format={{ maximumFractionDigits: 2 }}>
		<NumberInputGroup class="measure-group" data-steppers={steppers ? '' : undefined}>
			{#if steppers}
				<NumberInputDecrement aria-label="Decrease" tabindex={-1} />
			{/if}
			<NumberInputControl inputmode="decimal" enterkeyhint="next" {placeholder} />
			{#if suffix}
				<span class="measure-suffix" aria-hidden="true">{suffix}</span>
			{/if}
			{#if steppers}
				<NumberInputIncrement aria-label="Increase" tabindex={-1} />
			{/if}
		</NumberInputGroup>
	</NumberInput>
	{#if description}
		<FieldDescription>{description}</FieldDescription>
	{/if}
</Field>
