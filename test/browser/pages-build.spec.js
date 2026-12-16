import { cp, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildPages } from '../../scripts/build-pages.js';
import { test, expect } from './fixtures.js';

let fixtureRoot;

test.beforeAll(async () => {
	fixtureRoot = await mkdtemp(join(tmpdir(), 'maxlength-staged-browser-'));
	const catalog = JSON.parse(await readFile('examples/catalog.json', 'utf8'));
	for (const file of [
		'examples',
		'demo',
		'package.json',
		'README.md',
		'LICENSE',
		...catalog.publicFiles,
	]) {
		await cp(file, join(fixtureRoot, file), { recursive: true });
	}
	await buildPages({ cwd: fixtureRoot });
});

test.afterAll(async () => {
	if (fixtureRoot) await rm(fixtureRoot, { recursive: true });
});

async function serveStage(page) {
	await page.route('**/_site/**', (route) => {
		const path = new URL(route.request().url()).pathname;
		if (path.endsWith('/demo/code-examples.js')) return route.fallback();
		return route.fulfill({ path: join(fixtureRoot, path.slice(1)) });
	});
}

test('staged Pages assets load the component and its event behavior without authoring files', async ({
	page,
}) => {
	await serveStage(page);
	const failures = [];
	page.on('response', (response) => {
		if (
			new URL(response.url()).pathname.startsWith('/_site/') &&
			response.status() >= 400
		)
			failures.push(response.url());
	});
	await page.goto('/_site/index.html');
	await expect(page.getByRole('heading', { level: 1 })).toContainText(
		'form-maxlength-progress',
	);
	await page.goto('/_site/demo/index.html');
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
	expect(failures).toEqual([]);
});

test('staged demos retain source and native fields without JavaScript', async ({
	browser,
	baseURL,
}) => {
	const context = await browser.newContext({ javaScriptEnabled: false });
	const page = await context.newPage();
	try {
		await serveStage(page);
		await page.goto(`${baseURL}/_site/demo/index.html`);
		await expect(page.getByLabel('Message', { exact: true })).toBeVisible();
		await expect(
			page.getByLabel('Message', { exact: true }),
		).toHaveAttribute('maxlength', '120');
		await expect(page.locator('#default-counter pre code')).toContainText(
			'<form-maxlength-progress',
		);
		await expect(page.locator('#arabic-translation .demo')).toHaveAttribute(
			'dir',
			'rtl',
		);
	} finally {
		await context.close();
	}
});
