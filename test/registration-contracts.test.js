import { readFileSync } from 'node:fs';
import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => {
	vi.unstubAllGlobals();
	vi.resetModules();
});

it('keeps class-only imports separate from guarded automatic registration', async () => {
	const registry = { get: vi.fn(), define: vi.fn() };
	vi.stubGlobal('window', { customElements: registry });
	await import('../index.js');
	expect(registry.define).not.toHaveBeenCalled();

	const { defineFormMaxlengthProgress } = await import('../define.js');
	expect(registry.define).toHaveBeenCalledWith(
		'form-maxlength-progress',
		expect.any(Function),
	);
	registry.get.mockReturnValue(class ExistingElement {});
	expect(defineFormMaxlengthProgress()).toBe(true);
	expect(registry.define).toHaveBeenCalledTimes(1);
	vi.stubGlobal('window', undefined);
	expect(defineFormMaxlengthProgress()).toBe(false);
});

it('ships the registration declaration and describes every package entry point', () => {
	const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
	const manifest = JSON.parse(readFileSync('custom-elements.json', 'utf8'));
	const entry = pkg.exports['./define.js'];
	expect(entry.types).toBeDefined();
	expect(pkg.files).toContain(entry.types.replace('./', ''));
	expect(readFileSync(entry.types, 'utf8')).toContain(
		'defineFormMaxlengthProgress',
	);
	for (const path of [
		'index.js',
		'define.js',
		'form-maxlength-progress.js',
	]) {
		const module = manifest.modules.find((module) => module.path === path);
		expect(module, path).toBeDefined();
		expect(module.exports.length).toBeGreaterThan(0);
	}
});

it('identifies the native lang attribute origin in the manifest', () => {
	const manifest = JSON.parse(readFileSync('custom-elements.json', 'utf8'));
	const module = manifest.modules.find(
		(module) => module.path === 'form-maxlength-progress.js',
	);
	const declaration = module.declarations.find(
		(declaration) => declaration.name === 'FormMaxlengthProgressElement',
	);
	const lang = declaration.attributes.find(
		(attribute) => attribute.name === 'lang',
	);
	expect(lang.inheritedFrom).toEqual({
		name: 'HTMLElement',
		package: 'global:',
	});
});
