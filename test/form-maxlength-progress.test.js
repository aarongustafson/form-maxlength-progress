import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FormMaxlengthProgressElement } from '../form-maxlength-progress.js';

const settle = async () => {
	await new Promise((resolve) => requestAnimationFrame(resolve));
	await Promise.resolve();
};

const createField = ({
	id = 'message',
	maxlength = 20,
	tag = 'textarea',
	type = 'text',
	value = '',
} = {}) => {
	const field = document.createElement(tag);
	field.id = id;
	if (tag === 'input') {
		field.type = type;
	}
	if (maxlength !== null) {
		field.setAttribute('maxlength', String(maxlength));
	}
	field.value = value;
	document.body.append(field);
	return field;
};

const createElement = async (attributes = {}) => {
	const element = document.createElement('form-maxlength-progress');
	for (const [name, value] of Object.entries(attributes)) {
		element.setAttribute(name, value);
	}
	document.body.append(element);
	await settle();
	return element;
};

const getFieldDescription = (field) =>
	document.getElementById(field.getAttribute('aria-describedby'));

describe('FormMaxlengthProgressElement', () => {
	beforeEach(() => {
		document.documentElement.lang = 'en';
	});

	afterEach(() => {
		document.body.replaceChildren();
		vi.restoreAllMocks();
	});

	it('is defined and renders an inline-block host with hidden support', async () => {
		const element = await createElement();

		expect(customElements.get('form-maxlength-progress')).toBe(
			FormMaxlengthProgressElement,
		);
		expect(element.shadowRoot).toBeTruthy();
		expect(getComputedStyle(element).display).toBe('none');

		element.hidden = true;
		expect(getComputedStyle(element).display).toBe('none');
	});

	describe('count state and refresh', () => {
		it('silently synchronizes script changes while keeping state aligned with rendered output', async () => {
			const field = createField({ maxlength: 2, value: 'a' });
			const element = await createElement({
				for: field.id,
				overrun: 'true',
			});
			const notifications = vi.fn();
			element.addEventListener(
				'form-maxlength-progress:notification',
				notifications,
			);
			element.ariaNotify = vi.fn();
			expect(element.field).toBe(field);
			expect(element.maximum).toBe(2);
			expect(element.remaining).toBe(1);

			field.value = 'abcd';
			expect(element.remaining).toBe(1);
			expect(element.refresh()).toBe(true);
			expect(element.remaining).toBe(-2);
			expect(element.proximity).toBe('overrun');
			expect(field.validity.customError).toBe(true);
			expect(
				element.querySelector(
					'[data-form-maxlength-progress-generated-counter]',
				).textContent,
			).toBe('2 characters over the max length.');
			expect(notifications).not.toHaveBeenCalled();
			expect(element.ariaNotify).not.toHaveBeenCalled();
			expect(element.refresh()).toBe(true);

			field.value = 'a';
			field.dispatchEvent(new Event('input'));
			expect(element.remaining).toBe(1);
			expect(field.validity.customError).toBe(false);
		});

		it('clears unresolved and disconnected state, and resolves changed references synchronously', async () => {
			const element = document.createElement('form-maxlength-progress');
			const field = createField({ maxlength: 0 });
			element.htmlFor = field.id;
			expect(element.refresh()).toBe(false);
			expect([element.field, element.maximum, element.remaining]).toEqual(
				[null, null, null],
			);
			document.body.append(element);
			expect(element.refresh()).toBe(true);
			expect([element.field, element.maximum, element.remaining]).toEqual(
				[field, 0, 0],
			);

			const replacement = createField({
				id: 'replacement',
				maxlength: 5,
				value: 'abc',
			});
			element.htmlFor = replacement.id;
			expect(element.refresh()).toBe(true);
			expect([element.field, element.maximum, element.remaining]).toEqual(
				[replacement, 5, 2],
			);
			expect(field.hasAttribute('aria-describedby')).toBe(false);
			element.removeAttribute('for');
			expect(element.refresh()).toBe(false);
			expect([element.field, element.maximum, element.remaining]).toEqual(
				[null, null, null],
			);

			element.htmlFor = replacement.id;
			expect(element.refresh()).toBe(true);
			element.remove();
			expect(element.refresh()).toBe(false);
			expect([element.field, element.maximum, element.remaining]).toEqual(
				[null, null, null],
			);
			await settle();
			expect(element.field).toBeNull();
		});

		it('updates count state after native reset without emitting a notification', async () => {
			const field = createField({ maxlength: 2, value: 'abc' });
			const form = document.createElement('form');
			document.body.append(form);
			form.append(field);
			const element = await createElement({
				for: field.id,
				overrun: 'true',
			});
			const notifications = vi.fn();
			element.addEventListener(
				'form-maxlength-progress:notification',
				notifications,
			);
			expect(element.remaining).toBe(-1);
			form.reset();
			await new Promise((resolve) => setTimeout(resolve, 10));
			expect([element.maximum, element.remaining]).toEqual([2, 2]);
			expect(notifications).not.toHaveBeenCalled();
		});
	});

	it.each([
		['textarea', ''],
		['input', 'text'],
		['input', 'search'],
		['input', 'tel'],
		['input', 'url'],
		['input', 'email'],
		['input', 'password'],
	])('boots for an eligible %s %s field', async (tag, type) => {
		const field = createField({ tag, type });
		const element = await createElement({ for: field.id });

		expect(element.hasAttribute('data-ready')).toBe(true);
		expect(getComputedStyle(element).display).toBe('inline-block');
		expect(element.id).toMatch(/^form-maxlength-progress-/);
		expect(field.getAttribute('aria-describedby')).toBe(
			`${element.id}-description`,
		);
		expect(getFieldDescription(field).textContent).toBe(
			'20 characters allowed',
		);
	});

	it('tracks the actual limit on the generated counter independently of proximity names', async () => {
		const field = createField();
		const element = await createElement({
			for: field.id,
			overrun: 'true',
			'proximity-values': 'target 0%, warning 75%, full 100%, beyond',
		});
		const counter = element.querySelector(
			'[data-form-maxlength-progress-generated-counter]',
		);
		for (const length of [0, 15, 19, 20, 21, 19, 0]) {
			field.value = 'x'.repeat(length);
			field.dispatchEvent(new Event('input'));
			await settle();
			expect(
				counter.hasAttribute('data-form-maxlength-progress-at-limit'),
			).toBe(length >= 20);
		}
	});

	it.each([
		['input', 'number'],
		['input', 'checkbox'],
		['select', ''],
	])('rejects an ineligible %s %s field', async (tag, type) => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		const field = createField({ tag, type });
		const element = await createElement({ for: field.id });

		expect(element.hasAttribute('data-ready')).toBe(false);
		expect(warn).toHaveBeenCalledWith(
			expect.stringMatching(
				/^<form-maxlength-progress> - .+not an eligible field/,
			),
		);
	});

	it('does nothing when the field has no maxlength', async () => {
		const field = createField({ maxlength: null });
		const element = await createElement({ for: field.id });

		expect(element.hasAttribute('data-ready')).toBe(false);
		expect(element.id).toBe('');
		expect(field.hasAttribute('aria-describedby')).toBe(false);
	});

	it.each(['-1', '3.5', 'nope'])(
		'rejects an invalid maxlength value of %s',
		async (maxlength) => {
			const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
			const field = createField({ maxlength });
			const element = await createElement({ for: field.id });

			expect(element.hasAttribute('data-ready')).toBe(false);
			expect(warn).toHaveBeenCalledWith(
				`<form-maxlength-progress> - The associated field has an invalid maxlength value "${maxlength}".`,
			);
		},
	);

	it('generates an ID that does not collide with the document', async () => {
		const collisions = document.createDocumentFragment();
		for (let index = 1; index <= 100; index += 1) {
			const collision = document.createElement('span');
			collision.id = `form-maxlength-progress-${index}`;
			collisions.append(collision);
		}
		document.body.append(collisions);
		const field = createField();
		const element = await createElement({ for: field.id });

		expect(Number(element.id.split('-').at(-1))).toBeGreaterThan(100);
		expect(document.querySelectorAll(`#${element.id}`)).toHaveLength(1);
	});

	it('warns for missing and duplicated field ID refs', async () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		await createElement({ for: 'missing' });

		expect(warn).toHaveBeenCalledWith(
			'<form-maxlength-progress> - The "for" ID reference "missing" does not exist.',
		);

		document.body.replaceChildren();
		createField({ id: 'duplicate' });
		createField({ id: 'duplicate' });
		await createElement({ for: 'duplicate' });

		expect(warn).toHaveBeenCalledWith(
			'<form-maxlength-progress> - The "for" ID reference "duplicate" is duplicated.',
		);
	});

	it('preserves existing descriptions without duplicating its own ID', async () => {
		const field = createField();
		field.setAttribute('aria-describedby', 'hint error');
		const element = await createElement({ for: field.id });

		element.setAttribute('label', 'Changed: {remaining}');
		await settle();

		expect(field.getAttribute('aria-describedby')).toBe(
			`hint error ${element.id}-description`,
		);
		expect(element.hasAttribute('aria-live')).toBe(false);
		expect(element.hasAttribute('aria-atomic')).toBe(false);
	});

	it('preserves properties assigned before connection', async () => {
		const field = createField({ value: 'a' });
		const element = new FormMaxlengthProgressElement();
		element.setAttribute('for', field.id);
		Object.defineProperty(element, 'label', {
			configurable: true,
			value: '{remaining} available',
			writable: true,
		});

		document.body.append(element);
		await settle();

		expect(element.getAttribute('label')).toBe('{remaining} available');
		expect(element.firstElementChild.textContent).toBe('19 available');
		expect(element.firstElementChild.hasAttribute('aria-label')).toBe(
			false,
		);
	});

	it('reassociates and cleans up only its own description', async () => {
		const first = createField({ id: 'first' });
		const second = createField({ id: 'second' });
		first.setAttribute('aria-describedby', 'hint');
		const element = await createElement({ for: first.id });

		element.setAttribute('for', second.id);
		await settle();

		expect(first.getAttribute('aria-describedby')).toBe('hint');
		expect(second.getAttribute('aria-describedby')).toBe(
			`${element.id}-description`,
		);

		element.remove();
		expect(second.hasAttribute('aria-describedby')).toBe(false);
	});

	describe('default counter and labels', () => {
		it('shows the description while empty and the countdown when populated', async () => {
			const field = createField({ maxlength: 20 });
			const element = await createElement({
				for: field.id,
				description: '{maxlength} characters allowed',
				label: '{remaining} left ({maxlength} max)',
			});
			const counter = element.querySelector(
				'[data-form-maxlength-progress-generated-counter]',
			);

			expect(counter.textContent).toBe('20 characters allowed');
			expect(counter.getAttribute('aria-hidden')).toBe('true');
			expect(counter.hasAttribute('aria-label')).toBe(false);
			expect(getFieldDescription(field).textContent).toBe(
				'20 characters allowed',
			);
			expect(getFieldDescription(field).hidden).toBe(true);
			expect(element.children).toHaveLength(2);
			expect(
				element.shadowRoot.querySelector(
					'[data-form-maxlength-progress-status], [data-form-maxlength-progress-alert]',
				),
			).not.toBeNull();

			field.value = 'hello';
			field.dispatchEvent(new Event('input'));
			expect(counter.textContent).toBe('15 left (20 max)');

			field.value = '';
			field.dispatchEvent(new Event('input'));
			expect(counter.textContent).toBe('20 characters allowed');
		});

		it('uses a singular default and supports a custom description', async () => {
			const field = createField({ maxlength: 1 });
			const element = await createElement({
				for: field.id,
			});

			expect(element.description).toBe('{maxlength} characters allowed');
			expect(element.firstElementChild.textContent).toBe(
				'1 character allowed',
			);

			element.description = 'Maximum: {maxlength}';
			await settle();
			expect(element.firstElementChild.textContent).toBe('Maximum: 1');
			expect(getFieldDescription(field).textContent).toBe('Maximum: 1');
		});

		it('creates a Light DOM counter and updates it on input', async () => {
			const field = createField({ maxlength: 10, value: 'abc' });
			const element = await createElement({ for: field.id });
			const counter = element.querySelector(
				'[data-form-maxlength-progress-generated-counter]',
			);

			expect(counter).not.toBeNull();
			expect(counter.textContent).toBe('7 characters remaining');
			expect(counter.getAttribute('aria-hidden')).toBe('true');
			expect(counter.hasAttribute('aria-label')).toBe(false);

			field.value = '123456789';
			field.dispatchEvent(new Event('input', { bubbles: true }));

			expect(counter.textContent).toBe('1 character remaining');
			expect(counter.hasAttribute('aria-label')).toBe(false);
		});

		it('does not touch the static description during field input', async () => {
			const field = createField({ maxlength: 20 });
			const element = await createElement({ for: field.id });
			const counter = element.querySelector(
				'[data-form-maxlength-progress-generated-counter]',
			);
			const description = getFieldDescription(field);
			const mutations = [];
			const observer = new MutationObserver((records) => {
				mutations.push(...records);
			});
			observer.observe(description, {
				characterData: true,
				childList: true,
				subtree: true,
			});

			field.value = 'hello';
			field.dispatchEvent(new Event('input'));
			await Promise.resolve();
			observer.disconnect();

			expect(counter.textContent).toBe('15 characters remaining');
			expect(description.textContent).toBe('20 characters allowed');
			expect(mutations).toHaveLength(0);
		});

		it('uses UTF-16 code units like native maxlength', async () => {
			const field = createField({ maxlength: 4, value: '😀' });
			const element = await createElement({ for: field.id });

			expect(
				element.querySelector(
					'[data-form-maxlength-progress-generated-counter]',
				).textContent,
			).toBe('2 characters remaining');
		});

		it('supports plural-category templates and replaces every placeholder', async () => {
			const field = createField({ maxlength: 3, value: 'ab' });
			const element = await createElement({
				for: field.id,
				label: '{remaining} chars; {remaining} available',
				'label-one': 'Only {remaining} char',
			});
			const counter = element.firstElementChild;

			expect(counter.textContent).toBe('Only 1 char');

			field.value = 'a';
			field.dispatchEvent(new Event('input'));
			expect(counter.textContent).toBe('2 chars; 2 available');
		});

		it('uses Intl.PluralRules categories for the component language', async () => {
			const field = createField({ maxlength: 5, value: 'aa' });
			const element = document.createElement('form-maxlength-progress');
			element.lang = 'pl';
			element.setAttribute('for', field.id);
			element.setAttribute('label', '{remaining} innych');
			element.setAttribute('label-few', '{remaining} znaki');
			document.body.append(element);
			await settle();

			expect(element.firstElementChild.textContent).toBe('3 znaki');
		});

		it('reacts to label attributes and reflected properties', async () => {
			const field = createField({ maxlength: 10, value: 'abc' });
			const element = await createElement({ for: field.id });

			element.label = '{remaining} left';
			await settle();
			expect(element.label).toBe('{remaining} left');
			expect(element.firstElementChild.textContent).toBe('7 left');

			element.labelOne = 'One left';
			expect(element.getAttribute('label-one')).toBe('One left');
			element.labelOne = null;
			expect(element.hasAttribute('label-one')).toBe(false);
		});
	});

	describe('localized messages and live language', () => {
		it('prefers message attributes for milestones and falls back to legacy labels', async () => {
			const field = createField({ maxlength: 2 });
			const element = await createElement({
				for: field.id,
				overrun: 'true',
				'limit-reached-label': 'Legacy reached',
				'limit-reached-message': 'Canonical reached',
				'limit-exceeded-label': 'Legacy exceeded',
			});
			const messages = [];
			element.addEventListener(
				'form-maxlength-progress:notification',
				(event) => messages.push(event.detail.message),
			);
			element.limitExceededMessage = 'Canonical exceeded';
			await settle();
			expect(element.limitReachedMessage).toBe('Canonical reached');
			expect(element.limitReachedLabel).toBe('Legacy reached');
			for (const value of ['ab', 'abc']) {
				field.value = value;
				field.dispatchEvent(new Event('input'));
			}
			expect(messages).toEqual([
				'Canonical reached',
				'Canonical exceeded',
			]);
			element.limitReachedMessage = null;
			element.limitExceededMessage = '';
			expect(element.hasAttribute('limit-exceeded-message')).toBe(false);
			expect(element.limitReachedMessage).toBe('Legacy reached');
			expect(element.limitExceededMessage).toBe('Legacy exceeded');
			field.value = '';
			field.dispatchEvent(new Event('input'));
			field.value = 'abc';
			field.dispatchEvent(new Event('input'));
			expect(messages.at(-1)).toBe('Legacy exceeded');
		});

		it('replays message properties assigned before definition', async () => {
			const field = createField({ maxlength: 2 });
			const element = document.createElement('maxlength-message-upgrade');
			element.setAttribute('for', field.id);
			element.limitReachedMessage = 'Assigned before definition';
			element.limitExceededMessage = 'Exceeded before definition';
			document.body.append(element);
			customElements.define(
				'maxlength-message-upgrade',
				class extends FormMaxlengthProgressElement {},
			);
			await settle();
			expect(element.getAttribute('limit-reached-message')).toBe(
				'Assigned before definition',
			);
			expect(element.getAttribute('limit-exceeded-message')).toBe(
				'Exceeded before definition',
			);
			expect(Object.hasOwn(element, 'limitReachedMessage')).toBe(false);
		});

		it('updates inherited and host plural selection silently and preserves explicit empty language boundaries', async () => {
			const field = createField({ maxlength: 5, value: 'aa' });
			const wrapper = document.createElement('div');
			document.body.append(wrapper);
			const element = await createElement({
				for: field.id,
				label: '{remaining} other',
				'label-few': '{remaining} few',
			});
			wrapper.append(element);
			await settle();
			const counter = element.firstElementChild;
			const notifications = vi.fn();
			element.addEventListener(
				'form-maxlength-progress:notification',
				notifications,
			);
			wrapper.lang = 'pl';
			await settle();
			expect(counter.textContent).toBe('3 few');
			element.lang = 'en';
			await settle();
			expect(counter.textContent).toBe('3 other');
			element.removeAttribute('lang');
			await settle();
			expect(counter.textContent).toBe('3 few');
			wrapper.removeAttribute('lang');
			document.documentElement.lang = 'pl';
			await settle();
			expect(counter.textContent).toBe('3 few');
			wrapper.lang = '';
			await settle();
			const category = new Intl.PluralRules().select(3);
			expect(counter.textContent).toBe(
				`3 ${category === 'few' ? 'few' : 'other'}`,
			);
			expect(notifications).not.toHaveBeenCalled();
		});

		it('caches plural rules and reports malformed language without breaking validation or recovery', async () => {
			const field = createField({ maxlength: 2, value: 'abc' });
			const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
			const PluralRules = Intl.PluralRules;
			const rules = vi
				.spyOn(Intl, 'PluralRules')
				.mockImplementation(function (locale) {
					return new PluralRules(locale);
				});
			const element = await createElement({
				for: field.id,
				overrun: 'true',
				lang: 'en',
				'overrun-label': '{remaining} other',
				'overrun-label-few': '{remaining} few',
			});
			const calls = rules.mock.calls.length;
			element.refresh();
			field.dispatchEvent(new Event('input'));
			expect(rules).toHaveBeenCalledTimes(calls);
			element.lang = 'not_a_language';
			expect(() => element.refresh()).not.toThrow();
			expect(field.validity.customError).toBe(true);
			expect(warn).toHaveBeenCalledWith(
				expect.stringContaining('not_a_language'),
			);
			const warnings = warn.mock.calls.length;
			element.refresh();
			expect(warn).toHaveBeenCalledTimes(warnings);
			field.value = 'abcde';
			element.lang = 'pl';
			element.refresh();
			expect(element.firstElementChild.textContent).toBe('3 few');
			expect(field.validationMessage).toBe('3 few');
			field.value = 'a';
			element.refresh();
			expect(field.validity.customError).toBe(false);
		});
	});

	describe('sparse announcements', () => {
		it('does not create fallback regions when ariaNotify is available', async () => {
			const field = createField({ maxlength: 20 });
			const element = document.createElement('form-maxlength-progress');
			element.ariaNotify = vi.fn();
			element.setAttribute('for', field.id);
			document.body.append(element);
			await settle();

			expect(
				element.shadowRoot.querySelector(
					'[data-form-maxlength-progress-status], [data-form-maxlength-progress-alert]',
				),
			).toBeNull();
			expect(element.children).toHaveLength(2);
		});

		it('uses ariaNotify once when input enters the final ten characters', async () => {
			const field = createField({ maxlength: 20 });
			const element = await createElement({ for: field.id });
			element.ariaNotify = vi.fn();

			field.value = '1234567890';
			field.dispatchEvent(new Event('input'));
			field.value = '12345678901';
			field.dispatchEvent(new Event('input'));

			expect(element.ariaNotify).toHaveBeenCalledTimes(1);
			expect(element.ariaNotify).toHaveBeenCalledWith(
				'10 characters remaining',
				{ priority: 'normal' },
			);
		});

		it('uses a polite status fallback when ariaNotify is unavailable', async () => {
			const field = createField({ maxlength: 20 });
			const element = await createElement({ for: field.id });
			element.ariaNotify = undefined;

			field.value = '1234567890';
			field.dispatchEvent(new Event('input'));

			const status = element.shadowRoot.querySelector(
				'[data-form-maxlength-progress-status]',
			);
			expect(status.getAttribute('role')).toBe('status');
			expect(status.textContent).toBe('10 characters remaining');
		});

		it('uses a high-priority notification at the limit without a near-limit warning', async () => {
			const field = createField({ maxlength: 20 });
			const element = await createElement({ for: field.id });
			element.ariaNotify = vi.fn();
			const handler = vi.fn();
			element.addEventListener(
				'form-maxlength-progress:notification',
				handler,
			);

			field.value = '12345678901234567890';
			field.dispatchEvent(
				new InputEvent('input', {
					bubbles: true,
					data: '12345678901234567890',
					inputType: 'insertFromPaste',
				}),
			);

			expect(element.ariaNotify).toHaveBeenCalledTimes(1);
			expect(element.ariaNotify).toHaveBeenCalledWith(
				'Character limit reached',
				{ priority: 'high' },
			);
			expect(
				element.shadowRoot.querySelector(
					'[data-form-maxlength-progress-alert]',
				),
			).toBeNull();
			expect(handler.mock.calls[0][0].detail).toMatchObject({
				state: 'limit-reached',
				priority: 'high',
				remaining: 0,
				maximum: 20,
				field,
			});
		});

		it('uses a high-priority notification when a paste directly exceeds an overrun-enabled limit', async () => {
			const field = createField({ maxlength: 5 });
			const element = await createElement({
				for: field.id,
				overrun: 'true',
				'limit-exceeded-label': 'Too many characters',
			});
			element.ariaNotify = vi.fn();
			const handler = vi.fn();
			element.addEventListener(
				'form-maxlength-progress:notification',
				handler,
			);

			field.value = '1234567';
			field.dispatchEvent(
				new InputEvent('input', {
					bubbles: true,
					data: '1234567',
					inputType: 'insertFromPaste',
				}),
			);

			expect(element.ariaNotify).toHaveBeenCalledWith(
				'Too many characters',
				{ priority: 'high' },
			);
			expect(handler.mock.calls[0][0].detail).toMatchObject({
				state: 'limit-exceeded',
				priority: 'high',
				remaining: -2,
				maximum: 5,
				field,
			});
			expect(field.getAttribute('aria-invalid')).toBe('true');
		});

		it('handles a zero-character limit without announcing on initialization', async () => {
			const field = createField({ maxlength: 0 });
			const element = await createElement({
				for: field.id,
				overrun: 'true',
			});
			const alert = element.shadowRoot.querySelector(
				'[data-form-maxlength-progress-alert]',
			);

			expect(element.firstElementChild.textContent).toBe(
				'0 characters allowed',
			);
			expect(alert.hidden).toBe(true);

			field.value = 'a';
			field.dispatchEvent(new Event('input'));
			expect(alert.textContent).toBe('Character limit exceeded');
		});

		it('deduplicates and rearms reached-limit alerts', async () => {
			const field = createField({ maxlength: 2 });
			const element = await createElement({
				for: field.id,
				'limit-reached-label': 'Maximum reached',
			});
			const alert = element.shadowRoot.querySelector(
				'[data-form-maxlength-progress-alert]',
			);

			field.value = 'ab';
			field.dispatchEvent(new Event('input'));
			expect(alert.textContent).toBe('Maximum reached');

			field.dispatchEvent(new Event('change'));
			expect(alert.textContent).toBe('Maximum reached');

			field.value = 'a';
			field.dispatchEvent(new Event('input'));
			expect(alert.hidden).toBe(true);

			field.value = 'ab';
			field.dispatchEvent(new Event('input'));
			expect(alert.hidden).toBe(false);
			expect(alert.textContent).toBe('Maximum reached');
		});

		it('announces reached after returning from an overrun', async () => {
			const field = createField({ maxlength: 2 });
			const element = await createElement({
				for: field.id,
				overrun: 'true',
			});
			const alert = element.shadowRoot.querySelector(
				'[data-form-maxlength-progress-alert]',
			);

			field.value = 'ab';
			field.dispatchEvent(new Event('input'));
			expect(alert.textContent).toBe('Character limit reached');

			field.value = 'abc';
			field.dispatchEvent(new Event('input'));
			expect(alert.textContent).toBe('Character limit exceeded');

			field.value = 'ab';
			field.dispatchEvent(new Event('input'));
			expect(alert.textContent).toBe('Character limit reached');
		});

		it('dispatches a bubbling composed event for each notification milestone', async () => {
			const field = createField({ maxlength: 20 });
			const element = await createElement({ for: field.id });
			element.ariaNotify = vi.fn();
			const handler = vi.fn();
			document.body.addEventListener(
				'form-maxlength-progress:notification',
				handler,
			);

			field.value = '1234567890';
			field.dispatchEvent(new Event('input'));

			expect(handler).toHaveBeenCalledTimes(1);
			const [event] = handler.mock.calls[0];
			expect(event.bubbles).toBe(true);
			expect(event.composed).toBe(true);
			expect(event.detail).toEqual({
				state: 'near-limit',
				message: '10 characters remaining',
				priority: 'normal',
				remaining: 10,
				maximum: 20,
				field,
			});
		});

		it('rearms warnings after leaving their range', async () => {
			const field = createField({ maxlength: 20 });
			const element = await createElement({ for: field.id });
			element.ariaNotify = vi.fn();

			field.value = '1234567890';
			field.dispatchEvent(new Event('input'));
			field.value = '12345';
			field.dispatchEvent(new Event('input'));
			field.value = '1234567890';
			field.dispatchEvent(new Event('input'));

			expect(element.ariaNotify).toHaveBeenCalledTimes(2);
		});

		it('warns on the first committed input for a short limit', async () => {
			const field = createField({ maxlength: 5 });
			const element = await createElement({ for: field.id });
			element.ariaNotify = vi.fn();

			field.value = 'a';
			field.dispatchEvent(new Event('input'));

			expect(element.ariaNotify).toHaveBeenCalledWith(
				'4 characters remaining',
				{ priority: 'normal' },
			);

			field.value = '';
			field.dispatchEvent(new Event('input'));
			field.dispatchEvent(new Event('change'));
			expect(element.ariaNotify).toHaveBeenCalledTimes(1);

			field.value = 'a';
			field.dispatchEvent(new Event('input'));
			expect(element.ariaNotify).toHaveBeenCalledTimes(2);
		});

		it('defers notification until IME composition ends', async () => {
			const field = createField({ maxlength: 20 });
			const element = await createElement({ for: field.id });
			element.ariaNotify = vi.fn();

			field.dispatchEvent(new CompositionEvent('compositionstart'));
			field.value = '1234567890';
			field.dispatchEvent(new InputEvent('input', { isComposing: true }));
			expect(element.ariaNotify).not.toHaveBeenCalled();

			field.dispatchEvent(new CompositionEvent('compositionend'));
			expect(element.ariaNotify).toHaveBeenCalledTimes(1);
		});

		it('preserves a newer composition when deferred reset work runs', async () => {
			const field = createField({ maxlength: 20 });
			const form = document.createElement('form');
			document.body.append(form);
			form.append(field);
			const element = await createElement({ for: field.id });
			element.ariaNotify = vi.fn();

			field.dispatchEvent(new CompositionEvent('compositionstart'));
			form.reset();
			field.dispatchEvent(new CompositionEvent('compositionstart'));
			await new Promise((resolve) => setTimeout(resolve, 10));
			field.value = '1234567890';
			field.dispatchEvent(new Event('change'));
			expect(element.ariaNotify).not.toHaveBeenCalled();
			field.dispatchEvent(new CompositionEvent('compositionend'));
			expect(element.ariaNotify).toHaveBeenCalledTimes(1);
		});

		it('ends an older composition after an accepted reset followed by a canceled reset', async () => {
			const field = createField({ maxlength: 20 });
			const form = document.createElement('form');
			document.body.append(form);
			form.append(field);
			const element = await createElement({ for: field.id });
			element.ariaNotify = vi.fn();

			field.dispatchEvent(new CompositionEvent('compositionstart'));
			form.reset();
			form.addEventListener('reset', (event) => event.preventDefault(), {
				once: true,
			});
			form.reset();
			await new Promise((resolve) => setTimeout(resolve, 10));
			field.value = '1234567890';
			field.dispatchEvent(new Event('change'));
			expect(element.ariaNotify).toHaveBeenCalledWith(
				'10 characters remaining',
				{ priority: 'normal' },
			);
		});

		it('cancels pending resets and releases their events when disconnected', async () => {
			const field = createField({ maxlength: 20, value: '1234567890' });
			const form = document.createElement('form');
			document.body.append(form);
			form.append(field);
			const element = await createElement({ for: field.id });
			const update = vi.spyOn(element, '_update');

			form.reset();
			expect(element._resetEvents).toHaveLength(1);
			element.remove();
			expect(element._resetEvents).toEqual([]);
			expect(element._resetTimer).toBeNull();
			await new Promise((resolve) => setTimeout(resolve, 10));
			expect(update).not.toHaveBeenCalled();
			expect(field.hasAttribute('aria-describedby')).toBe(false);
			expect(field.value).toBe('');
			expect(field.maxLength).toBe(20);
		});

		it('handles autofill-style replacement and change events without duplicates', async () => {
			const field = createField({ maxlength: 20, tag: 'input' });
			const element = await createElement({ for: field.id });
			element.ariaNotify = vi.fn();

			field.value = '123456789012345';
			field.dispatchEvent(
				new InputEvent('input', {
					bubbles: true,
					inputType: 'insertReplacementText',
				}),
			);
			field.dispatchEvent(new Event('change', { bubbles: true }));

			expect(element.ariaNotify).toHaveBeenCalledTimes(1);
			expect(element.firstElementChild.textContent).toBe(
				'5 characters remaining',
			);
		});

		it('does not announce initial prefilled values or configuration refreshes', async () => {
			const field = createField({
				maxlength: 20,
				value: '123456789012345',
			});
			const element = document.createElement('form-maxlength-progress');
			element.ariaNotify = vi.fn();
			element.setAttribute('for', field.id);
			document.body.append(element);
			await settle();

			element.label = '{remaining} left';
			await settle();
			expect(element.ariaNotify).not.toHaveBeenCalled();
		});
	});

	describe('authored Light DOM', () => {
		it('updates a counter referenced by a host ID ref', async () => {
			const field = createField({ maxlength: 10, value: 'abc' });
			const element = document.createElement('form-maxlength-progress');
			element.setAttribute('for', field.id);
			element.setAttribute('counter', 'remaining');
			element.innerHTML =
				'<span>Characters: <strong id="remaining">pending</strong></span>';
			document.body.append(element);
			await settle();

			const counter = element.querySelector('#remaining');
			expect(counter.textContent).toBe('7');
			expect(counter.getAttribute('aria-label')).toBe(
				'7 characters remaining',
			);
			expect(
				element.querySelector(
					'[data-form-maxlength-progress-generated-counter]',
				),
			).toBeNull();
		});

		it.each([
			['missing', 'does not exist'],
			['outside', 'is not a descendant'],
			['duplicate', 'is duplicated'],
		])('rejects a counter ID ref that %s', async (scenario, message) => {
			const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
			const field = createField();
			const element = document.createElement('form-maxlength-progress');
			element.setAttribute('for', field.id);
			element.setAttribute('counter', scenario);

			if (scenario === 'outside') {
				const outside = document.createElement('span');
				outside.id = scenario;
				document.body.append(outside);
			} else if (scenario === 'duplicate') {
				element.innerHTML =
					'<span id="duplicate"></span><span id="duplicate"></span>';
			}

			document.body.append(element);
			await settle();

			expect(element.hasAttribute('data-ready')).toBe(false);
			expect(warn).toHaveBeenCalledWith(
				`<form-maxlength-progress> - The "counter" ID reference "${scenario}" ${message}.`,
			);
		});

		it('wires an authored progress element without a counter', async () => {
			const field = createField({ maxlength: 10, value: 'abcd' });
			const element = document.createElement('form-maxlength-progress');
			element.setAttribute('for', field.id);
			element.setAttribute('progress', 'meter');
			element.innerHTML = '<progress id="meter"></progress>';
			document.body.append(element);
			await settle();

			const progress = element.querySelector('progress');
			expect(progress.max).toBe(10);
			expect(progress.value).toBe(4);
			expect(progress.getAttribute('aria-label')).toBe(
				'6 characters remaining',
			);
			expect(progress.hasAttribute('aria-hidden')).toBe(false);
			expect(element.querySelectorAll('progress')).toHaveLength(1);
		});

		it('hides progress semantics when an authored counter is present', async () => {
			const field = createField({ maxlength: 8, value: 'abc' });
			const element = document.createElement('form-maxlength-progress');
			element.setAttribute('for', field.id);
			element.setAttribute('counter', 'remaining');
			element.setAttribute('progress', 'meter');
			element.innerHTML =
				'<span id="remaining"></span><progress id="meter"></progress>';
			document.body.append(element);
			await settle();

			const progress = element.querySelector('progress');
			expect(progress.getAttribute('aria-hidden')).toBe('true');
			expect(progress.hasAttribute('aria-label')).toBe(false);

			field.value = '1234567';
			field.dispatchEvent(new Event('input'));
			expect(progress.value).toBe(7);
			expect(element.querySelector('#remaining').textContent).toBe('1');
		});

		it('rejects a progress ref to a non-progress element', async () => {
			const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
			const field = createField();
			const element = document.createElement('form-maxlength-progress');
			element.setAttribute('for', field.id);
			element.setAttribute('progress', 'meter');
			element.innerHTML = '<div id="meter"></div>';
			document.body.append(element);
			await settle();

			expect(element.hasAttribute('data-ready')).toBe(false);
			expect(warn).toHaveBeenCalledWith(
				'<form-maxlength-progress> - The "progress" ID reference "meter" must reference a <progress> element.',
			);
		});

		it('restores authored hook state when disconnected', async () => {
			const field = createField();
			const element = document.createElement('form-maxlength-progress');
			element.setAttribute('for', field.id);
			element.setAttribute('counter', 'remaining');
			element.setAttribute('progress', 'meter');
			element.innerHTML =
				'<span id="remaining" aria-label="Original">Pending</span>' +
				'<progress id="meter" max="50" value="2" aria-label="Original meter"></progress>';
			document.body.append(element);
			await settle();

			const counter = element.querySelector('#remaining');
			const progress = element.querySelector('#meter');
			element.remove();

			expect(counter.textContent).toBe('Pending');
			expect(counter.getAttribute('aria-label')).toBe('Original');
			expect(progress.getAttribute('max')).toBe('50');
			expect(progress.getAttribute('value')).toBe('2');
			expect(progress.getAttribute('aria-label')).toBe('Original meter');
			expect(progress.hasAttribute('aria-hidden')).toBe(false);
		});
	});

	describe('proximity', () => {
		it.each([
			['', 'far'],
			['1234567', 'far'],
			['12345678', 'close'],
			['123456789', 'close'],
			['1234567890', 'target'],
		])('uses default lower-bound stops for %s', async (value, expected) => {
			const field = createField({ maxlength: 10, value });
			const element = await createElement({ for: field.id });

			expect(element.getAttribute('proximity')).toBe(expected);
		});

		it('supports custom names, counts, decimals, and boundaries', async () => {
			const field = createField({ maxlength: 20, value: '123456789' });
			const element = await createElement({
				for: field.id,
				'proximity-values':
					'safe 0%, notice 42.5%, warning 80%, limit 100%, exceeded',
			});

			expect(element.getAttribute('proximity')).toBe('notice');

			field.value = '1234567890123456';
			field.dispatchEvent(new Event('input'));
			expect(element.getAttribute('proximity')).toBe('warning');

			field.value = '12345678901234567890';
			field.dispatchEvent(new Event('input'));
			expect(element.getAttribute('proximity')).toBe('limit');
		});

		it.each([
			['far 1%, target 100%', 'missing zero'],
			['far 0%, close 75%', 'missing 100'],
			['far 0%, close nope, target 100%', 'malformed pair'],
			['far 0%, close 75%, close 100%', 'duplicate token'],
			['far 0%, close 80%, target 75%, end 100%', 'descending'],
			['far 0%, close 110%, target 100%', 'out of range'],
			['far 0%, over, target 100%', 'non-final bare token'],
			['far 0%, target 100%, over, extra', 'multiple bare tokens'],
			['bad/token 0%, target 100%', 'invalid token'],
		])('rejects the whole invalid configuration: %s', async (value) => {
			const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
			const field = createField({ maxlength: 10, value: '12345678' });
			const element = await createElement({
				for: field.id,
				'proximity-values': value,
			});

			expect(element.getAttribute('proximity')).toBe('close');
			expect(warn).toHaveBeenCalledWith(
				`<form-maxlength-progress> - Invalid proximity-values "${value}"; using defaults.`,
			);
		});

		it('reflects the proximityValues property and reacts to changes', async () => {
			const field = createField({ maxlength: 10, value: '12345678' });
			const element = await createElement({ for: field.id });

			element.proximityValues = 'low 0%, high 50%, max 100%';
			await settle();

			expect(element.proximityValues).toBe('low 0%, high 50%, max 100%');
			expect(element.getAttribute('proximity')).toBe('high');
		});
	});

	describe('overrun', () => {
		it.each(['textarea', 'input'])(
			'keeps over-limit %s values invalid and recovers at the limit',
			async (tag) => {
				const field = createField({ tag, maxlength: 2, value: 'abc' });
				await createElement({
					for: field.id,
					overrun: 'true',
					'overrun-label-one': 'Remove {remaining} character.',
				});

				expect(field.validity.customError).toBe(true);
				expect(field.checkValidity()).toBe(false);
				expect(field.validationMessage).toBe('Remove 1 character.');
				expect(field.value).toBe('abc');

				field.value = 'ab';
				field.dispatchEvent(new Event('input'));
				expect(field.validity.customError).toBe(false);
				expect(field.checkValidity()).toBe(true);
			},
		);

		it('updates validation for changed limits and localized labels', async () => {
			const field = createField({ maxlength: 2, value: 'abcd' });
			const element = await createElement({
				for: field.id,
				overrun: 'true',
			});
			element.overrunLabel = 'Remove {remaining} of {maxlength}.';
			await settle();
			expect(field.validationMessage).toBe('Remove 2 of 2.');

			field.maxLength = 4;
			await settle();
			expect(field.validity.customError).toBe(false);

			field.maxLength = 1;
			await settle();
			expect(field.validationMessage).toBe('Remove 3 of 1.');
		});

		it('preserves pre-existing and replacement application custom errors', async () => {
			const field = createField({ maxlength: 2, value: 'abc' });
			field.setCustomValidity('Application error');
			const element = await createElement({
				for: field.id,
				overrun: 'true',
			});
			expect(field.validationMessage).toBe('Application error');

			field.setCustomValidity('');
			expect(field.validationMessage).toBe(
				'1 character over the max length.',
			);
			field.setCustomValidity('Replacement error');
			field.value = 'a';
			field.dispatchEvent(new Event('change'));
			expect(field.validationMessage).toBe('Replacement error');
			element.remove();
			expect(field.validationMessage).toBe('Replacement error');
		});

		it('restores an authored validity method descriptor and avoids repeated writes', async () => {
			const field = createField({ maxlength: 2, value: 'abc' });
			const method = vi.spyOn(field, 'setCustomValidity');
			const descriptor = Object.getOwnPropertyDescriptor(
				field,
				'setCustomValidity',
			);
			const element = await createElement({
				for: field.id,
				overrun: 'true',
			});
			const calls = method.mock.calls.length;
			field.dispatchEvent(new Event('input'));
			field.dispatchEvent(new Event('change'));
			expect(method).toHaveBeenCalledTimes(calls);

			field.setCustomValidity('Application error');
			element.remove();
			expect(field.validationMessage).toBe('Application error');
			expect(
				Object.getOwnPropertyDescriptor(field, 'setCustomValidity'),
			).toEqual(descriptor);
		});

		it.each(['disable', 'disconnect', 'reassociate'])(
			'clears its own custom error on %s without truncating the value',
			async (action) => {
				const field = createField({ maxlength: 2, value: 'abc' });
				const other = createField({ id: 'other', maxlength: 5 });
				const element = await createElement({
					for: field.id,
					overrun: 'true',
				});
				expect(field.validity.customError).toBe(true);
				if (action === 'disable') element.overrun = false;
				if (action === 'disconnect') element.remove();
				if (action === 'reassociate') element.htmlFor = other.id;
				await settle();
				expect(field.validity.customError).toBe(false);
				expect(field.value).toBe('abc');
				expect(field.maxLength).toBe(2);
			},
		);

		it('synchronizes after form reset and respects cancellation', async () => {
			const field = createField({ maxlength: 2, value: 'abc' });
			const form = document.createElement('form');
			document.body.append(form);
			form.append(field);
			await createElement({ for: field.id, overrun: 'true' });

			form.addEventListener('reset', (event) => event.preventDefault(), {
				once: true,
			});
			form.dispatchEvent(new Event('reset', { cancelable: true }));
			await new Promise((resolve) => setTimeout(resolve, 10));
			expect(field.value).toBe('abc');
			expect(field.validity.customError).toBe(true);

			form.reset();
			await new Promise((resolve) => setTimeout(resolve, 10));
			expect(field.value).toBe('');
			expect(field.validity.customError).toBe(false);
		});

		it('uses UTF-16 code units, including during composition', async () => {
			const field = createField({ maxlength: 1 });
			await createElement({ for: field.id, overrun: 'true' });
			field.dispatchEvent(new Event('compositionstart'));
			field.value = '\u{1F600}';
			field.dispatchEvent(new Event('input'));
			expect(field.validity.customError).toBe(true);
			field.dispatchEvent(new Event('compositionend'));
			field.value = 'a';
			field.dispatchEvent(new Event('input'));
			expect(field.checkValidity()).toBe(true);
		});

		it('refreshes an accepted reset even when a later reset is canceled', async () => {
			const field = createField({ maxlength: 2, value: 'abc' });
			const form = document.createElement('form');
			document.body.append(form);
			form.append(field);
			await createElement({ for: field.id, overrun: 'true' });

			form.reset();
			form.addEventListener('reset', (event) => event.preventDefault(), {
				once: true,
			});
			form.dispatchEvent(new Event('reset', { cancelable: true }));
			await new Promise((resolve) => setTimeout(resolve, 10));

			expect(field.value).toBe('');
			expect(field.validity.customError).toBe(false);
		});

		it.each([
			[null, false],
			['', false],
			['false', false],
			['TRUE', false],
			['true', true],
		])(
			'uses strict string-boolean semantics for %s',
			async (value, enabled) => {
				const field = createField({ maxlength: 5 });
				const attributes = { for: field.id };
				if (value !== null) {
					attributes.overrun = value;
				}
				const element = await createElement(attributes);

				expect(element.overrun).toBe(enabled);
				expect(field.hasAttribute('maxlength')).toBe(!enabled);
			},
		);

		it('moves maxlength, allows a negative count, and caps progress', async () => {
			const field = createField({ maxlength: 5, value: '1234567' });
			const element = document.createElement('form-maxlength-progress');
			element.setAttribute('for', field.id);
			element.setAttribute('overrun', 'true');
			element.setAttribute('counter', 'remaining');
			element.setAttribute('progress', 'meter');
			element.innerHTML =
				'<span id="remaining"></span><progress id="meter"></progress>';
			document.body.append(element);
			await settle();

			expect(field.hasAttribute('maxlength')).toBe(false);
			expect(field.getAttribute('data-maxlength')).toBe('5');
			expect(element.querySelector('#remaining').textContent).toBe('-2');
			expect(
				element.querySelector('#remaining').getAttribute('aria-label'),
			).toBe('2 characters over the max length.');
			expect(element.querySelector('#meter').max).toBe(5);
			expect(element.querySelector('#meter').value).toBe(5);
			expect(element.getAttribute('proximity')).toBe('overrun');
		});

		it('supports localized overrun label categories', async () => {
			const field = createField({ maxlength: 2, value: 'abc' });
			const element = await createElement({
				for: field.id,
				overrun: 'true',
				'overrun-label': '{remaining} too many',
				'overrun-label-one': 'Exactly {remaining} too many',
			});

			expect(element.firstElementChild.textContent).toBe(
				'Exactly 1 too many',
			);

			field.value = 'abcde';
			field.dispatchEvent(new Event('input'));
			expect(element.firstElementChild.textContent).toBe('3 too many');
		});

		it('keeps the last percentage token when custom stops omit overrun', async () => {
			const field = createField({ maxlength: 2, value: 'abc' });
			const element = await createElement({
				for: field.id,
				overrun: 'true',
				'proximity-values': 'safe 0%, limit 100%',
			});

			expect(element.getAttribute('proximity')).toBe('limit');
		});

		it('restores maxlength and a pre-existing data-maxlength on disable', async () => {
			const field = createField({ maxlength: 5 });
			field.setAttribute('data-maxlength', 'author-value');
			const element = await createElement({
				for: field.id,
				overrun: 'true',
			});

			element.overrun = false;
			await settle();

			expect(element.getAttribute('overrun')).toBe('false');
			expect(field.getAttribute('maxlength')).toBe('5');
			expect(field.getAttribute('data-maxlength')).toBe('author-value');
		});

		it('restores maxlength when reassociated or disconnected', async () => {
			const first = createField({ id: 'first', maxlength: 5 });
			const second = createField({ id: 'second', maxlength: 8 });
			const element = await createElement({
				for: first.id,
				overrun: 'true',
			});

			element.htmlFor = second.id;
			await settle();

			expect(first.getAttribute('maxlength')).toBe('5');
			expect(first.hasAttribute('data-maxlength')).toBe(false);
			expect(second.hasAttribute('maxlength')).toBe(false);
			expect(second.getAttribute('data-maxlength')).toBe('8');

			element.remove();
			expect(second.getAttribute('maxlength')).toBe('8');
			expect(second.hasAttribute('data-maxlength')).toBe(false);
		});

		it('hoists a new maxLength property value while overrun is active', async () => {
			const field = createField({ maxlength: 5, value: '123456' });
			const element = await createElement({
				for: field.id,
				overrun: 'true',
			});

			field.maxLength = 10;
			await settle();

			expect(field.hasAttribute('maxlength')).toBe(false);
			expect(field.getAttribute('data-maxlength')).toBe('10');
			expect(getFieldDescription(field).textContent).toBe(
				'10 characters allowed',
			);
			expect(
				element.querySelector(
					'[data-form-maxlength-progress-generated-counter]',
				).textContent,
			).toBe('4 characters remaining');
		});

		it('marks the field aria-invalid only while its value is over the maximum', async () => {
			const field = createField({ maxlength: 5, value: '123456' });
			await createElement({ for: field.id, overrun: 'true' });

			expect(field.getAttribute('aria-invalid')).toBe('true');

			field.value = '12345';
			field.dispatchEvent(new Event('input'));
			expect(field.hasAttribute('aria-invalid')).toBe(false);

			field.value = '1234567';
			field.dispatchEvent(new Event('input'));
			expect(field.getAttribute('aria-invalid')).toBe('true');
		});

		it('does not mark an overlength field invalid when overrun is disabled', async () => {
			const field = createField({ maxlength: 5, value: '123456' });
			await createElement({ for: field.id });

			expect(field.hasAttribute('aria-invalid')).toBe(false);
		});

		it.each(['false', 'grammar'])(
			'restores an authored aria-invalid value of %s',
			async (originalValue) => {
				const field = createField({
					maxlength: 5,
					value: '123456',
				});
				field.setAttribute('aria-invalid', originalValue);
				const element = await createElement({
					for: field.id,
					overrun: 'true',
				});

				expect(field.getAttribute('aria-invalid')).toBe('true');

				element.overrun = false;
				await settle();
				expect(field.getAttribute('aria-invalid')).toBe(originalValue);
			},
		);

		it('restores aria-invalid when disconnected while over the maximum', async () => {
			const field = createField({ maxlength: 5, value: '123456' });
			const element = await createElement({
				for: field.id,
				overrun: 'true',
			});

			element.remove();

			expect(field.hasAttribute('aria-invalid')).toBe(false);
		});
	});

	describe('dynamic lifecycle', () => {
		it('boots when a referenced field is inserted later', async () => {
			const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
			const element = await createElement({ for: 'late-field' });
			expect(element.hasAttribute('data-ready')).toBe(false);

			const field = createField({ id: 'late-field' });
			await settle();

			expect(element.hasAttribute('data-ready')).toBe(true);
			expect(field.getAttribute('aria-describedby')).toBe(
				`${element.id}-description`,
			);
		});

		it('reacts to field maxlength and eligibility changes', async () => {
			const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
			const field = createField({ tag: 'input', maxlength: 10 });
			const element = await createElement({ for: field.id });

			field.setAttribute('maxlength', '5');
			await settle();
			expect(
				element.querySelector(
					'[data-form-maxlength-progress-generated-counter]',
				).textContent,
			).toBe('5 characters allowed');

			field.type = 'number';
			await settle();
			expect(element.hasAttribute('data-ready')).toBe(false);
			expect(field.hasAttribute('aria-describedby')).toBe(false);
		});

		it('follows target ID changes and recovers when the ref is updated', async () => {
			const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
			const field = createField();
			const element = await createElement({ for: field.id });

			field.id = 'renamed';
			await settle();
			expect(element.hasAttribute('data-ready')).toBe(false);

			element.htmlFor = 'renamed';
			await settle();
			expect(element.hasAttribute('data-ready')).toBe(true);
		});

		it('refreshes replaced authored hooks', async () => {
			const field = createField({ maxlength: 10, value: 'abc' });
			const element = document.createElement('form-maxlength-progress');
			element.setAttribute('for', field.id);
			element.setAttribute('counter', 'remaining');
			element.innerHTML = '<span id="remaining">First</span>';
			document.body.append(element);
			await settle();

			const first = element.firstElementChild;
			element.innerHTML = '<strong id="remaining">Second</strong>';
			await settle();

			const replacement = element.querySelector('#remaining');
			expect(first.textContent).toBe('First');
			expect(replacement.textContent).toBe('7');
			expect(replacement.getAttribute('aria-label')).toBe(
				'7 characters remaining',
			);
			expect(getFieldDescription(field)).not.toBeNull();
			expect(getFieldDescription(field).hidden).toBe(true);
			expect(
				element.shadowRoot.querySelector(
					'[data-form-maxlength-progress-status]',
				).isConnected,
			).toBe(true);
			expect(
				element.shadowRoot.querySelector(
					'[data-form-maxlength-progress-alert]',
				).isConnected,
			).toBe(true);
		});

		it('does not duplicate generated UI, descriptions, or listeners after reconnect', async () => {
			const field = createField();
			const element = await createElement({ for: field.id });

			element.remove();
			document.body.append(element);
			await settle();
			field.dispatchEvent(new Event('input'));

			expect(
				element.querySelectorAll(
					'[data-form-maxlength-progress-generated-counter]',
				),
			).toHaveLength(1);
			expect(
				field
					.getAttribute('aria-describedby')
					.split(/\s+/)
					.filter((id) => id === `${element.id}-description`),
			).toHaveLength(1);
		});
	});
});
