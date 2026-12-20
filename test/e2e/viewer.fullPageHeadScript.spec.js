const { test, expect } = require('@playwright/test');

// iframe_fullPage code view: a <script> written in the <head> is removed unless scripts are allowed (allowedExtraTags.script).
for (const allowScript of [false, true]) {
	test(`full-page code view head script (allowed: ${allowScript})`, async ({ page }) => {
		const errors = [];
		page.on('pageerror', (error) => errors.push(error.message));
		await page.goto('/');
		await page.waitForFunction(() => window.editor_root && window.suneditor);

		const result = await page.evaluate(async (allowScript) => {
			const wait = (ms) => new Promise((r) => setTimeout(r, ms));
			window.editor_root.destroy();
			document.body.innerHTML = '<div id="fullpage"></div>';
			const editor = window.suneditor.create('#fullpage', {
				buttonList: [['codeView']], iframe: true, iframe_fullPage: true, iframe_cssFileName: [],
				allowedExtraTags: allowScript ? { script: true } : {},
			});
			await wait(400);
			const $ = editor.$;
			$.viewer.codeView(true);
			const code = $.viewer._getCodeView().replace('</head>', '<script>window.__headRan = 1;</script></head>');
			$.viewer._setCodeView(code);
			$.viewer.codeView(false);
			const wDoc = $.frameContext.get('_wd');
			return {
				headScripts: wDoc.head.querySelectorAll('script').length,
				inContents: $.html.get({ includeFullPage: true }).includes('__headRan'),
			};
		}, allowScript);

		expect(errors).toEqual([]);
		expect(result).toEqual(allowScript ? { headScripts: 1, inContents: true } : { headScripts: 0, inContents: false });
	});
}
