import { test, expect } from '@playwright/test';

async function overrunFixture(page, tag) {
	await page.route('**/overrun-fixture.html', (route) =>
		route.fulfill({
			contentType: 'text/html',
			body: `<!doctype html>
		<form id="entry">
			<label for="message">Message</label>
			<${tag} id="message" name="message" maxlength="2"></${tag}>
			<form-maxlength-progress for="message" overrun="true"
				overrun-label="Remove {remaining} characters."
				overrun-label-one="Remove {remaining} character."></form-maxlength-progress>
			<button>Send</button>
			<button type="reset">Reset</button>
		</form>
	`,
		}),
	);
	await page.goto('/test/browser/overrun-fixture.html');
	await page.addScriptTag({ type: 'module', url: '/define.js' });
	await expect(page.locator('form-maxlength-progress')).toHaveAttribute(
		'data-ready',
		'',
	);
}

test('native overrun fixtures work without loading the demo', async ({
	page,
}) => {
	await page.route('**/demo/**', (route) => route.abort('blockedbyclient'));
	await overrunFixture(page, 'input');
	const field = page.getByRole('textbox', { name: 'Message' });
	await field.fill('abc');
	await expect(field).toHaveValue('abc');
	expect(await field.evaluate((node) => node.checkValidity())).toBe(false);
});

for (const tag of ['input', 'textarea']) {
	test(`${tag}: overrun blocks native submission and recovers without moving focus while typing`, async ({
		page,
	}) => {
		await overrunFixture(page, tag);
		await page.evaluate(() => {
			window.submissions = 0;
			document
				.querySelector('form')
				.addEventListener('submit', (event) => {
					event.preventDefault();
					window.submissions += 1;
				});
		});
		const field = page.getByRole('textbox', { name: 'Message' });
		await field.fill('abc');
		await expect(field).toBeFocused();
		await expect(field).toHaveValue('abc');
		expect(await field.evaluate((node) => node.validationMessage)).toBe(
			'Remove 1 character.',
		);
		expect(await field.evaluate((node) => node.checkValidity())).toBe(
			false,
		);
		expect(await field.evaluate((node) => node.reportValidity())).toBe(
			false,
		);
		await field.evaluate((node) => {
			node.setCustomValidity('Application error');
			node.setCustomValidity('');
		});
		await page.getByRole('button', { name: 'Send' }).click();
		expect(await page.evaluate(() => window.submissions)).toBe(0);
		await expect(field).toBeFocused();

		await field.fill('ab');
		await expect(field).not.toHaveAttribute('aria-invalid');
		await page.getByRole('button', { name: 'Send' }).click();
		expect(await page.evaluate(() => window.submissions)).toBe(1);

		await field.fill('abcd');
		await page.getByRole('button', { name: 'Reset' }).click();
		await expect(field).toHaveValue('');
		await expect
			.poll(() => field.evaluate((node) => node.checkValidity()))
			.toBe(true);
		await expect(field).not.toHaveAttribute('aria-invalid');

		await field.fill('abc');
		await page.evaluate(() => {
			document
				.querySelector('form')
				.addEventListener('reset', (event) => event.preventDefault(), {
					once: true,
				});
		});
		await page.getByRole('button', { name: 'Reset' }).click();
		await expect(field).toHaveValue('abc');
		expect(await field.evaluate((node) => node.checkValidity())).toBe(
			false,
		);
		await page.evaluate(() => {
			const form = document.querySelector('form');
			form.reset();
			form.addEventListener('reset', (event) => event.preventDefault(), {
				once: true,
			});
			form.reset();
		});
		await expect
			.poll(() => field.evaluate((node) => node.checkValidity()))
			.toBe(true);
	});
}

test('preserves authored patterns and application errors through recovery and cleanup', async ({
	page,
}) => {
	await page.goto('/demo/index.html');
	await page.evaluate(async () => {
		await customElements.whenDefined('form-maxlength-progress');
		document.body.innerHTML = `
			<label for="code">Code</label>
			<input id="code" maxlength="2" pattern="[a-z]+" required value="abc">
			<form-maxlength-progress for="code" overrun="true"></form-maxlength-progress>
		`;
	});
	const host = page.locator('form-maxlength-progress');
	const field = page.getByRole('textbox', { name: 'Code' });
	await expect(host).toHaveAttribute('data-ready', '');
	expect(
		await field.evaluate((node) => {
			try {
				node.setCustomValidity();
			} catch (error) {
				if (!(error instanceof TypeError)) throw error;
				return true;
			}
			return false;
		}),
	).toBe(true);
	await field.fill('AB');
	expect(
		await field.evaluate((node) => ({
			custom: node.validity.customError,
			pattern: node.validity.patternMismatch,
		})),
	).toEqual({ custom: false, pattern: true });
	await expect(field).toHaveAttribute('pattern', '[a-z]+');
	await field.fill('abc');
	await field.evaluate((node) => node.setCustomValidity('Application error'));
	await field.fill('a');
	expect(await field.evaluate((node) => node.validationMessage)).toBe(
		'Application error',
	);
	await host.evaluate((node) => node.remove());
	expect(await field.evaluate((node) => node.validationMessage)).toBe(
		'Application error',
	);
});

for (const state of ['disabled', 'readOnly']) {
	for (const external of [false, true]) {
		test(`${state}: cleanup ${external ? 'preserves replacement' : 'clears owned'} errors while validation is barred`, async ({
			page,
		}) => {
			await page.goto('/demo/index.html');
			await page.evaluate(async () => {
				await customElements.whenDefined('form-maxlength-progress');
				document.body.innerHTML = `
					<label for="message">Message</label>
					<textarea id="message" maxlength="2">abc</textarea>
					<form-maxlength-progress for="message" overrun="true"></form-maxlength-progress>
				`;
			});
			const host = page.locator('form-maxlength-progress');
			await expect(host).toHaveAttribute('data-ready', '');
			const result = await page.evaluate(
				({ state, external }) => {
					const field = document.querySelector('textarea');
					field[state] = true;
					if (external) field.setCustomValidity('External error');
					document.querySelector('form-maxlength-progress').remove();
					field[state] = false;
					return {
						message: field.validationMessage,
						customError: field.validity.customError,
						methodRestored: !Object.hasOwn(
							field,
							'setCustomValidity',
						),
					};
				},
				{ state, external },
			);
			expect(result.message).toBe(external ? 'External error' : '');
			expect(result.customError).toBe(external);
			expect(result.methodRestored).toBe(true);
		});
	}
}
