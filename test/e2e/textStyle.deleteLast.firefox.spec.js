/**
 * @fileoverview Regression for #1731: deleting the last character of a text style element.
 *
 * Deleted natively, the browser kept that character's style and re-applied it to the next typed text as its
 * own markup (`<u>`, `<b>`, `<font color>`), and each browser did it differently (Firefox: not for colors, but
 * still after one more Backspace for `<u>`). The editor now removes the emptied element itself, so the next
 * typing follows the surrounding text. Runs on Chromium and Firefox (`.firefox` suffix).
 */
const { test, expect } = require('@playwright/test');

const html = () => document.querySelector('.se-wrapper-wysiwyg').innerHTML.replace(/​/g, '');

async function setCaret(page, content, find) {
	await page.evaluate(
		([h, f]) => {
			const $ = window.editor_root.$;
			$.html.set(h);
			const ww = document.querySelector('.se-wrapper-wysiwyg');
			const walker = document.createTreeWalker(ww, NodeFilter.SHOW_TEXT);
			let n;
			while ((n = walker.nextNode())) {
				const i = n.data.indexOf(f.text);
				if (i > -1) {
					const o = i + f.offset;
					$.focusManager.focus();
					$.selection.setRange(n, o, n, o);
					return;
				}
			}
			throw new Error('text not found: ' + f.text);
		},
		[content, find],
	);
	await page.waitForTimeout(30);
}

async function press(page, key, count = 1) {
	for (let i = 0; i < count; i++) await page.keyboard.press(key);
	await page.waitForTimeout(50);
}

test.beforeEach(async ({ page }) => {
	await page.goto('/');
	await page.waitForFunction(() => window.editor_root !== undefined, { timeout: 15000 });
});

test('Backspace over typed underline text: the next typing is plain', async ({ page }) => {
	await setCaret(page, '<p>abc</p>', { text: 'abc', offset: 3 });
	await page.evaluate(() => document.querySelector('button[data-command="underline"]').click());
	await page.keyboard.type('hello', { delay: 20 });
	expect(await page.evaluate(html)).toBe('<p>abc<u>hello</u></p>');

	await press(page, 'Backspace', 5);
	await page.keyboard.type('xy');
	expect(await page.evaluate(html)).toBe('<p>abcxy</p>');
	await expect(page.locator('button[data-command="underline"]').first()).not.toHaveClass(/active/);
});

test('Backspace over colored text: no <font> comes back', async ({ page }) => {
	await setCaret(page, '<p>abc<span style="color: rgb(255, 0, 0);">hi</span></p>', { text: 'hi', offset: 2 });
	await press(page, 'Backspace', 2);
	await page.keyboard.type('xy');
	expect(await page.evaluate(html)).toBe('<p>abcxy</p>');
});

test('Backspace with the caret after the element (next text start)', async ({ page }) => {
	await setCaret(page, '<p>abc<u>h</u>def</p>', { text: 'def', offset: 0 });
	await press(page, 'Backspace');
	await page.keyboard.type('x');
	expect(await page.evaluate(html)).toBe('<p>abcxdef</p>');
});

test('Delete with the caret before the element (previous text end)', async ({ page }) => {
	await setCaret(page, '<p>abc<u>h</u>def</p>', { text: 'abc', offset: 3 });
	await press(page, 'Delete');
	await page.keyboard.type('x');
	expect(await page.evaluate(html)).toBe('<p>abcxdef</p>');
});

test('Delete with the caret inside the element', async ({ page }) => {
	await setCaret(page, '<p>abc<strong>h</strong>def</p>', { text: 'h', offset: 0 });
	await press(page, 'Delete');
	await page.keyboard.type('x');
	expect(await page.evaluate(html)).toBe('<p>abcxdef</p>');
});

test('nested style elements holding one character are removed together', async ({ page }) => {
	await setCaret(page, '<p>ab<strong><u>h</u></strong>cd</p>', { text: 'h', offset: 1 });
	await press(page, 'Backspace');
	await page.keyboard.type('x');
	expect(await page.evaluate(html)).toBe('<p>abxcd</p>');
});

test('the next typing follows the preceding style', async ({ page }) => {
	await setCaret(page, '<p><strong>ab</strong><u>h</u></p>', { text: 'h', offset: 1 });
	await press(page, 'Backspace');
	await page.keyboard.type('x');
	expect(await page.evaluate(html)).toBe('<p><strong>abx</strong></p>');
});

test('a line holding only the element becomes an empty line', async ({ page }) => {
	await setCaret(page, '<p>top</p><p><u>h</u></p>', { text: 'h', offset: 1 });
	await press(page, 'Backspace');
	expect(await page.evaluate(() => document.querySelector('.se-wrapper-wysiwyg').children[1].innerHTML)).toBe('<br>');
	await page.keyboard.type('x');
	const line = await page.evaluate(() => {
		const p = document.querySelector('.se-wrapper-wysiwyg').children[1];
		return { text: p.textContent.replace(/\u200B/g, ''), styled: !!p.querySelector('u, font, b') };
	});
	expect(line).toEqual({ text: 'x', styled: false });
});

test('deleting a character that is not the last one stays native', async ({ page }) => {
	await setCaret(page, '<p>ab<u>hi</u></p>', { text: 'hi', offset: 2 });
	await press(page, 'Backspace');
	await page.keyboard.type('x');
	expect(await page.evaluate(html)).toBe('<p>ab<u>hx</u></p>');
});

test('undo restores the removed element', async ({ page }) => {
	await setCaret(page, '<p>ab<u>h</u></p>', { text: 'h', offset: 1 });
	await press(page, 'Backspace');
	expect(await page.evaluate(html)).toBe('<p>ab</p>');
	await page.waitForTimeout(500);
	await page.evaluate(() => window.editor_root.$.history.undo());
	expect(await page.evaluate(html)).toBe('<p>ab<u>h</u></p>');
});

test('an emptied soft-break row stays and takes the typing', async ({ page }) => {
	await setCaret(page, '<p>ab<br><u>h</u></p>', { text: 'h', offset: 1 });
	await press(page, 'Backspace');
	await page.keyboard.type('x');
	const p = await page.evaluate(() => {
		const line = document.querySelector('.se-wrapper-wysiwyg p');
		return { html: line.innerHTML.replace(/​/g, ''), styled: !!line.querySelector('u, font, b') };
	});
	expect(p.html).toMatch(/^ab<br>x/);
	expect(p.styled).toBe(false);
});

test('word deletion with a modifier stays native', async ({ page }) => {
	await setCaret(page, '<p>one two<u>x</u></p>', { text: 'x', offset: 1 });
	await press(page, process.platform === 'darwin' ? 'Alt+Backspace' : 'Control+Backspace');
	expect(await page.evaluate(html)).toMatch(/^<p>one(?: |&nbsp;)<\/p>$/);
});
