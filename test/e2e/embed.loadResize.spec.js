const { test, expect } = require('@playwright/test');

/**
 * An embed rendered by a script (e.g. a tweet: widgets.js replaces the blockquote with a sized iframe)
 * changes size after insert. If it is selected, the selection frame and controller must follow the new size.
 */
const QUOTE = '<blockquote class="twitter-tweet"><p>hi</p><a href="https://twitter.com/jack/status/20">March 21, 2006</a></blockquote>';
const WIDGET =
	'<div class="twitter-tweet twitter-tweet-rendered"><iframe src="https://platform.twitter.com/embed/Tweet.html?id=20" style="display:block;width:400px;height:500px;border:0"></iframe></div>';

for (const iframe of [false, true]) {
	for (const selected of [true, false]) {
		test(`embed load resize (iframe: ${iframe}, selected: ${selected})`, async ({ page }) => {
			const errors = [];
			page.on('pageerror', (error) => errors.push(error.message));
			await page.route('https://platform.twitter.com/**', (route) => route.fulfill({ contentType: 'text/html', body: '' }));
			await page.goto('/');
			await page.waitForFunction(() => window.editor_root && window.suneditor);

			const result = await page.evaluate(
				async ({ iframe, selected, QUOTE, WIDGET }) => {
					const wait = (ms) => new Promise((r) => setTimeout(r, ms));
					const Embed = window.editor_root.$.plugins.embed.constructor;
					window.editor_root.destroy();
					document.body.innerHTML = '<div id="embed-load"></div>';
					const editor = window.suneditor.create('#embed-load', {
						plugins: [Embed], buttonList: [['embed']], iframe, iframe_cssFileName: [], allowedClassName: '.+', width: '800px',
					});
					await wait(400);
					const $ = editor.$;
					$.html.set('<p>before</p>');
					const ww = $.frameContext.get('wysiwyg');
					const t = ww.querySelector('p').firstChild;
					$.selection.setRange(t, 6, t, 6);

					$.plugins.embed.modal.isUpdate = false;
					await $.plugins.embed.submitSRC(QUOTE);
					const cover = ww.querySelector('.se-embed-container figure');
					await wait(50);
					if (selected) {
						$.component.select(cover.querySelector('blockquote'), 'embed');
						await wait(50);
					} else {
						$.component.deselect();
					}

					// the widget script renders the tweet
					cover.querySelector('blockquote').outerHTML = WIDGET;
					await wait(300);

					const frame = $.frameContext.get('_figure').main;
					return {
						isSelected: $.component.isSelected,
						target: $.component.currentTarget?.nodeName || null,
						targetConnected: !!$.component.currentTarget?.isConnected,
						frame: [parseFloat(frame.style.width), parseFloat(frame.style.height), frame.style.display],
						cover: [cover.offsetWidth, cover.offsetHeight],
					};
				},
				{ iframe, selected, QUOTE, WIDGET },
			);

			expect(errors).toEqual([]);
			// the rendered widget's size (the figure is full width without the contents css in iframe mode)
			expect(result.cover[1]).toBe(500);
			if (selected) {
				expect(result.isSelected).toBe(true);
				expect(result.target).toBe('DIV'); // the widget wrapper, the figure's child (as a click selects it)
				expect(result.targetConnected).toBe(true);
				expect(result.frame).toEqual([...result.cover, 'block']);
			} else {
				expect(result.isSelected).toBe(false);
				expect(result.frame[2]).not.toBe('block');
			}
		});
	}
}

test('embed load resize while its edit modal is open keeps the inputs and fits on close', async ({ page }) => {
	const errors = [];
	page.on('pageerror', (error) => errors.push(error.message));
	await page.route('https://platform.twitter.com/**', (route) => route.fulfill({ contentType: 'text/html', body: '' }));
	await page.goto('/');
	await page.waitForFunction(() => window.editor_root && window.suneditor);

	const result = await page.evaluate(
		async ({ QUOTE, WIDGET }) => {
			const wait = (ms) => new Promise((r) => setTimeout(r, ms));
			const Embed = window.editor_root.$.plugins.embed.constructor;
			window.editor_root.destroy();
			document.body.innerHTML = '<div id="embed-load"></div>';
			const editor = window.suneditor.create('#embed-load', {
				plugins: [Embed], buttonList: [['embed']], allowedClassName: '.+', width: '800px',
			});
			await wait(400);
			const $ = editor.$;
			$.html.set('<p>before</p>');
			const ww = $.frameContext.get('wysiwyg');
			const t = ww.querySelector('p').firstChild;
			$.selection.setRange(t, 6, t, 6);

			const embed = $.plugins.embed;
			embed.modal.isUpdate = false;
			await embed.submitSRC(QUOTE);
			const cover = ww.querySelector('.se-embed-container figure');
			await wait(50);
			$.component.select(cover.querySelector('blockquote'), 'embed');
			await wait(50);
			embed.componentEdit();
			embed.inputX.value = '321px';

			cover.querySelector('blockquote').outerHTML = WIDGET;
			await wait(300);
			const inputAfterRender = embed.inputX.value;

			embed.modal.close();
			await wait(100);
			const frame = $.frameContext.get('_figure').main;
			return {
				inputAfterRender,
				target: $.component.currentTarget?.nodeName,
				targetConnected: !!$.component.currentTarget?.isConnected,
				frame: [parseFloat(frame.style.width), parseFloat(frame.style.height)],
				cover: [cover.offsetWidth, cover.offsetHeight],
			};
		},
		{ QUOTE, WIDGET },
	);

	expect(errors).toEqual([]);
	expect(result.inputAfterRender).toBe('321px');
	expect(result.target).toBe('DIV');
	expect(result.targetConnected).toBe(true);
	expect(result.frame).toEqual(result.cover);
});

test('embed rendered during a handle resize keeps the selection on the rendered element', async ({ page }) => {
	const errors = [];
	page.on('pageerror', (error) => errors.push(error.message));
	await page.route('https://platform.twitter.com/**', (route) => route.fulfill({ contentType: 'text/html', body: '' }));
	await page.goto('/');
	await page.waitForFunction(() => window.editor_root && window.suneditor);

	await page.evaluate(async (QUOTE) => {
		const wait = (ms) => new Promise((r) => setTimeout(r, ms));
		const Embed = window.editor_root.$.plugins.embed.constructor;
		window.editor_root.destroy();
		document.body.innerHTML = '<div id="embed-load"></div>';
		const editor = (window.__embedEditor = window.suneditor.create('#embed-load', {
			plugins: [Embed], buttonList: [['embed']], allowedClassName: '.+', width: '800px',
		}));
		await wait(400);
		const $ = editor.$;
		$.html.set('<p>before</p>');
		const ww = $.frameContext.get('wysiwyg');
		const t = ww.querySelector('p').firstChild;
		$.selection.setRange(t, 6, t, 6);
		$.plugins.embed.modal.isUpdate = false;
		await $.plugins.embed.submitSRC(QUOTE);
		await wait(50);
		$.component.select(ww.querySelector('.se-embed-container blockquote'), 'embed');
		await wait(100);
	}, QUOTE);

	const handle = page.locator('.se-resizing-container .se-resize-dot > span.br').first();
	const box = await handle.boundingBox();
	await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
	await page.mouse.down();
	await page.mouse.move(box.x + 40, box.y + 30, { steps: 4 });

	// the widget renders mid-drag
	await page.evaluate((WIDGET) => {
		const ww = window.__embedEditor.$.frameContext.get('wysiwyg');
		ww.querySelector('.se-embed-container blockquote').outerHTML = WIDGET;
	}, WIDGET);
	await page.waitForTimeout(200);
	await page.mouse.up();
	await page.waitForTimeout(300);

	const result = await page.evaluate(() => {
		const $ = window.__embedEditor.$;
		const frame = $.frameContext.get('_figure').main;
		const cover = $.frameContext.get('wysiwyg').querySelector('.se-embed-container figure');
		return {
			isSelected: $.component.isSelected,
			target: $.component.currentTarget?.nodeName,
			targetConnected: !!$.component.currentTarget?.isConnected,
			frame: [parseFloat(frame.style.width), parseFloat(frame.style.height), frame.style.display],
			cover: [cover.offsetWidth, cover.offsetHeight],
		};
	});

	expect(errors).toEqual([]);
	expect(result.isSelected).toBe(true);
	expect(result.targetConnected).toBe(true);
	expect(result.frame).toEqual([...result.cover, 'block']);
});

// The loading widget script stays outside the head and body (a child of <html>): full-page output, code view and history never hold it.
for (const fullPage of [false, true]) {
	test(`embed loading script stays out of the contents (iframe, fullPage: ${fullPage})`, async ({ page }) => {
		const errors = [];
		page.on('pageerror', (error) => errors.push(error.message));
		// a slow download: still loading while the contents are read and code view is toggled
		await page.route('https://platform.twitter.com/**', async (route) => {
			await new Promise((r) => setTimeout(r, 1500));
			await route.fulfill({ contentType: 'text/javascript', body: '' }).catch(() => {});
		});
		await page.goto('/');
		await page.waitForFunction(() => window.editor_root && window.suneditor);

		const result = await page.evaluate(
			async ({ fullPage, QUOTE }) => {
				const wait = (ms) => new Promise((r) => setTimeout(r, ms));
				const Embed = window.editor_root.$.plugins.embed.constructor;
				window.editor_root.destroy();
				document.body.innerHTML = '<div id="embed-script"></div>';
				const editor = window.suneditor.create('#embed-script', {
					plugins: [Embed], buttonList: [['embed', 'codeView']], iframe: true, iframe_fullPage: fullPage, iframe_cssFileName: [],
					embed: { scriptSrcWhitelist: ['https://platform.twitter.com/'] },
				});
				await wait(400);
				const $ = editor.$;
				$.html.set('<p>before</p>');
				const ww = $.frameContext.get('wysiwyg');
				const doc = $.frameContext.get('_wd');
				const t = ww.querySelector('p').firstChild;
				$.selection.setRange(t, 6, t, 6);

				$.plugins.embed.modal.isUpdate = false;
				await $.plugins.embed.submitSRC(QUOTE + '<script src="https://platform.twitter.com/widgets.js"></script>');
				const loading = doc.querySelectorAll('html > script[src*="widgets.js"]').length;
				const get = $.html.get({ includeFullPage: true });
				$.viewer.codeView(true);
				const code = $.viewer._getCodeView();
				$.viewer.codeView(false);
				const root = $.history.getRootStack()[$.frameContext.get('key')];
				const steps = root.value.map((v) => v.content).join('');
				const inHeadOrBody = doc.querySelectorAll('head script, body script').length;
				await wait(2500); // loaded
				return {
					loading,
					getHasScript: get.includes('<script'),
					codeHasScript: /<script/i.test(code), // (the encoded original input in data-se-origin is no tag)
					stepsHaveScript: steps.includes('<script'),
					inHeadOrBody,
					left: doc.querySelectorAll('script[src*="widgets.js"]').length,
				};
			},
			{ fullPage, QUOTE },
		);

		expect(errors).toEqual([]);
		expect(result).toEqual({ loading: 1, getHasScript: false, codeHasScript: false, stepsHaveScript: false, inHeadOrBody: 0, left: 0 });
	});
}
