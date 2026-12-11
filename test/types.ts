import { FormMaxlengthProgressElement } from '@aarongustafson/form-maxlength-progress';
import type { FormMaxlengthProgressNotificationEvent } from '@aarongustafson/form-maxlength-progress/form-maxlength-progress.js';

const progress: FormMaxlengthProgressElement = document.createElement(
	'form-maxlength-progress',
);
const resolved: boolean = progress.refresh();
const field: HTMLInputElement | HTMLTextAreaElement | null = progress.field;
const maximum: number | null = progress.maximum;
const remaining: number | null = progress.remaining;
progress.limitReachedMessage = 'Limit reached';
progress.limitExceededMessage = 'Limit exceeded';
const reached: string = progress.limitReachedMessage;
progress.limitReachedMessage = null;
progress.limitExceededMessage = undefined;
progress.addEventListener('form-maxlength-progress:notification', (event) => {
	const notification: FormMaxlengthProgressNotificationEvent = event;
	const amount: number = notification.detail.remaining;
	console.log(amount);
});

// @ts-expect-error Derived state is read-only.
progress.remaining = 2;
// @ts-expect-error The native field reference cannot be assigned.
progress.field = document.createElement('input');
// @ts-expect-error A maximum is configured on the native field.
progress.maximum = 10;

console.log(resolved, field, maximum, remaining, reached);
