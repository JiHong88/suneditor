const { test, expect } = require('@playwright/test');

for (const iframe of [false, true]) {
	test.describe(`fontSize input (${iframe ? 'iframe' : 'div'})`, () => {
		test.beforeEach(async ({ page }) => {
			await page.goto('/');
			await page.waitForFunction(() => window.editor_root && window.suneditor);
			await page.evaluate(async (iframe) => {
				const FontSize = window.editor_root.$.plugins.fontSize.constructor;
				window.editor_root.destroy();
				document.body.innerHTML = '<div id="font-size-test"></div>';
				await new Promise((resolve) => {
					window.fontSizeEditor = window.suneditor.create('#font-size-test', {
						plugins: [FontSize],
						buttonList: [['fontSize', 'bold']],
						iframe,
						editorStyle: 'font-size: 13px;',
						events: { onload: resolve },
					});
				});
				const $ = window.fontSizeEditor.$;
				$.html.set('<p>before <span style="font-size:20px">hello</span> after</p>');
				$.frameContext.get('wysiwyg').focus();
				const text = $.frameContext.get('wysiwyg').querySelector('span').firstChild;
				$.selection.setRange(text, 2, text, 2);
				$.eventManager.applyTagEffect();
			}, iframe);
			await expect(page.locator('input.__se__font_size')).toHaveValue('20px');
		});

		const state = (page) =>
			page.evaluate(() => {
				const $ = window.fontSizeEditor.$;
				const ww = $.frameContext.get('wysiwyg');
				const range = $.store.get('_range');
				const before = range.cloneRange();
				before.selectNodeContents(ww);
				before.setEnd(range.startContainer, range.startOffset);
				return {
					size: range.startContainer.parentElement.closest('[style*="font-size"]')?.style.fontSize,
					before: before.toString().replace(/\u200B/g, ''),
					selected: range.toString().replace(/\u200B/g, ''),
					text: ww.textContent.replace(/\u200B/g, ''),
				};
			});

		test('retains the caret size when focused without a mouse click', async ({ page }) => {
			const input = page.locator('input.__se__font_size');
			await input.focus();
			await expect(input).toBeFocused();
			await expect(input).toHaveValue('20px');
			expect(await state(page)).toMatchObject({
				size: '20px',
				before: 'before he',
			});
			await input.press('ArrowUp');
			await expect(input).toHaveValue('21px');
			expect(await state(page)).toMatchObject({
				size: '21px',
				before: 'before he',
			});
		});

		test('keeps stepping at the same caret after clicking the input again', async ({ page }) => {
			const input = page.locator('input.__se__font_size');
			await input.click();
			await input.press('ArrowUp');
			await expect(input).toHaveValue('21px');
			await input.click();
			await input.press('ArrowUp');
			await expect(input).toHaveValue('22px');
			await expect(input).toBeFocused();
			expect(await state(page)).toMatchObject({
				size: '22px',
				before: 'before he',
				text: 'before hello after',
			});
		});

		test('applies typed sizes immediately and types at the original caret on Enter', async ({ page }) => {
			const input = page.locator('input.__se__font_size');
			await input.click();
			await input.fill('24');
			await expect(input).toBeFocused();
			await expect(input).toHaveValue('24');
			expect(await state(page)).toMatchObject({
				size: '24px',
				before: 'before he',
				text: 'before hello after',
			});
			await input.press('Enter');
			await page.keyboard.type('X');
			expect(await state(page)).toMatchObject({
				size: '24px',
				text: 'before heXllo after',
			});
		});

		test('returns to the original caret on Enter without changing the size', async ({ page }) => {
			const input = page.locator('input.__se__font_size');
			await input.click();
			await input.press('Enter');
			await expect(input).not.toBeFocused();
			await page.keyboard.type('X');
			expect(await state(page)).toMatchObject({ size: '20px', text: 'before heXllo after' });
		});

		test('clamps an out-of-range typed size on Enter', async ({ page }) => {
			const input = page.locator('input.__se__font_size');
			await input.click();
			await input.fill('100');
			// Out of range: not applied live
			expect(await state(page)).toMatchObject({ size: '20px', before: 'before he' });
			await input.press('Enter');
			await expect(input).toHaveValue('72px');
			expect(await state(page)).toMatchObject({ size: '72px', before: 'before he' });
		});

		test('commits the pending size when another toolbar input is clicked', async ({ page }) => {
			await page.evaluate(() => {
				window.fontSizeEditor.$.toolbar.setButtons([['fontSize'], ['fontSize']]);
				window.fontSizeEditor.$.eventManager.applyTagEffect();
			});
			const inputs = page.locator('input.__se__font_size');
			await inputs.nth(0).click();
			await inputs.nth(0).fill('100');
			await inputs.nth(1).click();
			await expect(inputs.nth(1)).toBeFocused();
			await expect(inputs.nth(0)).toHaveValue('72px');
			expect(await state(page)).toMatchObject({ size: '72px', before: 'before he' });
		});

		test('leaves the caret style intact while the typed number is incomplete', async ({ page }) => {
			const input = page.locator('input.__se__font_size');
			await input.click();
			for (const value of ['', '2', 'invalid']) {
				await input.fill(value);
				await expect(input).toHaveValue(value);
				expect(await state(page)).toMatchObject({
					size: '20px',
					before: 'before he',
					text: 'before hello after',
				});
			}
			await input.fill('24');
			expect(await state(page)).toMatchObject({
				size: '24px',
				before: 'before he',
			});
		});

		test('keeps every input working after rebuilding the toolbar with repeated fontSize buttons', async ({ page }) => {
			await page.evaluate(() => {
				window.fontSizeEditor.$.toolbar.setButtons([['fontSize'], ['fontSize']]);
				window.fontSizeEditor.$.eventManager.applyTagEffect();
			});
			const inputs = page.locator('input.__se__font_size');
			await expect(inputs).toHaveCount(2);
			for (const [index, value] of ['24', '26'].entries()) {
				const input = inputs.nth(index);
				await input.click();
				await input.fill(value);
				await expect(input).toBeFocused();
				expect(await state(page)).toMatchObject({
					size: value + 'px',
					before: 'before he',
					text: 'before hello after',
				});
			}
		});

		test('updates selected text live while preserving the selection', async ({ page }) => {
			await page.evaluate(() => {
				const $ = window.fontSizeEditor.$;
				const text = $.frameContext.get('wysiwyg').querySelector('span').firstChild;
				$.selection.setRange(text, 0, text, 5);
			});
			const input = page.locator('input.__se__font_size');
			await input.click();
			for (const value of ['24', '26']) {
				await input.fill(value);
				await expect(input).toBeFocused();
				expect(await state(page)).toMatchObject({
					size: value + 'px',
					selected: 'hello',
					text: 'before hello after',
				});
			}
		});
	});
}
