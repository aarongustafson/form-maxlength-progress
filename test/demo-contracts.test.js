import { copyFile, mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (file) => readFile(resolve(process.cwd(), file), 'utf8');

it('trims block-edge margins inside demo sections', async () => {
	expect(await read('demo/demo-shell.css')).toMatch(
		/\.demo-section(?:,\s*\.api-reference)?\s*\{[^}]*\bmargin-trim:\s*block;/,
	);
});

describe('demo and publishing contracts', () => {
	it('leaves descriptions to the component and omits added submission and theme UI', async () => {
		for (const name of ['index.html', 'esm.html', 'unpkg.html']) {
			const html = await read(`demo/${name}`);
			expect(html).not.toMatch(/<small\b|aria-describedby=/);
			expect(html).not.toContain('Submit address');
			expect(html).not.toContain('method="get"');
			expect(html).not.toContain('custom-theme');
		}
	});

	it('keeps behavior-only runtime styling free of a demo palette', async () => {
		const source = await read('form-maxlength-progress.js');
		const css = source.match(/<style>([\s\S]*?)<\/style>/)?.[1];
		expect(css).toBeTruthy();
		expect(css).not.toMatch(
			/(?:background|color|outline|accent-color)\s*:/,
		);
	});

	it('retains the version updater, staging, tag-push behavior, and versioned demo imports', async () => {
		const pkg = JSON.parse(await read('package.json'));
		expect(pkg.scripts.version).toBe(
			'node scripts/update-demo-versions.js && git add demo/esm.html',
		);
		expect(pkg.scripts.postversion).toBe('git push --follow-tags');
		const before = await read('demo/esm.html');
		const fixture = await mkdtemp(join(tmpdir(), 'maxlength-version-'));
		try {
			await Promise.all(
				['scripts', 'demo'].map((name) => mkdir(join(fixture, name))),
			);
			await Promise.all(
				[
					'package.json',
					'scripts/update-demo-versions.js',
					'demo/esm.html',
				].map((file) => copyFile(file, join(fixture, file))),
			);
			execFileSync(
				process.execPath,
				['scripts/update-demo-versions.js'],
				{ cwd: fixture },
			);
			expect(await readFile(join(fixture, 'demo/esm.html'), 'utf8')).toBe(
				before,
			);
		} finally {
			await rm(fixture, { recursive: true, force: true });
		}
		const imports = [
			...before.matchAll(
				/https:\/\/esm\.sh\/@aarongustafson\/form-maxlength-progress@([\d.]+)\//g,
			),
		];
		expect(imports).toHaveLength(2);
		expect(imports.every((match) => match[1] === pkg.version)).toBe(true);
		expect(await read('.github/workflows/publish.yml')).toContain(
			'npm publish',
		);
	});
});
