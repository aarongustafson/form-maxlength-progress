import { test, expect } from '@playwright/test';

test('live language changes preserve native validity, focus, values and sparse messages', async ({
	page,
}) => {
	const warnings = [];
	page.on('console', (message) => {
		if (message.type() === 'warning') warnings.push(message.text());
	});
	await page.route('**/localization-fixture.html', (route) =>
		route.fulfill({
			contentType: 'text/html',
			body: `<!doctype html><html lang="en"><body><form lang="en">
				<label for="message">Message</label>
				<textarea id="message" maxlength="2"></textarea>
				<form-maxlength-progress for="message" overrun="true"
					label="{remaining} other" label-one="{remaining} one"
					overrun-label="{remaining} other" overrun-label-few="{remaining} few"
					limit-reached-label="Legacy reached"
					limit-exceeded-label="Legacy exceeded"></form-maxlength-progress>
			</form></body></html>`,
		}),
	);
	await page.goto('/test/browser/localization-fixture.html');
	await page.evaluate(() => {
		const host = document.querySelector('form-maxlength-progress');
		host.limitReachedMessage = 'Canonical reached';
		host.limitExceededMessage = 'Canonical exceeded';
	});
	await page.addScriptTag({ type: 'module', url: '/define.js' });
	await expect(page.locator('form-maxlength-progress')).toHaveAttribute(
		'data-ready',
		'',
	);
	await page.evaluate(() => {
		const host = document.querySelector('form-maxlength-progress');
		window.notifications = [];
		host.addEventListener('form-maxlength-progress:notification', (event) =>
			window.notifications.push(event.detail.message),
		);
	});
	const field = page.getByRole('textbox', { name: 'Message' });
	await field.fill('ab');
	await field.fill('abcde');
	await expect
		.poll(() => page.evaluate(() => window.notifications))
		.toEqual(['Canonical reached', 'Canonical exceeded']);
	await page.locator('form').evaluate((form) => {
		form.lang = 'pl';
	});
	const counter = page.locator(
		'[data-form-maxlength-progress-generated-counter]',
	);
	await expect(counter).toHaveText('3 few');
	await expect(field).toBeFocused();
	await expect(field).toHaveValue('abcde');
	expect(await field.evaluate((node) => node.validationMessage)).toBe(
		'3 few',
	);
	await page.locator('form-maxlength-progress').evaluate((host) => {
		host.lang = 'not_a_language';
	});
	await expect(counter).toHaveText('3 other');
	expect(await field.evaluate((node) => node.checkValidity())).toBe(false);
	await expect
		.poll(() =>
			warnings.some((warning) => warning.includes('not_a_language')),
		)
		.toBe(true);
	await page.locator('form-maxlength-progress').evaluate((host) => {
		host.removeAttribute('lang');
		host.limitExceededMessage = null;
	});
	await expect(counter).toHaveText('3 few');
	expect(await page.evaluate(() => window.notifications)).toEqual([
		'Canonical reached',
		'Canonical exceeded',
	]);
	await field.fill('');
	await field.fill('abc');
	expect(await page.evaluate(() => window.notifications)).toEqual([
		'Canonical reached',
		'Canonical exceeded',
		'Legacy exceeded',
	]);
	await field.fill('a');
	expect(await field.evaluate((node) => node.checkValidity())).toBe(true);
});
