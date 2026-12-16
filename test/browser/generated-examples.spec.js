import { test, expect } from './fixtures.js';

test('generated event example keeps keyboard focus and displays milestone payloads', async ({
	page,
}) => {
	await page.goto('/demo/index.html');
	const field = page.getByLabel('Notification event', { exact: true });
	await expect
		.poll(() =>
			page.locator('#event-progress').evaluate((host) => host.maximum),
		)
		.toBe(20);
	await field.focus();
	await page.keyboard.type('1234567890');
	await expect(field).toBeFocused();
	await expect(page.locator('#event-output')).toContainText(
		'"state": "near-limit"',
	);
	await expect(page.locator('#event-output')).not.toHaveAttribute(
		'aria-live',
	);
	await expect(
		page.locator('#arabic-note').locator('..').locator('..'),
	).toHaveAttribute('lang', 'ar');
});

test('generated examples and source remain available without JavaScript', async ({
	browser,
}) => {
	const context = await browser.newContext({ javaScriptEnabled: false });
	const page = await context.newPage();
	try {
		await page.goto('http://127.0.0.1:4188/demo/index.html');
		await expect(page.getByLabel('Message', { exact: true })).toBeVisible();
		await expect(
			page.getByLabel('Message', { exact: true }),
		).toHaveAttribute('maxlength', '120');
		await expect(page.locator('#default-counter pre code')).toContainText(
			'<form-maxlength-progress',
		);
		await expect(page.locator('#french-translation .demo')).toHaveAttribute(
			'lang',
			'fr',
		);
		await expect(page.locator('#arabic-translation .demo')).toHaveAttribute(
			'dir',
			'rtl',
		);
	} finally {
		await context.close();
	}
});
