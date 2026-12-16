export function mount(root) {
	const progress = root.querySelector('#event-progress');
	const output = root.querySelector('#event-output');
	if (!progress || !output) {
		throw new Error(
			'The notification example requires its progress and output elements.',
		);
	}

	function showNotification(event) {
		const { state, message, priority, remaining, maximum, field } =
			event.detail;
		output.textContent = JSON.stringify(
			{
				state,
				message,
				priority,
				remaining,
				maximum,
				field: `#${field.id}`,
			},
			null,
			2,
		);
	}

	progress.addEventListener(
		'form-maxlength-progress:notification',
		showNotification,
	);
	return () =>
		progress.removeEventListener(
			'form-maxlength-progress:notification',
			showNotification,
		);
}
