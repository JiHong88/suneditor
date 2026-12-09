const { test, expect } = require('@playwright/test');

test('first Tab after creating multiple editors starts at the first page control', async ({ page, browser }) => {
	await page.goto('/');
	await page.evaluate(async () => {
		const first = document.createElement('input');
		first.id = 'first-control';
		first.setAttribute('aria-label', 'Before the editors');
		document.body.insertBefore(first, document.getElementById('host'));
		const targets = [document.createElement('textarea'), document.createElement('textarea')];
		document.getElementById('host').append(...targets);
		await Promise.all(targets.map((target) => window.createBrowserEditor({ target })));
		document.addEventListener(
			'keydown',
			(event) => {
				window.firstTabEvent = { key: event.key, trusted: event.isTrusted, target: event.target.tagName };
			},
			{ once: true },
		);
	});

	// Do not click, focus or reset the selection: that masks the probe's native Tab starting point.
	expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
	await page.keyboard.press('Tab');
	console.log(
		JSON.stringify({
			browser: browser.version(),
			observation: await page.evaluate(() => ({
				active: document.activeElement.tagName,
				id: document.activeElement.id,
				hasFocus: document.hasFocus(),
				keydown: window.firstTabEvent,
			})),
		}),
	);
	await expect(page.locator('#first-control')).toBeFocused();
});

test('initializing multiple editors restores an already focused page input', async ({ page }) => {
	await page.goto('/');
	await page.evaluate(() => {
		const input = document.createElement('input');
		input.id = 'focused-control';
		document.body.prepend(input);
	});
	await page.locator('#focused-control').click();
	await page.evaluate(async () => {
		await window.createBrowserEditor();
		await window.createBrowserEditor();
	});
	await expect(page.locator('#focused-control')).toBeFocused();
	await page.keyboard.type('restored');
	await expect(page.locator('#focused-control')).toHaveValue('restored');
});

test('Enter still inserts one paragraph per press after multiple editor initialization', async ({ page }) => {
	await page.goto('/');
	await page.evaluate(async () => {
		await window.createBrowserEditor({ value: '<p><br></p>' });
		await window.createBrowserEditor({ value: '<p><br></p>' });
	});
	const roots = page.locator('#host .se-wrapper-wysiwyg');
	await roots.first().click();
	await page.keyboard.press('Enter');
	await expect(roots.first().locator(':scope > p')).toHaveCount(2);
	await page.keyboard.press('Enter');
	await expect(roots.first().locator(':scope > p')).toHaveCount(3);
	await expect(roots.nth(1).locator(':scope > p')).toHaveCount(1);
	await expect(roots).toHaveCount(2);
	await roots.nth(1).click();
	await page.keyboard.press('Enter');
	await expect(roots.nth(1).locator(':scope > p')).toHaveCount(2);
	await expect(roots.first().locator(':scope > p')).toHaveCount(3);
	await expect(roots.nth(1)).toBeFocused();
});
