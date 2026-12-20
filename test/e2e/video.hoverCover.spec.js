const { test, expect } = require('@playwright/test');

/**
 * A video (YouTube iframe) is hover-selected through the figure's ::after cover. A figure left with
 * `se-figure-selected` while not selected turned the cover off (`pointer-events: none`), so the iframe
 * took the mouse and hover selection never fired: after an undo of a step pushed while it was selected,
 * after loading content saved with the class, or with a stale class on the live figure.
 * A click selection must still open the cover so the video can be used.
 */
const VIDEO = '<iframe src="https://www.youtube.com/embed/aaaaaaaaaaa" width="320" height="180"></iframe>';
const CONTENT = `<p>top text</p>${VIDEO}<p>after text</p>`;

for (const iframe of [false, true]) {
	test.describe(`video hover cover (iframe: ${iframe})`, () => {
		test.beforeEach(async ({ page }) => {
			await page.route('https://www.youtube.com/**', (route) => route.fulfill({ contentType: 'text/html', body: '<body></body>' }));
			await page.goto('/');
			await page.waitForFunction(() => window.editor_root && window.suneditor);
			await page.evaluate(
				async ({ iframe, CONTENT }) => {
					const Video = window.editor_root.$.plugins.video.constructor;
					window.editor_root.destroy();
					document.body.innerHTML = '<div id="video-hover"></div>';
					window.__ed = window.suneditor.create('#video-hover', { plugins: [Video], buttonList: [['video']], iframe, width: '800px', height: '600px' });
					await new Promise((r) => setTimeout(r, 400));
					window.__ed.$.html.set(CONTENT);
					await new Promise((r) => setTimeout(r, 200));
				},
				{ iframe, CONTENT },
			);
		});

		/** Page coordinates of the figure center and the first paragraph */
		const points = (page) =>
			page.evaluate(() => {
				const fc = window.__ed.$.frameContext;
				const off = fc.get('wysiwygFrame').nodeName === 'IFRAME' ? fc.get('wysiwygFrame').getBoundingClientRect() : { left: 0, top: 0 };
				const ww = fc.get('wysiwyg');
				const f = ww.querySelector('figure').getBoundingClientRect();
				const p = ww.querySelector('p').getBoundingClientRect();
				return {
					video: { x: off.left + f.left + f.width / 2, y: off.top + f.top + f.height / 2 },
					text: { x: off.left + p.left + 20, y: off.top + p.top + p.height / 2 },
				};
			});

		/** What the mouse reaches at the figure center, and the selection state */
		const state = (page) =>
			page.evaluate(() => {
				const $ = window.__ed.$;
				const ww = $.frameContext.get('wysiwyg');
				const f = ww.querySelector('figure');
				const r = f.getBoundingClientRect();
				return {
					hit: ww.ownerDocument.elementFromPoint(r.left + 10, r.top + r.height / 2)?.nodeName,
					selected: $.component.isSelected,
					hover: f.classList.contains('se-figure-over-selected'),
				};
			});

		const hover = async (page, p) => {
			await page.mouse.move(p.video.x, p.video.y, { steps: 8 });
			await page.waitForTimeout(150);
		};
		const clickText = async (page, p) => {
			await page.mouse.move(p.text.x, p.text.y, { steps: 8 });
			await page.mouse.click(p.text.x, p.text.y);
			await page.waitForTimeout(200);
		};

		test('a click selection opens the cover', async ({ page }) => {
			const p = await points(page);
			await hover(page, p);
			expect(await state(page)).toMatchObject({ selected: true, hover: true });
			await page.mouse.click(p.video.x, p.video.y);
			await page.waitForTimeout(200);
			expect(await state(page)).toMatchObject({ hit: 'IFRAME', selected: true, hover: false });
		});

		test('hover selects after undoing a step pushed while selected', async ({ page }) => {
			const p = await points(page);
			await hover(page, p);
			await page.mouse.click(p.video.x, p.video.y);
			await page.waitForTimeout(200);
			await page.evaluate(() => window.__ed.$.history.push(false));
			await clickText(page, p);
			await page.keyboard.type('X');
			await page.waitForTimeout(600);
			await page.evaluate(() => window.__ed.$.history.undo());
			await page.waitForTimeout(200);

			expect(await state(page)).toMatchObject({ hit: 'FIGURE', selected: false });
			await hover(page, p);
			expect(await state(page)).toMatchObject({ selected: true, hover: true });
		});

		test('hover selects content saved while it was selected', async ({ page }) => {
			const p = await points(page);
			await hover(page, p);
			await page.mouse.click(p.video.x, p.video.y);
			await page.waitForTimeout(200);
			const saved = await page.evaluate(() => window.__ed.$.html.get());
			await clickText(page, p);
			// content stored by an older version, with the selection classes
			const legacy = saved
				.replace('class="se-component se-video-container', 'class="se-component-selected se-component se-video-container')
				.replace('<figure', '<figure class="se-figure-selected"');
			await page.evaluate((html) => window.__ed.$.html.set(html), legacy);
			await page.waitForTimeout(200);

			expect(await state(page)).toMatchObject({ hit: 'FIGURE', selected: false });
			await hover(page, p);
			expect(await state(page)).toMatchObject({ selected: true, hover: true });
		});

		test('a stale se-figure-selected on an unselected figure keeps the cover', async ({ page }) => {
			const p = await points(page);
			await page.evaluate(() => window.__ed.$.frameContext.get('wysiwyg').querySelector('figure').classList.add('se-figure-selected'));

			expect(await state(page)).toMatchObject({ hit: 'FIGURE', selected: false });
			await hover(page, p);
			expect(await state(page)).toMatchObject({ selected: true, hover: true });
		});
	});
}
