import { readFileSync } from 'node:fs';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildExamples, selectSource } from '../scripts/build-examples.js';

async function createFixture(prefix) {
	const root = await mkdtemp(join(tmpdir(), prefix));
	for (const file of [
		'examples',
		'package.json',
		'index.js',
		'define.js',
		'form-maxlength-progress.js',
		'custom-elements.json',
	]) {
		await cp(file, join(root, file), { recursive: true });
	}
	return root;
}

describe('example source compilation', () => {
	it('displays indentation tabs as two spaces without changing tabs inside code', () => {
		const result = selectSource(
			'\t<div>\n\t\t<x-test data-value="a\tb"></x-test>\n\t</div>\n',
			{ language: 'html', highlight: ['L2'] },
			'x-test',
		);
		expect(result.code).toBe(
			'<div>\n  <x-test data-value="a\tb"></x-test>\n</div>',
		);
		expect(result.marked).toBe(
			'&lt;div&gt;\n<mark>  &lt;x-test data-value=&quot;a\tb&quot;&gt;&lt;/x-test&gt;</mark>\n&lt;/div&gt;',
		);
	});

	it('removes only one terminal newline and highlights complete component tags', () => {
		const result = selectSource(
			'<form-maxlength-progress\n for="message">Text</form-maxlength-progress>\n\n',
			{ language: 'html' },
			'form-maxlength-progress',
		);
		expect(result.code).toBe(
			'<form-maxlength-progress\n for="message">Text</form-maxlength-progress>\n',
		);
		expect(result.marked).toContain(
			'<mark>&lt;form-maxlength-progress\n for=&quot;message&quot;&gt;</mark>Text<mark>&lt;/form-maxlength-progress&gt;</mark>',
		);
	});

	it('uses original coordinates for disjoint includes and extra highlights', () => {
		const result = selectSource(
			'<div>\n\t<label>Field</label>\n\t<input />\n</div>\n',
			{
				language: 'html',
				include: ['L2', 'L3'],
				highlight: ['L3'],
			},
			'form-maxlength-progress',
		);
		expect(result.code).toBe('<label>Field</label>\n<input />');
		expect(result.marked).toBe(
			'&lt;label&gt;Field&lt;/label&gt;\n<mark>&lt;input /&gt;</mark>',
		);
		expect(() =>
			selectSource(
				'one\ntwo\n',
				{ include: ['L1'], highlight: ['L2'] },
				'x-test',
			),
		).toThrow(/included/);
		expect(() =>
			selectSource('one\n', { include: ['L2'] }, 'x-test'),
		).toThrow(/range/);
	});

	it('escapes whole-file emphasis rather than interpreting source as markup', () => {
		const result = selectSource(
			'const text = "<script>&";\r\n',
			{ language: 'javascript' },
			'form-maxlength-progress',
		);
		expect(result.marked).toBe(
			'<mark>const text = &quot;&lt;script&gt;&amp;&quot;;</mark>',
		);
	});
});

describe('demo build', () => {
	it('inherits matching page language and direction while retaining translation overrides', async () => {
		const outputs = await buildExamples({ write: false });
		const template = document.createElement('template');
		template.innerHTML = outputs.get('demo/index.html');
		for (const container of template.content.querySelectorAll(
			'#default-counter pre, #default-counter .demo',
		)) {
			expect(container.hasAttribute('lang')).toBe(false);
			expect(container.hasAttribute('dir')).toBe(false);
		}
		expect(
			template.content.querySelector('#arabic-translation .demo').lang,
		).toBe('ar');
		expect(
			template.content.querySelector('#arabic-translation .demo').dir,
		).toBe('rtl');
		expect(
			template.content.querySelector('#french-translation pre').lang,
		).toBe('fr');
		const catalog = JSON.parse(outputs.get('examples/catalog.json'));
		expect(
			catalog.examples.find(({ id }) => id === 'default-counter').lang,
		).toBe('en');
	});

	it('rejects escaping paths and unknown contexts before writing output', async () => {
		const fixture = await createFixture('maxlength-examples-');
		try {
			const indexPath = join(fixture, 'examples/index.json');
			const index = JSON.parse(await readFile(indexPath, 'utf8'));
			index.pages[0].introduction = '../package.json';
			await writeFile(indexPath, JSON.stringify(index));
			await expect(buildExamples({ cwd: fixture })).rejects.toThrow(
				/escapes/,
			);
			delete index.pages[0].introduction;
			await writeFile(indexPath, JSON.stringify(index));
			const examplePath = join(
				fixture,
				'examples/default-counter/example.json',
			);
			const example = JSON.parse(await readFile(examplePath, 'utf8'));
			example.live.context = 'unknown';
			await writeFile(examplePath, JSON.stringify(example));
			await expect(buildExamples({ cwd: fixture })).rejects.toThrow(
				/Unsupported example context/,
			);
		} finally {
			await rm(fixture, { recursive: true });
		}
	});

	it('compiles a titled standalone document without mounting its behavior in the parent', async () => {
		const fixture = await createFixture('maxlength-document-');
		try {
			const path = join(
				fixture,
				'examples/notification-events/example.json',
			);
			const example = JSON.parse(await readFile(path, 'utf8'));
			example.live.context = 'document';
			example.live.registration = 'registration.html';
			example.live.styles = ['document.css'];
			example.frame = {
				title: 'Notification example document',
				openLabel: 'Open the notification example separately',
				height: 480,
			};
			example.storybook = false;
			await writeFile(path, JSON.stringify(example));
			await writeFile(
				join(fixture, 'examples/notification-events/document.css'),
				'.document-only { color: CanvasText; }',
			);
			await writeFile(
				join(fixture, 'examples/notification-events/registration.html'),
				'<script type="module" src="../../define.js"></script>',
			);
			const outputs = await buildExamples({ cwd: fixture, write: false });
			const template = document.createElement('template');
			template.innerHTML = outputs.get('demo/index.html');
			const frame = template.content.querySelector(
				'#notification-events iframe',
			);
			expect(frame.getAttribute('title')).toBe(example.frame.title);
			expect(frame.getAttribute('src')).toBe(
				'../examples/documents/notification-events.html',
			);
			expect(frame.hasAttribute('srcdoc')).toBe(false);
			expect(
				template.content.querySelector('#notification-events .demo a')
					.textContent,
			).toBe(example.frame.openLabel);
			const child = outputs.get(
				'examples/documents/notification-events.html',
			);
			expect(child).toContain('id="event-message"');
			expect(child).toContain('src="../../define.js"');
			expect(child).toContain('../notification-events/behavior.js');
			expect(child).toContain('mount(document.body)');
			expect(child).toContain('.document-only');
			expect(outputs.get('demo/styles.css')).not.toContain(
				'.document-only',
			);
			expect(outputs.get('demo/example-behaviors.js')).not.toContain(
				'notification-events',
			);
			expect(
				JSON.parse(outputs.get('examples/catalog.json')).examples.find(
					({ id }) => id === example.id,
				).documentPath,
			).toBe(frame.getAttribute('src'));

			delete example.frame.title;
			await writeFile(path, JSON.stringify(example));
			await expect(
				buildExamples({ cwd: fixture, write: false }),
			).rejects.toThrow(/frame/i);
		} finally {
			await rm(fixture, { recursive: true });
		}
	});

	it('copies explicit binary assets without exposing authoring files or accepting escaping destinations', async () => {
		const fixture = await createFixture('maxlength-assets-');
		try {
			const path = join(fixture, 'examples/index.json');
			const index = JSON.parse(await readFile(path, 'utf8'));
			index.assets = [
				{ file: 'sample.bin', output: 'examples/assets/sample.bin' },
			];
			await writeFile(path, JSON.stringify(index));
			const bytes = Buffer.from([0, 255, 128, 10]);
			await writeFile(join(fixture, 'examples/sample.bin'), bytes);
			const outputs = await buildExamples({ cwd: fixture, write: false });
			expect(outputs.get('examples/assets/sample.bin')).toEqual(bytes);
			expect(outputs.has('examples/sample.bin')).toBe(false);
			expect(
				JSON.parse(outputs.get('examples/catalog.json')).assets,
			).toEqual(index.assets);
			index.assets[0].output = 'examples/assets/../../package.json';
			await writeFile(path, JSON.stringify(index));
			await expect(
				buildExamples({ cwd: fixture, write: false }),
			).rejects.toThrow(/asset/i);
		} finally {
			await rm(fixture, { recursive: true });
		}
	});

	it('generates all pages with code/live markup, language context, and mounted behavior', async () => {
		const outputs = await buildExamples({ write: false });
		const template = document.createElement('template');
		template.innerHTML = outputs.get('demo/index.html');
		expect(
			template.content.querySelectorAll('.code-demo-pair'),
		).toHaveLength(8);
		expect(
			template.content.querySelectorAll(
				'tabbed-interface[presentation="linear"]',
			),
		).toHaveLength(8);
		expect(
			template.content.querySelector('#arabic-note').closest('.demo').dir,
		).toBe('rtl');
		expect(
			template.content.querySelector('#french-translation pre').lang,
		).toBe('fr');
		expect(
			template.content.querySelector('#french-translation pre').dataset
				.language,
		).toBe('html');
		expect(
			template.content.querySelector('#event-output[aria-live]'),
		).toBeNull();
		expect(outputs.get('demo/example-behaviors.js')).toContain('mount');
		expect(outputs.has('demo/esm.html')).toBe(true);
		expect(outputs.has('demo/unpkg.html')).toBe(true);
		const catalog = JSON.parse(outputs.get('examples/catalog.json'));
		expect(catalog.examples).toHaveLength(10);
		expect(catalog.examples.at(-1).storybook).toBe(false);
		expect(
			catalog.examples.find(({ id }) => id === 'notification-events')
				.behavior,
		).toContain('removeEventListener');
	});

	it('keeps checked-in generated output current', async () => {
		const outputs = await buildExamples({ write: false });
		for (const [file, contents] of outputs) {
			expect(
				readFileSync(file, 'utf8'),
				`${file}: run npm run examples:build`,
			).toBe(contents);
		}
	});
});
