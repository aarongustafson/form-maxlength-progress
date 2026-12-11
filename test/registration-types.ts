import { defineFormMaxlengthProgress } from '@aarongustafson/form-maxlength-progress/define.js';

const registered: boolean = defineFormMaxlengthProgress();
const host = document.createElement('form-maxlength-progress');
const resolved: boolean = host.refresh();
const remaining: number | null = host.remaining;
host.addEventListener('form-maxlength-progress:notification', (event) => {
	const message: string = event.detail.message;
	console.log(message);
});
console.log(registered, resolved, remaining);
