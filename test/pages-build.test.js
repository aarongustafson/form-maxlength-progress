import {
	copyFile,
	mkdir,
	mkdtemp,
	readFile,
	readdir,
	rm,
	writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildPages } from '../scripts/build-pages.js';

async function fixture() {
	const cwd = await mkdtemp(join(tmpdir(), 'maxlength-pages-'));
	const files = [
		'README.md',
		'LICENSE',
		'package.json',
		'index.js',
		'define.js',
		'form-maxlength-progress.js',
		'custom-elements.json',
		'demo/index.html',
		'demo/esm.html',
		'demo/unpkg.html',
		'demo/styles.css',
		'demo/demo-shell.css',
		'demo/code-examples.js',
		'demo/example-behaviors.js',
		'examples/catalog.json',
		'examples/index.json',
		'examples/notification-events/behavior.js',
	];
	for (const file of files) {
		await mkdir(dirname(join(cwd, file)), { recursive: true });
		await copyFile(file, join(cwd, file));
	}
	await mkdir(join(cwd, 'node_modules'), { recursive: true });
	await writeFile(
		join(cwd, 'node_modules/development-only.js'),
		'not public',
	);
	await writeFile(join(cwd, 'examples/authoring-only.json'), 'not public');
	return cwd;
}

async function filesUnder(directory) {
	const entries = await readdir(directory, { withFileTypes: true });
	return (
		await Promise.all(
			entries.map(async (entry) =>
				entry.isDirectory()
					? (await filesUnder(join(directory, entry.name))).map(
							(file) => `${entry.name}/${file}`,
						)
					: [entry.name],
			),
		)
	)
		.flat()
		.sort();
}

describe('public Pages build', () => {
	it('refuses missing declared runtime files without replacing the previous site', async () => {
		const cwd = await fixture();
		try {
			await mkdir(join(cwd, '_site'));
			await writeFile(
				join(cwd, '_site/previous.txt'),
				'retain on failure',
			);
			const path = join(cwd, 'examples/catalog.json');
			const catalog = JSON.parse(await readFile(path, 'utf8'));
			catalog.publicFiles = ['missing-runtime.js'];
			await writeFile(path, JSON.stringify(catalog));
			await expect(buildPages({ cwd })).rejects.toMatchObject({
				code: 'ENOENT',
			});
			expect(
				await readFile(join(cwd, '_site/previous.txt'), 'utf8'),
			).toBe('retain on failure');
		} finally {
			await rm(cwd, { recursive: true });
		}
	});

	it('stages compiled child documents and preserves explicitly declared binary assets', async () => {
		const cwd = await fixture();
		try {
			const path = join(cwd, 'examples/catalog.json');
			const catalog = JSON.parse(await readFile(path, 'utf8'));
			catalog.examples[0].documentPath =
				'../examples/documents/default-counter.html';
			catalog.assets = [
				{ file: 'sample.bin', output: 'examples/assets/sample.bin' },
			];
			await mkdir(join(cwd, 'examples/documents'), { recursive: true });
			await mkdir(join(cwd, 'examples/assets'), { recursive: true });
			await writeFile(
				join(cwd, 'examples/documents/default-counter.html'),
				'<!doctype html><title>Standalone example</title>',
			);
			const bytes = Buffer.from([255, 0, 128, 10]);
			await writeFile(join(cwd, 'examples/assets/sample.bin'), bytes);
			await writeFile(path, JSON.stringify(catalog));
			await buildPages({ cwd });
			expect(
				await readFile(join(cwd, '_site/examples/assets/sample.bin')),
			).toEqual(bytes);
			expect(
				await readFile(
					join(cwd, '_site/examples/documents/default-counter.html'),
					'utf8',
				),
			).toContain('Standalone example');
			catalog.assets[0].output = 'examples/assets/../../package.json';
			await writeFile(path, JSON.stringify(catalog));
			await expect(buildPages({ cwd })).rejects.toThrow(/asset path/i);
		} finally {
			await rm(cwd, { recursive: true });
		}
	});

	it('stages only public demo dependencies and replaces obsolete output', async () => {
		const cwd = await fixture();
		try {
			await mkdir(join(cwd, '_site/node_modules'), { recursive: true });
			await writeFile(
				join(cwd, '_site/node_modules/stale.js'),
				'obsolete',
			);
			await buildPages({ cwd });
			const files = await filesUnder(join(cwd, '_site'));
			expect(
				files.filter((file) => file.startsWith('examples/')),
			).toEqual(['examples/notification-events/behavior.js']);
			expect(
				files.some((file) =>
					/node_modules|catalog\.json|authoring-only/.test(file),
				),
			).toBe(false);
			expect(
				await readFile(join(cwd, '_site/demo/index.html'), 'utf8'),
			).toBe(await readFile(join(cwd, 'demo/index.html'), 'utf8'));
			expect(
				await readFile(
					join(cwd, '_site/examples/notification-events/behavior.js'),
					'utf8',
				),
			).toBe(
				await readFile(
					join(cwd, 'examples/notification-events/behavior.js'),
					'utf8',
				),
			);
			const landing = await readFile(
				join(cwd, '_site/index.html'),
				'utf8',
			);
			expect(landing).toContain('<html lang="en">');
			expect(landing).toContain('href="./demo/index.html"');
			expect(landing).toContain(
				'https://github.com/aarongustafson/form-maxlength-progress/blob/main/examples/README.md',
			);

			for (const name of ['index', 'esm', 'unpkg']) {
				const template = document.createElement('template');
				template.innerHTML = await readFile(
					join(cwd, `_site/demo/${name}.html`),
					'utf8',
				);
				for (const element of template.content.querySelectorAll(
					'[src], link[href]',
				)) {
					const url =
						element.getAttribute('src') ??
						element.getAttribute('href');
					if (/^(?:https?:|data:)/.test(url)) continue;
					await expect(
						readFile(resolve(cwd, '_site/demo', url)),
					).resolves.toBeDefined();
				}
			}
		} finally {
			await rm(cwd, { recursive: true });
		}
	});

	it('rejects behavior paths outside the example tree before replacing a previous build', async () => {
		const cwd = await fixture();
		try {
			await mkdir(join(cwd, '_site'));
			await writeFile(
				join(cwd, '_site/previous.txt'),
				'retain on failure',
			);
			const path = join(cwd, 'examples/catalog.json');
			const catalog = JSON.parse(await readFile(path, 'utf8'));
			catalog.examples.find((example) => example.behavior).behaviorPath =
				'../node_modules/development-only.js';
			await writeFile(path, JSON.stringify(catalog));
			await expect(buildPages({ cwd })).rejects.toThrow(/behavior path/i);
			expect(
				await readFile(join(cwd, '_site/previous.txt'), 'utf8'),
			).toBe('retain on failure');
		} finally {
			await rm(cwd, { recursive: true });
		}
	});
});
