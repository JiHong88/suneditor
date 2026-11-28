const { test, expect } = require('@playwright/test');

for (const iframe of [false, true]) {
	test.describe(`shared toolbar input (${iframe ? 'iframe' : 'div'})`, () => {
		test.beforeEach(async ({ page }) => {
			await page.goto('/');
			await page.waitForFunction(() => window.editor_root && window.suneditor);
			await page.evaluate(async (iframe) => {
				const FontSize = window.editor_root.$.plugins.fontSize.constructor;
				const PageNavigator = window.editor_root.$.plugins.pageNavigator.constructor;
				const PluginInput = Object.getPrototypeOf(FontSize);
				class TestSize extends PluginInput {
					static key = 'testSize';
					static className = 'se-btn-select se-btn-input';
					constructor(kernel) {
						super(kernel);
						this.title = 'Test size';
						this.inner = '<input class="test-size" type="text" style="width:72px">';
						this.calls = 0;
					}
					active(element, target) {
						const input = target.parentElement.querySelector('input.test-size');
						if (!element) {
							input.value = '13px';
							return false;
						}
						if (!element.style.fontSize) return false;
						input.value = element.style.fontSize;
						return true;
					}
					apply(value) {
						const size = Number.parseFloat(value);
						if (!Number.isFinite(size) || size < 8 || size > 72) return;
						const span = this.$.frameContext.get('_wd').createElement('span');
						span.style.fontSize = size + 'px';
						this.$.inline.apply(span, {
							stylesToModify: ['font-size'],
							nodesToRemove: null,
							strictRemove: null,
						});
					}
					toolbarInput({ value }) {
						this.lastInput = value;
						this.calls++;
						this.apply(value);
					}
					toolbarInputChange({ value }) {
						this.apply(value);
					}
					toolbarInputKeyDown({ target, event }) {
						if (event.code !== 'ArrowUp') return;
						event.preventDefault();
						target.value = Number.parseFloat(target.value) + 1 + 'px';
						this.apply(target.value);
					}
				}
				window.editor_root.destroy();
				document.body.innerHTML = '<input id="outside"><div id="input-test"></div>';
				await new Promise((resolve) => {
					window.inputEditor = window.suneditor.create('#input-test', {
						plugins: [FontSize, PageNavigator, TestSize],
						buttonList: [['fontSize', 'testSize', 'pageNavigator', 'bold']],
						iframe,
						editorStyle: 'font-size: 13px;',
						statusbar_showPathLabel: true,
						events: { onload: resolve },
					});
				});
				const $ = window.inputEditor.$;
				$.html.set('<p>before <strong><span style="font-size:20px">hello</span></strong> after</p>');
				$.frameContext.get('wysiwyg').focus();
				const text = $.frameContext.get('wysiwyg').querySelector('span').firstChild;
				$.selection.setRange(text, 2, text, 2);
				$.eventManager.applyTagEffect();
			}, iframe);
		});

		const state = (page) =>
			page.evaluate(() => {
				const $ = window.inputEditor.$;
				const ww = $.frameContext.get('wysiwyg');
				const range = $.store.get('_range');
				const before = range.cloneRange();
				before.selectNodeContents(ww);
				before.setEnd(range.startContainer, range.startOffset);
				return {
					path: $.frameContext.get('navigation').textContent,
					nodes: $.store.get('currentNodes'),
					size: range.startContainer.parentElement.closest('[style*="font-size"]')?.style.fontSize,
					before: before.toString().replace(/\u200B/g, ''),
					text: ww.textContent.replace(/\u200B/g, ''),
					calls: $.plugins.testSize.calls,
					lastInput: $.plugins.testSize.lastInput,
				};
			});

		for (const plugin of ['fontSize', 'testSize', 'pageNavigator']) {
			test(`${plugin}: keeps the editor path when selection changes while the input is focused`, async ({
				page,
			}) => {
				const before = await state(page);
				const input = page.locator(`input[data-command="${plugin}"]`);
				await input.focus();
				// A selection resync can run while a toolbar input owns focus.
				await page.evaluate(() => {
					window.inputEditor.$.selection.init();
					window.inputEditor.$.eventManager.applyTagEffect();
				});
				await expect(input).toBeFocused();
				const after = await state(page);
				expect(after.path).toBe(before.path);
				expect(after.nodes).toEqual(before.nodes);
				expect(after.before).toBe('before he');
				if (plugin !== 'pageNavigator') {
					await expect(input).toHaveValue('20px');
					await input.press('ArrowUp');
					await expect(input).toBeFocused();
					expect(await state(page)).toMatchObject({ size: '21px', before: 'before he' });
				}
			});
		}

		test('custom input gets live changes, focus and caret preservation without plugin-specific guards', async ({
			page,
		}) => {
			const input = page.locator('input[data-command="testSize"]');
			await input.focus();
			await expect(input).toHaveValue('20px');
			await input.fill(' 24 ');
			await expect(input).toBeFocused();
			await expect(input).toHaveValue(' 24 ');
			expect(await state(page)).toMatchObject({ size: '24px', before: 'before he', calls: 1, lastInput: ' 24 ' });
			await input.press('ArrowUp');
			await input.click();
			await input.press('ArrowUp');
			await expect(input).toBeFocused();
			await expect(input).toHaveValue('26px');
			expect(await state(page)).toMatchObject({ size: '26px', before: 'before he' });
			await input.press('Enter');
			await page.keyboard.type('X');
			expect(await state(page)).toMatchObject({ size: '26px', text: 'before heXllo after' });
		});

		test('resumes active value updates after Enter leaves the input', async ({ page }) => {
			const input = page.locator('input[data-command="testSize"]');
			await input.focus();
			await input.fill('24');
			await expect(input).toHaveValue('24');
			await input.press('Enter');
			await expect(input).not.toBeFocused();
			await expect(input).toHaveValue('24px');
			expect(await state(page)).toMatchObject({ size: '24px', before: 'before he' });
		});

		test('keeps input focus when IME confirmation Enter follows compositionend', async ({ page }) => {
			const input = page.locator('input[data-command="testSize"]');
			await input.focus();
			await input.evaluate((element) => {
				element.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
				element.value = '24';
				element.dispatchEvent(
					new InputEvent('input', { bubbles: true, isComposing: true, inputType: 'insertCompositionText', data: '24' }),
				);
				// Safari can dispatch the confirmation key after compositionend.
				element.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: '24' }));
				element.dispatchEvent(
					new KeyboardEvent('keydown', {
						bubbles: true,
						cancelable: true,
						code: 'Enter',
						key: 'Enter',
						keyCode: 229,
						isComposing: false,
					}),
				);
			});
			await expect(input).toBeFocused();
			await expect(input).toHaveValue('24');
			expect(await state(page)).toMatchObject({ size: '20px', before: 'before he', calls: 0 });

			await input.press('Enter');
			expect(await state(page)).toMatchObject({ size: '24px', before: 'before he' });
			await page.keyboard.type('X');
			expect(await state(page)).toMatchObject({ size: '24px', text: 'before heXllo after' });
		});

		test('keeps the editor caret through native IME composition and Enter', async ({ page, browserName }) => {
			test.skip(browserName !== 'chromium', 'Native IME injection uses Chromium CDP');
			const input = page.locator('input[data-command="testSize"]');
			await input.focus();
			await input.evaluate((element) => element.select());
			const session = await page.context().newCDPSession(page);
			try {
				await session.send('Input.imeSetComposition', { text: '24', selectionStart: 2, selectionEnd: 2 });
				await expect(input).toHaveValue('24');
				expect(await state(page)).toMatchObject({ size: '20px', before: 'before he', calls: 0 });

				await session.send('Input.insertText', { text: '24' });
				await expect(input).toBeFocused();
				await expect(input).toHaveValue('24');

				await input.press('Enter');
				expect(await state(page)).toMatchObject({ size: '24px', before: 'before he' });
				await page.keyboard.type('X');
				expect(await state(page)).toMatchObject({ size: '24px', text: 'before heXllo after' });
			} finally {
				await session.detach();
			}
		});

		test('keeps the caret when Tab moves between different input plugins', async ({ page }) => {
			const input = page.locator('input[data-command="testSize"]');
			await input.focus();
			await input.fill('24');
			await input.press('Tab');
			await expect(page.locator('input[data-command="pageNavigator"]')).toBeFocused();
			const fontSize = page.locator('input[data-command="fontSize"]');
			await fontSize.focus();
			await expect(fontSize).toHaveValue('24px');
			await fontSize.press('ArrowUp');
			await expect(fontSize).toBeFocused();
			expect(await state(page)).toMatchObject({ size: '25px', before: 'before he' });
		});

		test('custom live handler survives toolbar rebuilds without duplicate callbacks', async ({ page }) => {
			await page.evaluate(() => {
				for (let i = 0; i < 5; i++) window.inputEditor.$.toolbar.setButtons([['testSize', 'bold']]);
				window.inputEditor.$.eventManager.applyTagEffect();
			});
			const input = page.locator('input[data-command="testSize"]');
			await input.click();
			await input.fill('24');
			expect(await state(page)).toMatchObject({ size: '24px', before: 'before he', calls: 1 });
			await input.fill('26');
			expect(await state(page)).toMatchObject({ size: '26px', before: 'before he', calls: 2 });
		});
	});
}
