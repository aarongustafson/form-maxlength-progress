import { test, expect } from '@playwright/test';

for (const scenario of ['new-composition', 'accepted-then-canceled']) {
	test(`native reset preserves milestone timing: ${scenario}`, async ({
		page,
	}) => {
		await page.route('**/reset-composition-fixture.html', (route) =>
			route.fulfill({
				contentType: 'text/html',
				body: `<!doctype html><form>
					<label for="message">Message</label>
					<textarea id="message" maxlength="20"></textarea>
					<form-maxlength-progress for="message"></form-maxlength-progress>
				</form>`,
			}),
		);
		await page.goto('/test/browser/reset-composition-fixture.html');
		await page.evaluate(async () => {
			await import(new URL('/define.js', location.href).href);
		});
		await expect(page.locator('form-maxlength-progress')).toHaveAttribute(
			'data-ready',
			'',
		);
		const result = await page.evaluate(async (scenario) => {
			const field = document.querySelector('textarea');
			const host = document.querySelector('form-maxlength-progress');
			const form = field.form;
			const notifications = [];
			host.addEventListener(
				'form-maxlength-progress:notification',
				(event) => notifications.push(event.detail),
			);
			field.focus();
			field.dispatchEvent(new CompositionEvent('compositionstart'));
			form.reset();
			if (scenario === 'new-composition') {
				field.dispatchEvent(new CompositionEvent('compositionstart'));
			} else {
				form.addEventListener(
					'reset',
					(event) => event.preventDefault(),
					{
						once: true,
					},
				);
				form.reset();
			}
			await new Promise((resolve) => setTimeout(resolve, 0));
			field.value = '1234567890';
			field.dispatchEvent(new Event('change', { bubbles: true }));
			const beforeCommit = notifications.length;
			field.dispatchEvent(new CompositionEvent('compositionend'));
			return {
				beforeCommit,
				messages: notifications.map(({ state, message }) => ({
					state,
					message,
				})),
				value: field.value,
				focused: document.activeElement === field,
				valid: field.checkValidity(),
			};
		}, scenario);
		expect(result).toEqual({
			beforeCommit: scenario === 'new-composition' ? 0 : 1,
			messages: [
				{ state: 'near-limit', message: '10 characters remaining' },
			],
			value: '1234567890',
			focused: true,
			valid: true,
		});
	});
}
