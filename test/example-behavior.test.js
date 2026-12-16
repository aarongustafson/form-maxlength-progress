import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { mount } from '../examples/notification-events/behavior.js';

function createExample() {
	const root = document.createElement('section');
	root.innerHTML = readFileSync(
		'examples/notification-events/example.html',
		'utf8',
	);
	return root;
}

function notify(root, message) {
	root.querySelector('form-maxlength-progress').dispatchEvent(
		new CustomEvent('form-maxlength-progress:notification', {
			detail: {
				state: 'near-limit',
				message,
				priority: 'normal',
				remaining: 10,
				maximum: 20,
				field: root.querySelector('textarea'),
			},
		}),
	);
}

describe('shared notification example behavior', () => {
	it('shows notification data as text only within its own example', () => {
		const first = createExample();
		const second = createExample();
		const disposeFirst = mount(first);
		const disposeSecond = mount(second);
		const secondOutput = second.querySelector('#event-output');
		const initialOutput = secondOutput.textContent;

		notify(first, '<strong>Ten characters remaining</strong>');

		expect(
			JSON.parse(first.querySelector('#event-output').textContent),
		).toEqual({
			state: 'near-limit',
			message: '<strong>Ten characters remaining</strong>',
			priority: 'normal',
			remaining: 10,
			maximum: 20,
			field: '#event-message',
		});
		expect(first.querySelector('#event-output strong')).toBeNull();
		expect(secondOutput.textContent).toBe(initialOutput);
		disposeFirst();
		disposeSecond();
	});

	it('stops updating after teardown', () => {
		const root = createExample();
		const dispose = mount(root);
		notify(root, 'Ten characters remaining');
		const output = root.querySelector('#event-output');
		const before = output.textContent;

		dispose();
		notify(root, 'A later notification');

		expect(output.textContent).toBe(before);
	});
});
