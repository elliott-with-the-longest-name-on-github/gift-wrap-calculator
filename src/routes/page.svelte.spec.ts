import { createAgent } from '@ui-sdk/svelte/agent';
import { page, userEvent } from 'vitest/browser';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import Page from './+page.svelte';
import './layout.css';

let approve = false;
const agent = createAgent({ allow: (step) => !step.confirm || approve });

beforeEach(() => {
	localStorage.clear();
	approve = false;
});

afterEach(() => {
	localStorage.clear();
});

function labels() {
	return agent
		.snapshot()
		.filter((entry) => !entry.offPage && entry.component !== 'more' && entry.component !== 'closed')
		.map((entry) => {
			expect(entry.label, `${entry.component} ${entry.ref} has no name`).toBeTruthy();
			return entry.label;
		});
}

describe('Wrap Planner page', () => {
	it('lets an agent fill in the roll and gifts and get a plan', async () => {
		await render(Page);

		const found = labels();
		for (const label of [
			'Roll width',
			'Paper left on the roll',
			'Cutting',
			'More options',
			'Gift 1 Name',
			'Gift 1 Length',
			'Gift 1 Width',
			'Gift 1 Height',
			'Gift 1 How many',
			'Add gift'
		]) {
			expect(found, `${label} is missing from the snapshot`).toContain(label);
		}

		const closed = agent.snapshot().find((entry) => entry.component === 'closed');
		expect(closed?.closed, 'Units sits in the collapsed More options').toContain('More options');

		const result = await agent.act({
			steps: [
				{ ref: 'Gift 1 Name', action: 'setValue', args: ['Shirt'] },
				{ ref: 'Gift 1 Length', action: 'setValue', args: [12] },
				{ ref: 'Gift 1 Width', action: 'setValue', args: [8] },
				{ ref: 'Gift 1 Height', action: 'setValue', args: [3] },
				{ ref: 'Gift 1 How many', action: 'setValue', args: [2] },
				{ ref: 'Add gift', action: 'press' }
			]
		});
		expect(result.ok, result.error?.message).toBe(true);

		await expect.element(page.getByRole('heading', { name: 'Shirt' })).toBeVisible();
		await expect
			.element(page.getByRole('img', { name: 'Box shape: 12 in long, 8 in wide, 3 in tall' }))
			.toBeVisible();
		await expect
			.element(page.getByRole('img', { name: /waiting for all three measurements/ }))
			.toBeVisible();
		await expect.element(page.getByRole('textbox', { name: 'Gift 2 Length' })).toBeVisible();
		await expect.element(page.getByText('Roll needed')).toBeVisible();
		await expect
			.element(page.getByRole('meter', { name: 'Paper that ends up on gifts' }))
			.toBeVisible();
		const wrapList = () => document.querySelector('.wrap-list')?.textContent ?? '';
		await expect.poll(wrapList).toContain('Shirt (1 of 2)');
		expect(wrapList()).toContain('Shirt (2 of 2)');

		const units = await agent.act({
			steps: [{ ref: 'Units', action: 'setValue', args: ['Centimeters'] }]
		});
		expect(units.ok, units.error?.message).toBe(true);
		await expect.element(page.getByRole('textbox', { name: 'Roll width' })).toHaveValue('76');
		await expect.element(page.getByRole('textbox', { name: 'Gift 1 Length' })).toHaveValue('30.5');
	});

	it('asks a person before an agent removes a gift', async () => {
		await render(Page);
		await page.getByRole('button', { name: 'Add gift' }).click();
		await expect.element(page.getByRole('heading', { name: 'Gift 2' })).toBeVisible();

		const remove = { steps: [{ ref: 'Remove Gift 2', action: 'press' }] };
		expect((await agent.act(remove)).ok).toBe(false);
		await expect.element(page.getByRole('heading', { name: 'Gift 2' })).toBeVisible();

		approve = true;
		const removed = await agent.act(remove);
		expect(removed.ok, removed.error?.message).toBe(true);
		await expect.element(page.getByRole('heading', { name: 'Gift 2' })).not.toBeInTheDocument();
		await expect
			.element(page.getByRole('button', { name: 'Remove Gift 1' }))
			.not.toBeInTheDocument();
	});

	it('flags a gift that is too big for the roll', async () => {
		await render(Page);
		const width = page.getByRole('textbox', { name: 'Roll width' });
		await width.fill('20');
		await userEvent.keyboard('{Enter}');
		for (const [label, value] of [
			['Gift 1 Length', '30'],
			['Gift 1 Width', '20'],
			['Gift 1 Height', '10']
		]) {
			await page.getByRole('textbox', { name: label }).fill(value);
		}
		await userEvent.keyboard('{Tab}');
		await expect.element(page.getByText(/Too big for this roll/)).toBeVisible();
	});

	it('measures in grid squares by default and can switch back to units', async () => {
		await render(Page);
		await expect
			.element(page.getByRole('switch', { name: 'Use the grid on your wrapping paper' }))
			.toBeChecked();
		const result = await agent.act({
			steps: [
				{ ref: 'Gift 1 Length', action: 'setValue', args: [12] },
				{ ref: 'Gift 1 Width', action: 'setValue', args: [8] },
				{ ref: 'Gift 1 Height', action: 'setValue', args: [3] },
				{ ref: 'Cutting', action: 'setValue', args: ['Straight strips'] }
			]
		});
		expect(result.ok, result.error?.message).toBe(true);

		const size = page.getByRole('textbox', { name: 'Grid square size' });
		await expect.element(size).toHaveValue('1');
		const setSize = await agent.act({
			steps: [{ ref: 'Grid square size', action: 'setValue', args: [0.5] }]
		});
		expect(setSize.ok, setSize.error?.message).toBe(true);

		await expect.element(page.getByText('Roll needed')).toBeVisible();
		await expect.poll(() => document.querySelector('.stats')?.textContent).toContain('32 squares');
		await expect
			.element(page.getByText(/Measure 32 squares from the end of the roll/))
			.toBeVisible();
		expect(document.querySelectorAll('.diagram-grid line').length).toBeGreaterThan(0);

		const off = await agent.act({
			steps: [{ ref: 'Use the grid on your wrapping paper', action: 'setChecked', args: [false] }]
		});
		expect(off.ok, off.error?.message).toBe(true);
		await expect
			.element(page.getByRole('textbox', { name: 'Grid square size' }))
			.not.toBeInTheDocument();
		await expect.poll(() => document.querySelector('.stats')?.textContent).toContain('1 ft 4 in');
		expect(document.querySelectorAll('.diagram-grid line')).toHaveLength(0);
	});

	it('moves focus to the new gift when Add gift is pressed from the keyboard', async () => {
		await render(Page);
		const add = page.getByRole('button', { name: 'Add gift' });
		add.element().focus();
		await userEvent.keyboard(' ');
		await expect.element(page.getByRole('textbox', { name: 'Gift 2 Name' })).toHaveFocus();

		await userEvent.keyboard('Lamp');
		await expect.element(page.getByRole('heading', { name: 'Lamp' })).toBeVisible();

		await add.click();
		await expect.element(page.getByRole('textbox', { name: 'Gift 3 Name' })).toHaveFocus();
	});

	describe('keyboard flow between gifts', () => {
		const field = (gift: number, name: string) =>
			page.getByRole('textbox', { name: `Gift ${gift} ${name}` });
		const card = (gift: number) => page.getByRole('heading', { name: `Gift ${gift}` });

		async function fillFirstGift() {
			await field(1, 'Name').fill('Shirt');
			await field(1, 'Length').fill('12');
			await field(1, 'Width').fill('8');
			await field(1, 'Height').fill('3');
		}

		it('tabs from height to quantity, skipping the step buttons', async () => {
			await render(Page);
			field(1, 'Height').element().focus();
			await userEvent.keyboard('{Tab}');
			await expect.element(field(1, 'How many')).toHaveFocus();
		});

		it('adds a gift when tabbing past the last one, and drops it if left empty', async () => {
			await render(Page);
			await fillFirstGift();
			field(1, 'How many').element().focus();
			await userEvent.keyboard('{Tab}');
			await expect.element(field(2, 'Name')).toHaveFocus();

			for (let i = 0; i < 5; i++) await userEvent.keyboard('{Tab}');
			await expect.element(page.getByRole('button', { name: 'Add gift' })).toHaveFocus();
			await expect.element(card(2)).not.toBeInTheDocument();
		});

		it('drops an empty tabbed-in gift on click out, but keeps one with data', async () => {
			await render(Page);
			await fillFirstGift();
			field(1, 'How many').element().focus();
			await userEvent.keyboard('{Tab}');
			await expect.element(field(2, 'Name')).toHaveFocus();
			await page.getByRole('heading', { name: 'Gifts' }).click();
			await expect.element(card(2)).not.toBeInTheDocument();

			field(1, 'How many').element().focus();
			await userEvent.keyboard('{Tab}');
			await userEvent.keyboard('Lamp');
			await page.getByRole('heading', { name: 'Gifts' }).click();
			await expect.element(page.getByRole('heading', { name: 'Lamp' })).toBeVisible();
		});

		it('does not add a gift when tabbing past an empty last gift', async () => {
			await render(Page);
			field(1, 'How many').element().focus();
			await userEvent.keyboard('{Tab}');
			await expect.element(page.getByRole('button', { name: 'Add gift' })).toHaveFocus();
			await expect.element(card(2)).not.toBeInTheDocument();
		});

		it('keeps an empty gift added with the button on click out, and Escape removes it', async () => {
			await render(Page);
			await page.getByRole('button', { name: 'Add gift' }).click();
			await expect.element(field(2, 'Name')).toHaveFocus();
			await page.getByRole('heading', { name: 'Gifts' }).click();
			await expect.element(card(2)).toBeVisible();

			field(2, 'Length').element().focus();
			await userEvent.keyboard('{Escape}');
			await expect.element(card(2)).not.toBeInTheDocument();
			await expect.element(page.getByRole('button', { name: 'Add gift' })).toHaveFocus();
		});

		it('leaves a gift with data, and the only gift, alone on Escape', async () => {
			await render(Page);
			field(1, 'Name').element().focus();
			await userEvent.keyboard('{Escape}');
			await expect.element(card(1)).toBeVisible();

			await fillFirstGift();
			await page.getByRole('button', { name: 'Add gift' }).click();
			field(1, 'Name').element().focus();
			await userEvent.keyboard('{Escape}');
			await expect.element(page.getByRole('heading', { name: 'Shirt' })).toBeVisible();
		});
	});

	it('warns before cutting when the roll is too short, and shows what is left', async () => {
		await render(Page);
		const result = await agent.act({
			steps: [
				{ ref: 'Gift 1 Length', action: 'setValue', args: [12] },
				{ ref: 'Gift 1 Width', action: 'setValue', args: [8] },
				{ ref: 'Gift 1 Height', action: 'setValue', args: [3] },
				{ ref: 'Paper left on the roll', action: 'setValue', args: [10] }
			]
		});
		expect(result.ok, result.error?.message).toBe(true);
		const alert = page.getByRole('alert').filter({ hasText: 'Not enough paper' });
		await expect.poll(() => alert.query()?.textContent).toContain('Not enough paper on this roll');
		expect(alert.element().textContent).toContain('6 squares short');

		await agent.act({ steps: [{ ref: 'Paper left on the roll', action: 'setValue', args: [24] }] });
		await expect.element(alert).not.toBeInTheDocument();
		await expect
			.poll(() => document.querySelector('.stats')?.textContent)
			.toContain('Left on roll after cutting 8 squares (8 in)');
	});

	describe('undo, redo and reset', () => {
		const heading = (name: string) => page.getByRole('heading', { name });
		const button = (name: string) => page.getByRole('button', { name, exact: true });

		async function addLamp() {
			await page.getByRole('textbox', { name: 'Gift 1 Name' }).fill('Shirt');
			await button('Add gift').click();
			await page.getByRole('textbox', { name: 'Gift 2 Name' }).fill('Lamp');
			await expect.element(heading('Lamp')).toBeVisible();
		}

		it('undoes and redoes removing a gift from the bottom bar', async () => {
			await render(Page);
			await expect.element(button('Undo')).toBeDisabled();
			await expect.element(button('Redo')).toBeDisabled();
			await addLamp();

			await page.getByRole('button', { name: 'Remove Gift 2' }).click();
			await expect.element(heading('Lamp')).not.toBeInTheDocument();

			await button('Undo').click();
			await expect.element(heading('Lamp')).toBeVisible();
			await expect.element(page.getByRole('textbox', { name: 'Gift 2 Name' })).toHaveValue('Lamp');
			await expect.element(button('Undo')).toBeDisabled();

			await button('Redo').click();
			await expect.element(heading('Lamp')).not.toBeInTheDocument();
			await expect.element(button('Redo')).toBeDisabled();
		});

		it('keeps edits made after a removal when undoing it', async () => {
			await render(Page);
			await addLamp();
			await page.getByRole('button', { name: 'Remove Gift 2' }).click();
			await page.getByRole('textbox', { name: 'Gift 1 Name' }).fill('Sweater');
			await button('Undo').click();
			await expect.element(heading('Lamp')).toBeVisible();
			await expect.element(heading('Sweater')).toBeVisible();
		});

		it('uses Ctrl+Z and Ctrl+Shift+Z outside a field, but not while typing', async () => {
			await render(Page);
			await addLamp();
			await page.getByRole('button', { name: 'Remove Gift 2' }).click();
			await expect.element(heading('Lamp')).not.toBeInTheDocument();

			page.getByRole('textbox', { name: 'Gift 1 Name' }).element().focus();
			await userEvent.keyboard('{Control>}z{/Control}');
			await expect.element(heading('Lamp')).not.toBeInTheDocument();

			button('Add gift').element().focus();
			await userEvent.keyboard('{Control>}z{/Control}');
			await expect.element(heading('Lamp')).toBeVisible();
			await userEvent.keyboard('{Control>}{Shift>}z{/Shift}{/Control}');
			await expect.element(heading('Lamp')).not.toBeInTheDocument();
		});

		it('resets every gift but keeps the roll settings, and undo brings them back', async () => {
			await render(Page);
			await expect.element(button('Reset')).toBeDisabled();
			await page.getByRole('textbox', { name: 'Roll width' }).fill('36');
			await addLamp();

			await button('Reset').click();
			await expect.element(heading('Shirt')).not.toBeInTheDocument();
			await expect.element(heading('Lamp')).not.toBeInTheDocument();
			await expect.element(heading('Gift 1')).toBeVisible();
			await expect
				.element(page.getByRole('textbox', { name: 'Gift 2 Name' }))
				.not.toBeInTheDocument();
			await expect.element(page.getByRole('textbox', { name: 'Roll width' })).toHaveValue('36');
			await expect.element(button('Reset')).toBeDisabled();

			await button('Undo').click();
			await expect.element(heading('Shirt')).toBeVisible();
			await expect.element(heading('Lamp')).toBeVisible();
			await expect.element(heading('Gift 3')).not.toBeInTheDocument();
		});
	});

	it('keeps Add gift on screen above the bottom bar after adding gifts', async () => {
		await render(Page);
		const add = page.getByRole('button', { name: 'Add gift', exact: true });
		for (let i = 0; i < 4; i++) {
			// Playwright's click scrolls the button into view itself, so press it from the keyboard.
			add.element().focus({ preventScroll: true });
			await userEvent.keyboard('{Enter}');
			const bar = document.querySelector('.summary-bar')!.getBoundingClientRect();
			await expect
				.poll(() => add.element().getBoundingClientRect().bottom)
				.toBeLessThanOrEqual(bar.top);
			expect(add.element().getBoundingClientRect().top).toBeGreaterThanOrEqual(0);
		}
		await expect.element(page.getByRole('textbox', { name: 'Gift 5 Name' })).toHaveFocus();
	});

	it('wraps around the long side by default, and can be switched off', async () => {
		await render(Page);
		const steps = [
			{ ref: 'Gift 1 Length', action: 'setValue', args: [13] },
			{ ref: 'Gift 1 Width', action: 'setValue', args: [8] },
			{ ref: 'Gift 1 Height', action: 'setValue', args: [5] },
			{ ref: 'Gift 1 How many', action: 'setValue', args: [4] }
		];
		const filled = await agent.act({ steps });
		expect(filled.ok, filled.error?.message).toBe(true);
		const wrapText = () =>
			[...document.querySelectorAll('.wrap-item-text')].map((el) => el.textContent ?? '');
		await expect.poll(wrapText).toHaveLength(4);
		expect(wrapText().every((text) => text.includes('its length (13 in)'))).toBe(true);

		const off = await agent.act({
			steps: [{ ref: 'Fold in only the short ends', action: 'setChecked', args: [false] }]
		});
		expect(off.ok, off.error?.message).toBe(true);
		await expect
			.poll(() => wrapText().some((text) => text.includes('its width (8 in)')))
			.toBe(true);
	});

	it("keeps More options findable with the browser's find in page while closed", async () => {
		await render(Page);
		const panel = document.querySelector<HTMLElement>('.options')!;
		const trigger = page.getByRole('button', { name: 'More options' });
		expect(panel.getAttribute('hidden')).toBe('until-found');
		expect(panel.textContent).toContain('Centimeters');
		await expect.element(trigger).toHaveAttribute('aria-expanded', 'false');

		// Find in page fires beforematch on the hidden panel just before it reveals a match.
		panel.dispatchEvent(new Event('beforematch', { bubbles: true }));
		await expect.element(trigger).toHaveAttribute('aria-expanded', 'true');
		expect(panel.hasAttribute('hidden')).toBe(false);
	});

	it('remembers the gifts after a reload', async () => {
		await render(Page);
		await page.getByRole('textbox', { name: 'Gift 1 Name' }).fill('Lamp');
		await expect.poll(() => localStorage.getItem('wrap-planner:v1') ?? '').toContain('Lamp');
		cleanup();

		await render(Page);
		await expect.element(page.getByRole('textbox', { name: 'Gift 1 Name' })).toHaveValue('Lamp');
	});
});
