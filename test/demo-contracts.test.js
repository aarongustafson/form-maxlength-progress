import {
	copyFile,
	mkdir,
	mkdtemp,
	readFile,
	rm,
	writeFile,
} from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (file) => readFile(resolve(process.cwd(), file), 'utf8');

it('trims block-edge margins inside demo sections', async () => {
	expect(await read('demo/demo-shell.css')).toMatch(
		/\.demo-section(?:,\s*\.api-reference)?\s*\{[^}]*\bmargin-trim:\s*block;/,
	);
});

describe('demo and publishing contracts', () => {
	it('packs the catalog and its behavior without publishing the authoring tree', async () => {
		const pkg = JSON.parse(await read('package.json'));
		const result = JSON.parse(
			execFileSync(
				'npm',
				['pack', '--dry-run', '--json', '--ignore-scripts'],
				{ encoding: 'utf8' },
			),
		);
		const packages = Array.isArray(result) ? result : Object.values(result);
		expect(packages).toHaveLength(1);
		expect(packages[0].name).toBe(pkg.name);
		const files = new Set(packages[0].files.map(({ path }) => path));
		const catalog = JSON.parse(await read('examples/catalog.json'));
		expect(files.has('examples/catalog.json')).toBe(true);
		for (const example of catalog.examples.filter(
			({ behaviorPath }) => behaviorPath,
		)) {
			const path = resolve('demo', example.behaviorPath);
			expect(
				files.has(relative(process.cwd(), path).replaceAll('\\', '/')),
			).toBe(true);
		}
		expect(files.has('examples/index.json')).toBe(false);
		expect(files.has('examples/default-counter/example.html')).toBe(false);
	});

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

	it.each(['9.0.0', '9.0.0-beta.1+fixture'])(
		'retains the release lifecycle while updating imports from %s',
		async (previousVersion) => {
			const pkg = JSON.parse(await read('package.json'));
			expect(pkg.scripts.version).toBe(
				'node scripts/update-demo-versions.js && npm run examples:build -- --stage && git add examples/esm-manual-registration/registration.html',
			);
			expect(pkg.scripts.postversion).toBe('git push --follow-tags');
			const before = await read('demo/esm.html');
			const fixture = await mkdtemp(join(tmpdir(), 'maxlength-version-'));
			try {
				await Promise.all(
					['scripts', 'demo', 'examples/esm-manual-registration'].map(
						(name) =>
							mkdir(join(fixture, name), { recursive: true }),
					),
				);
				await Promise.all(
					[
						'package.json',
						'scripts/update-demo-versions.js',
						'demo/esm.html',
						'examples/esm-manual-registration/registration.html',
					].map((file) => copyFile(file, join(fixture, file))),
				);
				execFileSync(
					process.execPath,
					['scripts/update-demo-versions.js'],
					{ cwd: fixture },
				);
				expect(
					await readFile(join(fixture, 'demo/esm.html'), 'utf8'),
				).toBe(before);
				await writeFile(
					join(fixture, 'package.json'),
					JSON.stringify({
						...pkg,
						version: '9.8.7',
					}),
				);
				for (const file of [
					'demo/esm.html',
					'examples/esm-manual-registration/registration.html',
				]) {
					const path = join(fixture, file);
					await writeFile(
						path,
						(await readFile(path, 'utf8')).replaceAll(
							`${pkg.name}@${pkg.version}/`,
							`${pkg.name}@${previousVersion}/`,
						),
					);
				}
				execFileSync(
					process.execPath,
					['scripts/update-demo-versions.js'],
					{ cwd: fixture },
				);
				for (const file of [
					'demo/esm.html',
					'examples/esm-manual-registration/registration.html',
				]) {
					const updated = await readFile(join(fixture, file), 'utf8');
					expect(updated).toContain(`${pkg.name}@9.8.7/`);
					expect(updated).not.toContain(
						`${pkg.name}@${previousVersion}/`,
					);
				}
			} finally {
				await rm(fixture, { recursive: true, force: true });
			}
			const imports = [
				...before.matchAll(
					/https:\/\/esm\.sh\/@aarongustafson\/form-maxlength-progress@([\d.]+)\//g,
				),
			];
			expect(imports).toHaveLength(2);
			expect(imports.every((match) => match[1] === pkg.version)).toBe(
				true,
			);
			expect(await read('.github/workflows/publish.yml')).toContain(
				'npm publish',
			);
		},
	);
});
