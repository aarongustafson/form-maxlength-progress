import { test, expect } from '@playwright/test';

test('refresh commits count and native validity without focus or milestone announcements', async ({
	page,
}) => {
	await page.route('**/count-fixture.html', (route) =>
		route.fulfill({
			contentType: 'text/html',
			body: `<!doctype html><form>
				<label for="message">Message</label>
				<textarea id="message" maxlength="2"></textarea>
				<form-maxlength-progress for="message" overrun="true"></form-maxlength-progress>
			</form>`,
		}),
	);
	await page.goto('/test/browser/count-fixture.html');
	await page.evaluate(async () => {
		await import(new URL('/define.js', location.href).href);
	});
	await expect(page.locator('form-maxlength-progress')).toHaveAttribute(
		'data-ready',
		'',
	);
	expect(
		await page.evaluate(async () => {
			const host = document.querySelector('form-maxlength-progress');
			const field = host.field;
			let notifications = 0;
			host.addEventListener(
				'form-maxlength-progress:notification',
				() => notifications++,
			);
			field.focus();
			field.value = 'abc';
			const success = host.refresh();
			const overrun = {
				success,
				maximum: host.maximum,
				remaining: host.remaining,
				valid: field.checkValidity(),
				proximity: host.proximity,
				focused: document.activeElement === field,
			};
			field.form.reset();
			await new Promise((resolve) => setTimeout(resolve, 0));
			const reset = {
				remaining: host.remaining,
				valid: field.checkValidity(),
			};
			host.remove();
			return {
				overrun,
				reset,
				notifications,
				disconnected: [
					host.refresh(),
					host.field,
					host.maximum,
					host.remaining,
				],
			};
		}),
	).toEqual({
		overrun: {
			success: true,
			maximum: 2,
			remaining: -1,
			valid: false,
			proximity: 'overrun',
			focused: true,
		},
		reset: { remaining: 2, valid: true },
		notifications: 0,
		disconnected: [false, null, null, null],
	});
});
