/**
 * @fileoverview Default embed services, checked in a real editor:
 * - the inserted iframe `src` (the `action` result) is recognized again as an embed component
 *   (codepen, spotify and pinterest were not: their embed URLs did not match their own patterns)
 * - share-link variants (trailing slash, query) and the official embed URL give a clean, identical `src`
 * - edit keeps the original input and re-submitting it does not change the `src`
 * - the patterns are anchored to the host (an iframe from another host or a relative src is not accepted)
 * - raw iframe input is checked against the editor's own services only
 * - an embed iframe is not claimed by the video plugin (instagram `/p/<id>/embed`), and the reverse
 */

import { createTestEditor, destroyTestEditor, waitForEditorReady } from '../__mocks__/editorIntegration';
import Embed from '../../src/plugins/modal/embed';
import Video from '../../src/plugins/modal/video';

const SERVICES = [
	{
		name: 'facebook',
		inputs: ['https://www.facebook.com/zuck/posts/10102577175875681', 'www.facebook.com/zuck/posts/10102577175875681'],
		src: 'https://www.facebook.com/plugins/post.php?href=https%3A%2F%2Fwww.facebook.com%2Fzuck%2Fposts%2F10102577175875681&show_text=true&width=500',
	},
	{
		name: 'twitter',
		inputs: ['https://twitter.com/jack/status/20', 'twitter.com/jack/status/20'],
		src: 'https://platform.twitter.com/embed/Tweet.html?url=https%3A%2F%2Ftwitter.com%2Fjack%2Fstatus%2F20',
	},
	{
		name: 'instagram',
		inputs: [
			'https://www.instagram.com/p/CxYz123AbC',
			'https://www.instagram.com/p/CxYz123AbC/',
			'https://www.instagram.com/p/CxYz123AbC/?utm_source=ig_web_copy_link&igsh=abc',
			'https://www.instagram.com/p/CxYz123AbC/embed',
			'https://www.instagram.com/reel/CxYz123AbC/?utm_source=ig_web_copy_link',
			'https://www.instagram.com/reels/CxYz123AbC/',
			'https://www.instagram.com/tv/CxYz123AbC',
		],
		src: 'https://www.instagram.com/p/CxYz123AbC/embed',
	},
	{
		name: 'linkedin',
		inputs: [
			'https://www.linkedin.com/feed/update/urn:li:activity:7123456789012345678/',
			'https://www.linkedin.com/feed/update/urn:li:activity:7123456789012345678?utm_source=share',
			'https://www.linkedin.com/posts/jane-doe_topic-activity-7123456789012345678-AbCd',
			'https://www.linkedin.com/embed/feed/update/urn:li:activity:7123456789012345678',
		],
		src: 'https://www.linkedin.com/embed/feed/update/urn:li:activity:7123456789012345678',
	},
	{
		name: 'pinterest',
		inputs: [
			'https://www.pinterest.com/pin/99360735500167749',
			'https://kr.pinterest.com/pin/99360735500167749/?utm_source=x',
			'https://assets.pinterest.com/ext/embed.html?id=99360735500167749',
		],
		src: 'https://assets.pinterest.com/ext/embed.html?id=99360735500167749',
	},
	{
		name: 'spotify',
		inputs: [
			'https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC',
			'https://open.spotify.com/intl-ko/track/4uLU6hMCjMI75M1A2tKUQC?si=abc123',
			'https://open.spotify.com/embed/track/4uLU6hMCjMI75M1A2tKUQC?utm_source=generator',
		],
		src: 'https://open.spotify.com/embed/track/4uLU6hMCjMI75M1A2tKUQC',
	},
	{
		name: 'codepen',
		inputs: [
			'https://codepen.io/u/pen/abc',
			'https://codepen.io/u/pen/abc/?editors=1010',
			'https://codepen.io/u/embed/abc?default-tab=html%2Cresult',
			'https://codepen.io/u/embed/preview/abc',
		],
		src: 'https://codepen.io/u/embed/abc',
	},
];

describe('Embed default services', () => {
	let editor;

	const setup = async (plugins = { embed: Embed }, embedOptions = {}) => {
		jest.spyOn(console, 'warn').mockImplementation(() => {});
		editor = createTestEditor({ plugins, buttonList: [Object.keys(plugins)], embed: embedOptions });
		await waitForEditorReady(editor);
		const wysiwyg = editor.$.frameContext.get('wysiwyg');
		editor.$.html.set('<p>before</p>');
		const t = wysiwyg.querySelector('p').firstChild;
		editor.$.selection.setRange(t, 6, t, 6);
		return wysiwyg;
	};

	const pluginOf = (el) => editor.$.component.get(el)?.pluginName || null;
	// a loading widget script is kept outside the content (a child of the document element)
	const loadingScript = (src) => document.querySelector(`html > script[src*="${src}"]`);

	afterEach(() => {
		if (editor) destroyTestEditor(editor);
		editor = null;
		jest.restoreAllMocks();
	});

	describe('embed modal inputs', () => {
		it.each([
			['facebook', '//www.facebook.com/zuck/posts/10102577175875681', SERVICES[0].src],
			['twitter', '//twitter.com/jack/status/20', SERVICES[1].src],
		])('inserts a protocol-relative %s link with defaultUrlProtocol', async (_, input, src) => {
			jest.spyOn(console, 'warn').mockImplementation(() => {});
			editor = createTestEditor({ plugins: { embed: Embed }, buttonList: [['embed']], defaultUrlProtocol: 'https://' });
			await waitForEditorReady(editor);
			const wysiwyg = editor.$.frameContext.get('wysiwyg');
			editor.$.html.set('<p>before</p>');
			const t = wysiwyg.querySelector('p').firstChild;
			editor.$.selection.setRange(t, 6, t, 6);
			const embed = editor.$.plugins.embed;
			embed.embedInput.value = input;
			embed.embedInput.dispatchEvent(new Event('input'));

			expect(await embed.submitSRC()).toBe(true);
			expect(wysiwyg.querySelector('iframe').getAttribute('src')).toBe(src);
		});

		it('removes extra slashes after the protocol of a service URL, and keeps http', async () => {
			await setup();
			const embed = editor.$.plugins.embed;
			expect(embed.findProcessUrl('https:////twitter.com/jack/status/20').url).toBe(SERVICES[1].src);
			expect(embed.findProcessUrl('HTTP://twitter.com/jack/status/20').url).toBe(
				'https://platform.twitter.com/embed/Tweet.html?url=http%3A%2F%2Ftwitter.com%2Fjack%2Fstatus%2F20',
			);
		});

		it('restores the default percentage in the numeric width field on insert', async () => {
			await setup(undefined, { percentageOnlySize: true, defaultWidth: '75%' });
			const embed = editor.$.plugins.embed;
			embed.modalOn(false);
			embed.inputX.value = '20';
			embed.modal.form.querySelector('.se-modal-btn-revert').click();
			expect(embed.inputX.value).toBe('75');
		});

		it('reverts to the saved percentage even when the rendered width is measured in pixels', async () => {
			const wysiwyg = await setup(undefined, { percentageOnlySize: true });
			const embed = editor.$.plugins.embed;
			embed.inputX.value = '50';
			await embed.submitSRC('https://codepen.io/u/pen/abc');
			const iframe = wysiwyg.querySelector('iframe');
			Object.defineProperty(iframe, 'offsetWidth', { configurable: true, value: 400 });
			embed.componentSelect(iframe);
			embed.modal.isUpdate = true;
			embed.modalOn(true);
			expect(embed.inputX.value).toBe('50');

			embed.inputX.value = '20';
			embed.modal.form.querySelector('.se-modal-btn-revert').click();
			expect(embed.inputX.value).toBe('50');
			expect(await embed.submitSRC()).toBe(true);
			expect(wysiwyg.querySelector('.se-embed-container').style.width).toBe('50%');
		});

		it('submits a pasted blockquote containing a protocol-relative service link', async () => {
			const wysiwyg = await setup();
			const embed = editor.$.plugins.embed;
			const code = '<blockquote><a href="//twitter.com/jack/status/20">x</a></blockquote>';
			embed.embedInput.value = code;
			embed.embedInput.dispatchEvent(new Event('input'));

			expect(await embed.submitSRC()).toBe(true);
			const quote = wysiwyg.querySelector('.se-embed-container blockquote');
			expect(pluginOf(quote)).toBe('embed');
			expect(decodeURIComponent(quote.closest('figure').getAttribute('data-se-origin'))).toBe(code);
		});

		it('submits Instagram reel embed code, and recognizes the iframe its script renders', async () => {
			const wysiwyg = await setup(undefined, { scriptSrcWhitelist: ['https://www.instagram.com/embed.js'] });
			const link = 'https://www.instagram.com/reel/CxYz123AbC/?utm_source=ig_embed&amp;utm_campaign=loading';
			const code = `<blockquote class="instagram-media" data-instgrm-permalink="${link}"><a href="${link}">View this post on Instagram</a></blockquote><script async src="https://www.instagram.com/embed.js"></script>`;

			expect(await editor.$.plugins.embed.submitSRC(code)).toBe(true);
			const cover = wysiwyg.querySelector('.se-embed-container figure');
			expect(pluginOf(cover.querySelector('blockquote'))).toBe('embed');
			expect(cover.querySelector('script')).toBeNull();
			expect(loadingScript('instagram.com/embed.js')).not.toBeNull();

			cover.querySelector('blockquote').outerHTML = '<iframe class="instagram-media instagram-media-rendered" src="https://www.instagram.com/reel/CxYz123AbC/embed/captioned/?cr=1&amp;v=14"></iframe>';
			expect(pluginOf(cover.querySelector('iframe'))).toBe('embed');
		});
	});

	describe.each(SERVICES)('$name', ({ inputs, src }) => {
		it.each(inputs)('inserts %s as a recognized embed with a clean src', async (input) => {
			const wysiwyg = await setup();
			const embed = editor.$.plugins.embed;

			expect(await embed.submitSRC(input)).toBe(true);
			const iframe = wysiwyg.querySelector('iframe');
			expect(iframe.getAttribute('src')).toBe(src);
			expect(pluginOf(iframe.closest('.se-embed-container'))).toBe('embed');

			// reload: the stored html is restored as an embed component
			editor.$.html.set(editor.$.html.get());
			const reloaded = wysiwyg.querySelector('iframe');
			expect(reloaded.getAttribute('src')).toBe(src);
			expect(pluginOf(reloaded)).toBe('embed');
		});

		it('keeps the original input on edit and re-submitting it keeps the src', async () => {
			const wysiwyg = await setup();
			const embed = editor.$.plugins.embed;
			await embed.submitSRC(inputs[0]);

			const iframe = wysiwyg.querySelector('iframe');
			embed.componentSelect(iframe);
			embed.modal.isUpdate = true;
			embed.modalOn(true);
			expect(embed.embedInput.value).toBe(inputs[0]);

			expect(await embed.submitSRC(embed.embedInput.value)).toBe(true);
			expect(wysiwyg.querySelector('iframe').getAttribute('src')).toBe(src);
		});

		it('returns the same embed URL when given its own result', async () => {
			await setup();
			expect(editor.$.plugins.embed.findProcessUrl(src).url).toBe(src);
		});
	});

	it.each([
		'https://evil.example/frame?ref=facebook.com/x',
		'https://notfacebook.com/zuck/posts/1',
		'https://evil.example/codepen.io/a/pen/b',
		'https://evil.example/p?ref=instagram.com/p/x',
		'https://www.instagram.com/reels/audio/1234567890123456/',
		'https://www.instagram.com/reels/audio',
		'https://www.linkedin.com/in/jane-doe/',
	])('rejects %s', async (url) => {
		const wysiwyg = await setup();
		const embed = editor.$.plugins.embed;

		expect(await embed.submitSRC(url)).toBe(false);
		expect(await embed.submitSRC(`<iframe src="${url}"></iframe>`)).toBe(false);
		expect(wysiwyg.querySelector('iframe')).toBeNull();
	});

	it('checks the video container only for iframes (component() runs for every hovered or clicked node)', async () => {
		await setup();
		const p = document.createElement('p');
		const closest = jest.spyOn(p, 'closest');
		expect(Embed.component(p)).toBeNull();
		expect(closest).not.toHaveBeenCalled();
	});

	it('keeps recognizing the custom services of every editor on the page', async () => {
		const make = async (key) => {
			const ed = createTestEditor({
				plugins: { embed: Embed },
				buttonList: [['embed']],
				embed: { embedQuery: { [key]: { pattern: new RegExp(`^https://${key}\\.example/`, 'i'), action: (u) => u, tag: 'iframe' } } },
			});
			await waitForEditorReady(ed);
			return ed;
		};
		const first = await make('first');
		const second = await make('second');
		try {
			for (const key of ['first', 'second']) {
				const iframe = document.createElement('iframe');
				iframe.src = `https://${key}.example/x`;
				expect(Embed.component(iframe)).toBe(iframe);
			}
		} finally {
			destroyTestEditor(first);
			destroyTestEditor(second);
		}
	});

	it('drops the custom services of a destroyed editor from recognition', async () => {
		const make = (key) =>
			createTestEditor({
				plugins: { embed: Embed },
				buttonList: [['embed']],
				embed: { urlPatterns: [new RegExp(`^https://${key}\\.example/`, 'i'), /^https:\/\/shared\.example\//] },
			});
		const first = make('first');
		const second = make('second');
		await waitForEditorReady(first);
		await waitForEditorReady(second);
		const iframe = (host) => Object.assign(document.createElement('iframe'), { src: `https://${host}.example/x` });
		try {
			destroyTestEditor(first);
			expect(Embed.component(iframe('first'))).toBeNull();
			// a service of both editors stays while one of them lives
			expect(Embed.component(iframe('shared'))).not.toBeNull();
			expect(Embed.component(iframe('second'))).not.toBeNull();
		} finally {
			destroyTestEditor(second);
		}
		expect(Embed.component(iframe('shared'))).toBeNull();
		expect(Embed.component(iframe('second'))).toBeNull();
	});

	it('wraps a bare iframe it recognizes, and neither after the editor of its service is destroyed', async () => {
		const other = createTestEditor({
			plugins: { embed: Embed },
			buttonList: [['embed']],
			embed: { urlPatterns: [/^https:\/\/internal\.example\//] },
		});
		await waitForEditorReady(other);
		const wysiwyg = await setup();
		const html = '<p>x</p><iframe src="https://internal.example/x"></iframe><p>y</p>';
		const recognized = () => !!Embed.component(Object.assign(document.createElement('iframe'), { src: 'https://internal.example/x' }));
		try {
			editor.$.html.set(html);
			// recognized (static, shared) and converted agree: never a selectable iframe without its figure
			expect(recognized()).toBe(true);
			expect(wysiwyg.querySelector('.se-embed-container > figure > iframe')).not.toBeNull();
		} finally {
			destroyTestEditor(other);
		}
		editor.$.html.set(html);
		expect(recognized()).toBe(false);
		expect(wysiwyg.querySelector('.se-embed-container')).toBeNull();
	});

	it('accepts raw iframes only from this editor\'s own services', async () => {
		const other = createTestEditor({
			plugins: { embed: Embed },
			buttonList: [['embed']],
			embed: { urlPatterns: [/^https:\/\/internal\.example\//] },
		});
		await waitForEditorReady(other);
		try {
			const wysiwyg = await setup();
			expect(await editor.$.plugins.embed.submitSRC('<iframe src="https://internal.example/x"></iframe>')).toBe(false);
			expect(wysiwyg.querySelector('iframe')).toBeNull();
			expect(await other.$.plugins.embed.submitSRC('<iframe src="https://internal.example/x"></iframe>')).toBe(true);
		} finally {
			destroyTestEditor(other);
		}
	});

	it.each(['/facebook.com/../../admin', 'facebook.com/x', '/codepen.io/u/pen/abc'])(
		'rejects a raw iframe with the relative src %s',
		async (src) => {
			const wysiwyg = await setup();
			expect(await editor.$.plugins.embed.submitSRC(`<iframe src="${src}"></iframe>`)).toBe(false);
			expect(wysiwyg.querySelector('iframe')).toBeNull();
		},
	);

	it('accepts a raw iframe whose src has surrounding whitespace', async () => {
		const wysiwyg = await setup();
		expect(await editor.$.plugins.embed.submitSRC('<iframe src=" https://codepen.io/u/embed/abc "></iframe>')).toBe(true);
		expect(wysiwyg.querySelector('iframe')).not.toBeNull();
	});

	it.each([
		'http://www.facebook.com/plugins/post.php?href=x',
		'http://platform.twitter.com/embed/Tweet.html?url=x',
	])('keeps the official http embed URL %s as is', async (url) => {
		await setup();
		expect(editor.$.plugins.embed.findProcessUrl(url).url).toBe(url);
	});

	it('still recognizes a LinkedIn embed saved by the older /posts/ conversion', async () => {
		const wysiwyg = await setup();
		editor.$.html.set(
			'<div class="se-component se-embed-container"><figure><iframe src="https://www.linkedin.com/embed/feed/update/user_title-abcd"></iframe></figure></div>',
		);
		expect(pluginOf(wysiwyg.querySelector('iframe'))).toBe('embed');
		// but it is not accepted as new input
		expect(editor.$.plugins.embed.findProcessUrl('https://www.linkedin.com/embed/feed/update/user_title-abcd')).toBeNull();
	});

	describe('blockquote embeds', () => {
		const TWEET =
			'<blockquote class="twitter-tweet"><p lang="en">hi <a href="https://twitter.com/biz">@biz</a> <a href="https://t.co/abc">t.co/abc</a></p>&mdash; jack (@jack) <a href="https://twitter.com/jack/status/20?ref_src=twsrc%5Etfw">March 21, 2006</a></blockquote>';

		it('recognizes a tweet whose first link is a mention, after insert and reload', async () => {
			const wysiwyg = await setup();
			expect(await editor.$.plugins.embed.submitSRC(TWEET)).toBe(true);

			const quote = wysiwyg.querySelector('blockquote');
			expect(pluginOf(quote)).toBe('embed');
			expect(pluginOf(quote.closest('.se-embed-container'))).toBe('embed');

			editor.$.html.set(editor.$.html.get());
			expect(pluginOf(wysiwyg.querySelector('blockquote'))).toBe('embed');
		});

		it('keeps a plain quote with a service link as a quote', async () => {
			const wysiwyg = await setup();
			editor.$.html.set('<blockquote><p>quote <a href="https://www.facebook.com/somepage">source</a></p></blockquote>');

			const quote = wysiwyg.querySelector('blockquote');
			expect(pluginOf(quote)).toBeNull();
			expect(editor.$.component.is(quote)).toBe(false);
		});

		it('fills the edit input with the code of a loaded tweet, and an unchanged submit keeps the blockquote', async () => {
			const wysiwyg = await setup();
			editor.$.html.set(`<div class="se-component se-embed-container"><figure>${TWEET}</figure></div>`);

			const quote = wysiwyg.querySelector('blockquote');
			const cover = quote.closest('figure');
			expect(cover.hasAttribute('data-se-origin')).toBe(false);

			const embed = editor.$.plugins.embed;
			embed.componentSelect(quote);
			// selecting reads the code, but does not write it into the content
			expect(cover.hasAttribute('data-se-origin')).toBe(false);
			embed.modal.isUpdate = true;
			embed.modalOn(true);
			expect(embed.embedInput.value).toBe(quote.outerHTML);

			// e.g. only the alignment changed: the tweet must not be converted to an iframe
			expect(await embed.submitSRC(embed.embedInput.value)).toBe(true);
			expect(wysiwyg.querySelector('iframe')).toBeNull();
			expect(wysiwyg.querySelector('.se-embed-container blockquote')).toBe(quote);
			// the submit saves the input
			expect(decodeURIComponent(cover.getAttribute('data-se-origin'))).toBe(embed.embedInput.value);
		});

		it('does not change the content when a loaded embed is selected or hovered', async () => {
			const wysiwyg = await setup();
			const link = 'https://twitter.com/jack/status/20?ref_src=twsrc%5Etfw';
			editor.$.html.set(
				`<div class="se-component se-embed-container"><figure>${TWEET}</figure></div>` +
					`<div class="se-component se-embed-container"><figure data-se-origin="${encodeURIComponent(link)}">${TWEET}</figure></div>` +
					'<div class="se-component se-embed-container"><figure><iframe src="https://codepen.io/u/embed/abc"></iframe></figure></div>',
			);
			const covers = wysiwyg.querySelectorAll('.se-embed-container figure');
			const origins = () => Array.from(covers, (c) => c.getAttribute('data-se-origin'));
			const before = origins();
			const embed = editor.$.plugins.embed;

			for (const cover of covers) embed.componentSelect(cover.firstElementChild);
			expect(origins()).toEqual(before);
			expect(origins()).toEqual([null, encodeURIComponent(link), null]);
		});

		it('selects an embed whose saved origin is not validly encoded, and shows it as is', async () => {
			const wysiwyg = await setup();
			editor.$.html.set(
				'<div class="se-component se-embed-container"><figure data-se-origin="100%"><iframe src="https://codepen.io/u/embed/abc"></iframe></figure></div>',
			);
			const embed = editor.$.plugins.embed;
			expect(() => embed.componentSelect(wysiwyg.querySelector('iframe'))).not.toThrow();
			embed.modal.isUpdate = true;
			embed.modalOn(true);
			expect(embed.embedInput.value).toBe('100%');
		});

		it('keeps the code read on select after a script renders the tweet before the edit modal opens', async () => {
			const wysiwyg = await setup();
			editor.$.html.set(`<div class="se-component se-embed-container"><figure>${TWEET}</figure></div>`);
			const embed = editor.$.plugins.embed;
			const quote = wysiwyg.querySelector('blockquote');
			const code = quote.outerHTML;
			const cover = quote.closest('figure');
			embed.componentSelect(quote);

			// e.g. the widget script of another embed renders it
			quote.outerHTML =
				'<div class="twitter-tweet-rendered"><iframe src="https://platform.twitter.com/embed/Tweet.html?id=20"></iframe></div>';
			const widget = cover.firstElementChild;
			embed.componentSelect(widget);
			embed.modal.isUpdate = true;
			embed.modalOn(true);
			expect(embed.embedInput.value).toBe(code);

			// unchanged: the rendered widget is kept
			expect(await embed.submitSRC(embed.embedInput.value)).toBe(true);
			expect(cover.firstElementChild).toBe(widget);
			expect(cover.querySelector('blockquote')).toBeNull();
		});

		it('keeps a tweet whose saved origin is its link (older versions) on an unchanged submit', async () => {
			const wysiwyg = await setup();
			const link = 'https://twitter.com/jack/status/20?ref_src=twsrc%5Etfw';
			editor.$.html.set(
				`<div class="se-component se-embed-container"><figure data-se-origin="${encodeURIComponent(link)}">${TWEET}</figure></div>`,
			);

			const quote = wysiwyg.querySelector('blockquote');
			const embed = editor.$.plugins.embed;
			embed.componentSelect(quote);
			embed.modal.isUpdate = true;
			embed.modalOn(true);
			expect(embed.embedInput.value).toBe(quote.outerHTML);

			expect(await embed.submitSRC(embed.embedInput.value)).toBe(true);
			expect(wysiwyg.querySelector('iframe')).toBeNull();
			expect(wysiwyg.querySelector('.se-embed-container blockquote')).toBe(quote);
		});

		it('replaces a tweet with the tag of a custom service whose embed URL does not match its own pattern', async () => {
			jest.spyOn(console, 'warn').mockImplementation(() => {});
			editor = createTestEditor({
				plugins: { embed: Embed },
				buttonList: [['embed']],
				embed: {
					embedQuery: {
						myvid: {
							pattern: /myvid\.com\/watch\/(\w+)/i,
							action: (url) => `https://player.myvid.example/e/${url.match(/myvid\.com\/watch\/(\w+)/i)[1]}`,
							tag: 'iframe',
						},
					},
				},
			});
			await waitForEditorReady(editor);
			const wysiwyg = editor.$.frameContext.get('wysiwyg');
			editor.$.html.set(`<div class="se-component se-embed-container"><figure>${TWEET}</figure></div>`);

			const embed = editor.$.plugins.embed;
			// the converted URL is not recognized again: the tag must come from the submitted service
			expect(embed.findProcessUrl('https://player.myvid.example/e/abc')).toBeNull();

			const quote = wysiwyg.querySelector('blockquote');
			const cover = quote.closest('figure');
			embed.componentSelect(quote);
			embed.modal.isUpdate = true;
			embed.modalOn(true);
			expect(await embed.submitSRC('https://myvid.com/watch/abc')).toBe(true);

			expect(cover.querySelector('blockquote')).toBeNull();
			expect(cover.firstElementChild.nodeName).toBe('IFRAME');
			expect(cover.firstElementChild.getAttribute('src')).toBe('https://player.myvid.example/e/abc');
			expect(decodeURIComponent(cover.getAttribute('data-se-origin'))).toBe('https://myvid.com/watch/abc');
			expect(wysiwyg.querySelectorAll('.se-embed-container')).toHaveLength(1);
			expect(pluginOf(cover.firstElementChild)).toBe('embed');

			editor.$.html.set(editor.$.html.get());
			const reloaded = wysiwyg.querySelector('.se-embed-container iframe');
			expect(reloaded.getAttribute('src')).toBe('https://player.myvid.example/e/abc');
			expect(pluginOf(reloaded)).toBe('embed');
		});

		it('keeps an iframe (as on insert) when a URL of a custom `tag: blockquote` service is edited', async () => {
			jest.spyOn(console, 'warn').mockImplementation(() => {});
			const pattern = /myquote\.com\/(\d+)/i;
			editor = createTestEditor({
				plugins: { embed: Embed },
				buttonList: [['embed']],
				embed: {
					embedQuery: {
						myquote: { pattern, action: (url) => `https://embed.myquote.example/${url.match(pattern)[1]}`, tag: 'blockquote' },
					},
				},
			});
			await waitForEditorReady(editor);
			const wysiwyg = editor.$.frameContext.get('wysiwyg');
			const embed = editor.$.plugins.embed;

			expect(await embed.submitSRC('https://myquote.com/1')).toBe(true);
			const cover = wysiwyg.querySelector('.se-embed-container figure');
			const iframe = cover.firstElementChild;
			expect(iframe.nodeName).toBe('IFRAME');
			expect(pluginOf(iframe)).toBe('embed');

			embed.componentSelect(iframe);
			embed.modal.isUpdate = true;
			embed.modalOn(true);
			expect(await embed.submitSRC('https://myquote.com/2')).toBe(true);

			expect(cover.querySelector('blockquote')).toBeNull();
			expect(cover.firstElementChild).toBe(iframe);
			expect(iframe.getAttribute('src')).toBe('https://embed.myquote.example/2');
			expect(pluginOf(iframe)).toBe('embed');

			editor.$.html.set(editor.$.html.get());
			const reloaded = wysiwyg.querySelector('.se-embed-container iframe');
			expect(reloaded.getAttribute('src')).toBe('https://embed.myquote.example/2');
			expect(pluginOf(reloaded)).toBe('embed');
		});

		it('rejects blockquote code without a service link', async () => {
			const wysiwyg = await setup();
			expect(await editor.$.plugins.embed.submitSRC('<blockquote class="x"><p>hi <a href="https://evil.example/a">x</a></p></blockquote>')).toBe(false);
			expect(wysiwyg.querySelector('.se-embed-container')).toBeNull();
		});
	});

	describe('editing raw embed code', () => {
		const RAW = '<iframe src="https://codepen.io/u/embed/abc"></iframe>';

		const editRaw = async (wysiwyg, input) => {
			const embed = editor.$.plugins.embed;
			embed.componentSelect(wysiwyg.querySelector('.se-embed-container figure').firstElementChild);
			embed.modal.isUpdate = true;
			embed.modalOn(true);
			return embed.submitSRC(input ?? embed.embedInput.value);
		};

		it('keeps the iframe when the code is re-submitted unchanged', async () => {
			const wysiwyg = await setup();
			expect(await editor.$.plugins.embed.submitSRC(RAW)).toBe(true);
			const iframe = wysiwyg.querySelector('iframe');
			expect(editor.$.plugins.embed.embedInput.value).toBe('');

			expect(await editRaw(wysiwyg)).toBe(true);
			expect(editor.$.plugins.embed.embedInput.value).toBe(RAW);
			expect(wysiwyg.querySelector('iframe')).toBe(iframe);
			expect(iframe.getAttribute('src')).toBe('https://codepen.io/u/embed/abc');
		});

		it('replaces the element with the changed code, in one undo step', async () => {
			const wysiwyg = await setup();
			await editor.$.plugins.embed.submitSRC(RAW);
			const before = editor.$.html.get();

			expect(await editRaw(wysiwyg, '<iframe src="https://codepen.io/u/embed/xyz"></iframe>')).toBe(true);
			const iframes = wysiwyg.querySelectorAll('iframe');
			expect(iframes).toHaveLength(1);
			expect(iframes[0].getAttribute('src')).toBe('https://codepen.io/u/embed/xyz');
			expect(pluginOf(iframes[0])).toBe('embed');
			expect(decodeURIComponent(iframes[0].closest('figure').getAttribute('data-se-origin'))).toBe(
				'<iframe src="https://codepen.io/u/embed/xyz"></iframe>',
			);

			editor.$.history.undo();
			expect(editor.$.html.get()).toBe(before);
		});

		it('records an edit whose code has a whitelisted script that does not replace the element', async () => {
			editor = createTestEditor({
				plugins: { embed: Embed },
				buttonList: [['embed']],
				embed: { scriptSrcWhitelist: ['https://platform.twitter.com/'] },
			});
			await waitForEditorReady(editor);
			const wysiwyg = editor.$.frameContext.get('wysiwyg');
			editor.$.html.set('<p>before</p>');
			const t = wysiwyg.querySelector('p').firstChild;
			editor.$.selection.setRange(t, 6, t, 6);

			await editor.$.plugins.embed.submitSRC(RAW);
			const before = editor.$.html.get();

			const code = '<iframe src="https://codepen.io/u/embed/xyz"></iframe><script src="https://platform.twitter.com/widgets.js"></script>';
			expect(await editRaw(wysiwyg, code)).toBe(true);
			expect(wysiwyg.querySelector('iframe').getAttribute('src')).toBe('https://codepen.io/u/embed/xyz');

			editor.$.history.undo();
			expect(editor.$.html.get()).toBe(before);
			editor.$.history.redo();
			expect(wysiwyg.querySelector('iframe').getAttribute('src')).toBe('https://codepen.io/u/embed/xyz');
		});

		it('replaces a raw iframe with blockquote code', async () => {
			const wysiwyg = await setup();
			await editor.$.plugins.embed.submitSRC(RAW);

			const TWEET_CODE = '<blockquote class="twitter-tweet"><a href="https://twitter.com/jack/status/20">x</a></blockquote>';
			expect(await editRaw(wysiwyg, TWEET_CODE)).toBe(true);
			expect(wysiwyg.querySelector('iframe')).toBeNull();
			expect(pluginOf(wysiwyg.querySelector('.se-embed-container blockquote'))).toBe('embed');
		});

		it('counts a raw blockquote replacement against the character limit without counting the old content twice', async () => {
			editor = createTestEditor({
				plugins: { embed: Embed },
				buttonList: [['embed']],
				charCounter: true,
				charCounter_max: 12,
			});
			await waitForEditorReady(editor);
			const wysiwyg = editor.$.frameContext.get('wysiwyg');
			editor.$.html.set('<p>before</p>');
			const text = wysiwyg.querySelector('p').firstChild;
			editor.$.selection.setRange(text, 6, text, 6);
			const quoteCode = (value) =>
				`<blockquote class="twitter-tweet"><a href="https://twitter.com/jack/status/20">${value}</a></blockquote>`;

			await editor.$.plugins.embed.submitSRC(quoteCode('old'));
			expect(editor.$.char.getLength()).toBe(9);
			const original = wysiwyg.querySelector('.se-embed-container blockquote');

			await editRaw(wysiwyg, quoteCode('newer'));
			const replacement = wysiwyg.querySelector('.se-embed-container blockquote');
			expect(replacement).not.toBe(original);
			expect(replacement.textContent).toBe('newer');
			expect(editor.$.char.getLength()).toBe(11);
			const beforeRejectedEdit = editor.$.html.get();

			expect(await editRaw(wysiwyg, quoteCode('over the limit'))).toBe(false);
			expect(wysiwyg.querySelector('.se-embed-container blockquote')).toBe(replacement);
			expect(editor.$.html.get()).toBe(beforeRejectedEdit);
			expect(editor.$.char.getLength()).toBe(11);

			editor.$.history.undo();
			expect(wysiwyg.querySelector('.se-embed-container blockquote').textContent).toBe('old');
		});

		it.each(['byte', 'byte-html'])('allows the exact %s limit and rejects the next byte before replacing the widget', async (type) => {
			const wysiwyg = await setup();
			const { char, frameOptions, plugins } = editor.$;
			const code = (label) => `<blockquote><a href="https://twitter.com/jack/status/20">${label}</a></blockquote>`;
			frameOptions.set('charCounter_type', type);
			expect(await plugins.embed.submitSRC(code('다'))).toBe(true);
			// The first edit also saves the figure's transform. Measure two edits with the same formatting.
			expect(await editRaw(wysiwyg, code('가'))).toBe(true);
			const length = char.getLength();
			// One extra ASCII character is also stored once in the encoded origin in HTML mode.
			const max = length + (type === 'byte-html' ? 2 : 1);
			frameOptions.set('charCounter_max', max);
			expect(await editRaw(wysiwyg, code('가a'))).toBe(true);
			expect(char.getLength()).toBe(max);
			const saved = wysiwyg.querySelector('blockquote');
			expect(await editRaw(wysiwyg, code('가ab'))).toBe(false);
			expect(wysiwyg.querySelector('blockquote')).toBe(saved);
			expect(char.getLength()).toBe(max);
		});

		it('does not start a watch or record a rejected insert', async () => {
			const wysiwyg = await setup();
			editor.$.frameOptions.set('charCounter_max', 6);
			const push = jest.spyOn(editor.$.history, 'push');
			const observe = jest.spyOn(window.ResizeObserver.prototype, 'observe');
			const code = '<blockquote><a href="https://twitter.com/jack/status/20">x</a></blockquote>';
			expect(await editor.$.plugins.embed.submitSRC(code)).toBe(false);
			expect(wysiwyg.querySelector('blockquote')).toBeNull();
			expect(push).not.toHaveBeenCalled();
			expect(observe.mock.calls.some(([el]) => el.nodeName === 'FIGURE')).toBe(false);
		});
	});

	describe('history', () => {
		it('records the insert as one undo step', async () => {
			const wysiwyg = await setup();
			editor.$.history.push(false);
			const before = editor.$.html.get();

			expect(await editor.$.plugins.embed.submitSRC('https://codepen.io/u/pen/abc')).toBe(true);
			expect(wysiwyg.querySelector('iframe')).not.toBeNull();

			editor.$.history.undo();
			expect(editor.$.html.get()).toBe(before);
			editor.$.history.redo();
			expect(wysiwyg.querySelector('iframe').getAttribute('src')).toBe('https://codepen.io/u/embed/abc');
		});

		it('records the insert of code with a whitelisted script without waiting for (or pausing on) the script', async () => {
			editor = createTestEditor({
				plugins: { embed: Embed },
				buttonList: [['embed']],
				embed: { scriptSrcWhitelist: ['https://platform.twitter.com/'] },
			});
			await waitForEditorReady(editor);
			const wysiwyg = editor.$.frameContext.get('wysiwyg');
			editor.$.html.set('<p>before</p>');
			const t = wysiwyg.querySelector('p').firstChild;
			editor.$.selection.setRange(t, 6, t, 6);
			editor.$.history.push(false);
			const before = editor.$.html.get();
			const pause = jest.spyOn(editor.$.history, 'pause');

			const code = '<blockquote class="twitter-tweet"><a href="https://twitter.com/jack/status/20">x</a></blockquote><script src="https://platform.twitter.com/widgets.js"></script>';
			expect(await editor.$.plugins.embed.submitSRC(code)).toBe(true);
			expect(pause).not.toHaveBeenCalled();
			expect(wysiwyg.querySelector('script')).toBeNull();
			expect(loadingScript('widgets.js')).not.toBeNull();

			editor.$.history.undo();
			expect(editor.$.html.get()).toBe(before);
		});
	});

	describe('size watch while a script renders the embed', () => {
		const QUOTE = '<blockquote class="twitter-tweet"><a href="https://twitter.com/jack/status/20">x</a></blockquote>';
		let observers;
		let OriginalRO;

		class MockResizeObserver {
			constructor(callback) {
				this.callback = callback;
				this.targets = [];
				this.disconnected = false;
				observers.push(this);
			}
			observe(target) {
				this.target ||= target;
				this.targets.push(target);
			}
			disconnect() {
				this.disconnected = true;
				this.targets = [];
			}
		}

		// the core observes its own elements too
		const embedObservers = () => observers.filter((o) => o.target?.nodeName === 'FIGURE');

		const setSize = (el, w, h) => {
			Object.defineProperty(el, 'offsetWidth', { configurable: true, get: () => w });
			Object.defineProperty(el, 'offsetHeight', { configurable: true, get: () => h });
		};

		// insert, then the initial observation (records the loading size)
		const insertQuote = async () => {
			const wysiwyg = await setup();
			expect(await editor.$.plugins.embed.submitSRC(QUOTE)).toBe(true);
			const cover = wysiwyg.querySelector('.se-embed-container figure');
			setSize(cover, 142, 100);
			expect(embedObservers()).toHaveLength(1);
			embedObservers()[0].callback([]);
			return { wysiwyg, cover, observer: embedObservers()[0] };
		};

		// the widget replaces the blockquote with a bigger iframe
		const render = (cover) => {
			cover.querySelector('blockquote').outerHTML =
				'<div class="twitter-tweet-rendered"><iframe src="https://platform.twitter.com/embed/Tweet.html?id=20"></iframe></div>';
			setSize(cover, 400, 500);
		};

		beforeEach(() => {
			observers = [];
			OriginalRO = window.ResizeObserver;
			window.ResizeObserver = MockResizeObserver;
		});
		afterEach(() => {
			window.ResizeObserver = OriginalRO;
		});

		it('re-selects a selected embed with its rendered element when its size changes', async () => {
			const { cover, observer } = await insertQuote();
			const component = editor.$.component;
			component.select(cover.querySelector('blockquote'), 'embed');
			jest.spyOn(component, 'isHoverSelected', 'get').mockReturnValue(false);
			const select = jest.spyOn(component, 'select');

			render(cover);
			observer.callback([]);
			expect(select).toHaveBeenCalledTimes(1);
			// the figure's child: the widget wrapper (as a click selects it)
			expect(select).toHaveBeenCalledWith(cover.firstElementChild, 'embed');

			// the same size again: nothing to do
			observer.callback([]);
			expect(select).toHaveBeenCalledTimes(1);
		});

		it('does not select an embed that is not selected, or only hovered', async () => {
			const { cover, observer } = await insertQuote();
			const component = editor.$.component;
			const select = jest.spyOn(component, 'select');

			render(cover);
			observer.callback([]);
			expect(select).not.toHaveBeenCalled();

			// a hover selection is dropped (the next hover selects the rendered element)
			component.select(cover.querySelector('iframe'), 'embed');
			select.mockClear();
			jest.spyOn(component, 'isHoverSelected', 'get').mockReturnValue(true);
			const deselect = jest.spyOn(component, 'deselect');
			setSize(cover, 400, 600);
			observer.callback([]);
			expect(select).not.toHaveBeenCalled();
			expect(deselect).toHaveBeenCalledTimes(1);
		});

		it('does not re-select while a handle resize is in progress', async () => {
			const { cover, observer } = await insertQuote();
			const component = editor.$.component;
			component.select(cover.querySelector('blockquote'), 'embed');
			jest.spyOn(component, 'isHoverSelected', 'get').mockReturnValue(false);
			const select = jest.spyOn(component, 'select');

			editor.$.plugins.embed.figure._resizing = true;
			render(cover);
			observer.callback([]);
			expect(select).not.toHaveBeenCalled();
		});

		it('keeps the open modal inputs, and selects the rendered element when the modal closes', async () => {
			const { cover, observer } = await insertQuote();
			const component = editor.$.component;
			const embed = editor.$.plugins.embed;
			component.select(cover.querySelector('blockquote'), 'embed');
			jest.spyOn(component, 'isHoverSelected', 'get').mockReturnValue(false);
			embed.componentEdit();
			embed.inputX.value = '321px';

			const select = jest.spyOn(component, 'select');
			render(cover);
			observer.callback([]);
			expect(select).not.toHaveBeenCalled();
			expect(embed.inputX.value).toBe('321px');

			embed.modal.close();
			expect(select).toHaveBeenCalledWith(cover.firstElementChild, 'embed');
			expect(component.currentTarget).toBe(cover.firstElementChild);
		});

		it('applies a modal submit to the element a script rendered while the modal was open', async () => {
			const { cover, observer } = await insertQuote();
			const component = editor.$.component;
			const embed = editor.$.plugins.embed;
			component.select(cover.querySelector('blockquote'), 'embed');
			jest.spyOn(component, 'isHoverSelected', 'get').mockReturnValue(false);
			embed.componentEdit();
			embed.modal.isUpdate = true;
			embed.modalOn(true);
			embed.inputX.value = '321px';

			render(cover);
			observer.callback([]);
			const errors = jest.spyOn(console, 'error').mockImplementation(() => {});
			expect(await embed.submitSRC(embed.embedInput.value)).toBe(true);
			expect(errors).not.toHaveBeenCalled();
			expect(cover.querySelector('iframe').isConnected).toBe(true);
			expect(cover.getAttribute('data-se-origin')).toBeTruthy();
			// the size goes to the rendered widget (the figure's child), and is kept
			expect(cover.firstElementChild.style.width).toBe('321px');
		});

		it('never takes a blockquote of the caption for the embed', async () => {
			const wysiwyg = await setup();
			editor.$.html.set(
				'<div class="se-component se-embed-container"><figure><iframe src="https://codepen.io/u/embed/abc"></iframe><figcaption><blockquote><a href="https://twitter.com/jack/status/20">x</a></blockquote></figcaption></figure></div>',
			);
			const container = wysiwyg.querySelector('.se-embed-container');
			const caption = container.querySelector('figcaption');
			expect(caption.querySelector('blockquote')).not.toBeNull();
			expect(Embed.component(container)).toBe(container.querySelector('iframe'));
			expect(Embed.component(caption.querySelector('blockquote'))).toBeNull();
		});

		it('replaces the whole rendered widget when the code or the URL is changed', async () => {
			const { wysiwyg, cover } = await insertQuote();
			const embed = editor.$.plugins.embed;
			render(cover);
			const edit = async (input) => {
				embed.componentSelect(cover.querySelector('iframe'));
				embed.modal.isUpdate = true;
				embed.modalOn(true);
				return embed.submitSRC(input);
			};

			const CODE2 = '<blockquote class="twitter-tweet"><a href="https://twitter.com/jack/status/21">y</a></blockquote>';
			expect(await edit(CODE2)).toBe(true);
			expect(cover.querySelector('.twitter-tweet-rendered')).toBeNull();
			expect(cover.firstElementChild.nodeName).toBe('BLOCKQUOTE');

			render(cover);
			expect(await edit('https://twitter.com/jack/status/22')).toBe(true);
			expect(cover.querySelector('.twitter-tweet-rendered')).toBeNull();
			expect(cover.firstElementChild.nodeName).toBe('IFRAME');
			expect(cover.firstElementChild.getAttribute('src')).toContain('platform.twitter.com/embed/Tweet.html');
			expect(wysiwyg.querySelectorAll('.se-embed-container')).toHaveLength(1);
		});

		it('ends the watch when the embed is removed, after it stays the same size, and on destroy', async () => {
			const wysiwyg = await setup();
			const embed = editor.$.plugins.embed;
			const insert = async () => {
				editor.$.html.set('<p>before</p>');
				const t = wysiwyg.querySelector('p').firstChild;
				editor.$.selection.setRange(t, 6, t, 6);
				expect(await embed.submitSRC(QUOTE)).toBe(true);
				const cover = wysiwyg.querySelector('.se-embed-container figure');
				const observer = embedObservers().at(-1);
				setSize(cover, 142, 100);
				observer.callback([]);
				return { cover, observer };
			};

			jest.useFakeTimers();
			try {
				// removed (e.g. deleted or undone)
				let { cover, observer } = await insert();
				cover.closest('.se-embed-container').remove();
				observer.callback([]);
				expect(observer.disconnected).toBe(true);

				// not rendered within LOAD_WATCH_RENDER (5s)
				({ observer } = await insert());
				jest.advanceTimersByTime(4999);
				expect(observer.disconnected).toBe(false);
				jest.advanceTimersByTime(1);
				expect(observer.disconnected).toBe(true);

				// rendered: each change waits LOAD_WATCH_SETTLE (3s) for the next
				({ cover, observer } = await insert());
				jest.advanceTimersByTime(4000);
				render(cover);
				observer.callback([]);
				jest.advanceTimersByTime(2000);
				setSize(cover, 400, 520); // the widget resizes again
				observer.callback([]);
				jest.advanceTimersByTime(2999);
				expect(observer.disconnected).toBe(false);
				jest.advanceTimersByTime(1);
				expect(observer.disconnected).toBe(true);

				// destroy
				({ observer } = await insert());
				expect(observer.disconnected).toBe(false);
				destroyTestEditor(editor);
				editor = null;
				expect(observer.disconnected).toBe(true);
			} finally {
				jest.useRealTimers();
			}
		});

		it('ends the watch when the script of the code fails to load', async () => {
			editor = createTestEditor({
				plugins: { embed: Embed },
				buttonList: [['embed']],
				embed: { scriptSrcWhitelist: ['https://platform.twitter.com/'] },
			});
			await waitForEditorReady(editor);
			const wysiwyg = editor.$.frameContext.get('wysiwyg');
			editor.$.html.set('<p>before</p>');
			const t = wysiwyg.querySelector('p').firstChild;
			editor.$.selection.setRange(t, 6, t, 6);

			expect(await editor.$.plugins.embed.submitSRC(QUOTE + '<script src="https://platform.twitter.com/widgets.js"></script>')).toBe(true);
			const observer = embedObservers().at(-1);
			expect(observer.disconnected).toBe(false);
			loadingScript('widgets.js').onerror(new Event('error'));
			expect(observer.disconnected).toBe(true);
		});

		it('waits LOAD_WATCH_RENDER again for the render once the script of the code loads', async () => {
			editor = createTestEditor({
				plugins: { embed: Embed },
				buttonList: [['embed']],
				embed: { scriptSrcWhitelist: ['https://platform.twitter.com/'] },
			});
			await waitForEditorReady(editor);
			const wysiwyg = editor.$.frameContext.get('wysiwyg');
			editor.$.html.set('<p>before</p>');
			const t = wysiwyg.querySelector('p').firstChild;
			editor.$.selection.setRange(t, 6, t, 6);

			jest.useFakeTimers();
			try {
				expect(await editor.$.plugins.embed.submitSRC(QUOTE + '<script src="https://platform.twitter.com/widgets.js"></script>')).toBe(true);
				const observer = embedObservers().at(-1);
				// a slow download: loaded after 4s
				jest.advanceTimersByTime(4000);
				loadingScript('widgets.js').onload(new Event('load'));
				jest.advanceTimersByTime(4999);
				expect(observer.disconnected).toBe(false);
				jest.advanceTimersByTime(1);
				expect(observer.disconnected).toBe(true);
			} finally {
				jest.useRealTimers();
			}
		});

		it('does not cut the script or render wait short on a size change before the render', async () => {
			editor = createTestEditor({
				plugins: { embed: Embed },
				buttonList: [['embed']],
				embed: { scriptSrcWhitelist: ['https://platform.twitter.com/'] },
			});
			await waitForEditorReady(editor);
			const wysiwyg = editor.$.frameContext.get('wysiwyg');
			editor.$.html.set('<p>before</p>');
			const t = wysiwyg.querySelector('p').firstChild;
			editor.$.selection.setRange(t, 6, t, 6);

			jest.useFakeTimers();
			try {
				expect(await editor.$.plugins.embed.submitSRC(QUOTE + '<script src="https://platform.twitter.com/widgets.js"></script>')).toBe(true);
				const cover = wysiwyg.querySelector('.se-embed-container figure');
				const observer = embedObservers().at(-1);
				setSize(cover, 142, 100);
				observer.callback([]);

				// resized while the script loads (e.g. a size edit): the script is still awaited
				jest.advanceTimersByTime(1000);
				setSize(cover, 300, 100);
				observer.callback([]);
				jest.advanceTimersByTime(7000);
				expect(observer.disconnected).toBe(false);

				// loaded after 8s: the render wait (5s) is not cut short by another resize
				loadingScript('widgets.js').onload(new Event('load'));
				jest.advanceTimersByTime(1000);
				setSize(cover, 320, 100);
				observer.callback([]);
				jest.advanceTimersByTime(3999);
				expect(observer.disconnected).toBe(false);
				jest.advanceTimersByTime(1);
				expect(observer.disconnected).toBe(true);
			} finally {
				jest.useRealTimers();
			}
		});

		it('ends the watch after LOAD_WATCH_MAX (20s), also for a script that never loads or a widget that keeps resizing', async () => {
			editor = createTestEditor({
				plugins: { embed: Embed },
				buttonList: [['embed']],
				embed: { scriptSrcWhitelist: ['https://platform.twitter.com/'] },
			});
			await waitForEditorReady(editor);
			const wysiwyg = editor.$.frameContext.get('wysiwyg');
			const insert = async () => {
				editor.$.html.set('<p>before</p>');
				const t = wysiwyg.querySelector('p').firstChild;
				editor.$.selection.setRange(t, 6, t, 6);
				expect(await editor.$.plugins.embed.submitSRC(QUOTE + '<script src="https://platform.twitter.com/widgets.js"></script>')).toBe(true);
				const cover = wysiwyg.querySelector('.se-embed-container figure');
				const observer = embedObservers().at(-1);
				setSize(cover, 142, 100);
				observer.callback([]);
				return { cover, observer };
			};

			jest.useFakeTimers();
			try {
				// a script that never loads (nor fails): removed with the watch
				let { cover, observer } = await insert();
				jest.advanceTimersByTime(19999);
				expect(observer.disconnected).toBe(false);
				jest.advanceTimersByTime(1);
				expect(observer.disconnected).toBe(true);
				expect(loadingScript('widgets.js')).toBeNull();

				// a widget that keeps resizing
				({ cover, observer } = await insert());
				render(cover);
				observer.callback([]);
				for (let i = 1; i <= 9; i++) {
					jest.advanceTimersByTime(2000);
					setSize(cover, 400, 500 + i);
					observer.callback([]);
				}
				expect(observer.disconnected).toBe(false);
				jest.advanceTimersByTime(1999);
				expect(observer.disconnected).toBe(false);
				jest.advanceTimersByTime(1);
				expect(observer.disconnected).toBe(true);
			} finally {
				jest.useRealTimers();
			}
		});

		describe('removal after the widget replaced the selected element once the watch ended', () => {
			afterEach(() => jest.useRealTimers());

			// selected, then rendered after the watch ended: the core still holds the detached blockquote
			const renderLate = async () => {
				const wysiwyg = await setup();
				const component = editor.$.component;
				const embed = editor.$.plugins.embed;
				jest.useFakeTimers();
				expect(await embed.submitSRC(QUOTE)).toBe(true);
				const cover = wysiwyg.querySelector('.se-embed-container figure');
				const observer = embedObservers().at(-1);
				component.select(cover.querySelector('blockquote'), 'embed');
				jest.advanceTimersByTime(5000); // LOAD_WATCH_RENDER
				expect(observer.disconnected).toBe(true);
				render(cover);
				expect(component.currentTarget.isConnected).toBe(false);
				return { wysiwyg, cover, component, embed };
			};

			it('removes the figure on delete, in one undo step', async () => {
				const { wysiwyg, component, embed } = await renderLate();

				await embed.componentDestroy(component.currentTarget);
				expect(wysiwyg.querySelector('.se-embed-container')).toBeNull();

				// back to the insert step (rendered after the watch: the step keeps the code, a known limit)
				editor.$.history.undo();
				expect(wysiwyg.querySelectorAll('.se-embed-container')).toHaveLength(1);
				expect(wysiwyg.querySelector('.se-embed-container blockquote')).not.toBeNull();
			});

			it('removes the figure from the controller remove button', async () => {
				const { wysiwyg, embed } = await renderLate();
				const button = document.createElement('button');
				button.setAttribute('data-command', 'remove');

				embed.figure.controllerAction(button);
				await Promise.resolve();
				expect(wysiwyg.querySelector('.se-embed-container')).toBeNull();
			});

			it('does nothing (and records no step) when the figure is gone too', async () => {
				const { cover, component, embed } = await renderLate();
				cover.closest('.se-embed-container').remove();
				const push = jest.spyOn(editor.$.history, 'push');

				await embed.componentDestroy(component.currentTarget);
				expect(push).not.toHaveBeenCalled();
			});
		});

		describe('history of the rendered embed', () => {
			const rootOf = () => editor.$.history.getRootStack()[editor.$.frameContext.get('key')];
			const current = () => {
				const root = rootOf();
				return root.value[root.index];
			};
			const RENDERED = 'platform.twitter.com/embed/Tweet.html';

			it('saves the rendered widget into the insert step, without a new undo step', async () => {
				const { wysiwyg, cover, observer } = await insertQuote();
				const root = rootOf();
				const insertState = current();
				const { index, value } = root;
				const length = value.length;
				expect(insertState.content).toContain('<blockquote');
				const range = { s: insertState.s, e: insertState.e };

				render(cover);
				observer.callback([]);

				expect(root.index).toBe(index);
				expect(root.value).toHaveLength(length);
				expect(current()).toBe(insertState);
				expect(insertState.content).toContain(RENDERED);
				expect(insertState.content).not.toContain('<blockquote');
				// the selection of the state is kept
				expect({ s: insertState.s, e: insertState.e }).toEqual(range);

				editor.$.history.undo();
				expect(wysiwyg.innerHTML).not.toContain(RENDERED);
				editor.$.history.redo();
				expect(wysiwyg.innerHTML).toContain(RENDERED);
				expect(wysiwyg.querySelector('.se-embed-container blockquote')).toBeNull();
			});

			it('does not overwrite the insert step once a later change was recorded', async () => {
				const { wysiwyg, cover, observer } = await insertQuote();
				const insertState = current();

				wysiwyg.querySelector('p').appendChild(document.createTextNode(' typed'));
				editor.$.history.push(false);
				const latest = current();
				expect(latest).not.toBe(insertState);
				const latestContent = latest.content;
				const length = rootOf().value.length;
				const overwrite = jest.spyOn(editor.$.history, 'overwrite');

				render(cover);
				observer.callback([]);

				expect(overwrite).not.toHaveBeenCalled();
				expect(current()).toBe(latest);
				expect(latest.content).toBe(latestContent);
				expect(rootOf().value).toHaveLength(length);
				expect(insertState.content).toContain('<blockquote');
				expect(insertState.content).not.toContain(RENDERED);

				editor.$.history.undo();
				expect(wysiwyg.querySelector('.se-embed-container blockquote')).not.toBeNull();
				expect(wysiwyg.innerHTML).not.toContain(RENDERED);
				expect(wysiwyg.innerHTML).not.toContain(' typed');
			});

			it('keeps a pending delayed change as its own undo step', async () => {
				const { wysiwyg, cover, observer } = await insertQuote();
				const insertState = current();
				const length = rootOf().value.length;

				// the test editor saves without delay (historyStackDelayTime: 0)
				editor.$.history.resetDelayTime(60000);
				wysiwyg.querySelector('p').appendChild(document.createTextNode(' typed'));
				editor.$.history.push(true);
				expect(rootOf().value).toHaveLength(length); // still pending

				render(cover);
				observer.callback([]);

				// the pending change is saved first, as a new step
				expect(rootOf().value).toHaveLength(length + 1);
				expect(current()).not.toBe(insertState);
				expect(current().content).toContain(' typed');
				expect(insertState.content).not.toContain(' typed');

				editor.$.history.undo();
				expect(wysiwyg.innerHTML).not.toContain(' typed');
				expect(wysiwyg.querySelector('.se-embed-container')).not.toBeNull();
				editor.$.history.redo();
				expect(wysiwyg.innerHTML).toContain(' typed');
				expect(wysiwyg.innerHTML).toContain(RENDERED);
			});

			it('does not overwrite the previous step when the insert was not recorded (paused history)', async () => {
				const wysiwyg = await setup();
				const before = current();
				const beforeContent = before.content;
				const overwrite = jest.spyOn(editor.$.history, 'overwrite');

				editor.$.history.pause();
				expect(await editor.$.plugins.embed.submitSRC(QUOTE)).toBe(true);
				editor.$.history.resume();
				expect(current()).toBe(before);

				const cover = wysiwyg.querySelector('.se-embed-container figure');
				setSize(cover, 142, 100);
				const observer = embedObservers()[0];
				observer.callback([]);
				render(cover);
				observer.callback([]);

				expect(overwrite).not.toHaveBeenCalled();
				expect(before.content).toBe(beforeContent);
			});

			describe('later resizes of the rendered widget', () => {
				// insert, render (saved at once), then resizes: [height, ms after the previous one]
				const renderAndResize = async () => {
					const wysiwyg = await setup();
					jest.useFakeTimers();
					expect(await editor.$.plugins.embed.submitSRC(QUOTE)).toBe(true);
					const cover = wysiwyg.querySelector('.se-embed-container figure');
					const observer = embedObservers().at(-1);
					setSize(cover, 142, 100);
					observer.callback([]);
					const insertState = current();
					render(cover);
					observer.callback([]);
					expect(insertState.content).toContain(RENDERED);
					const resize = (height) => {
						cover.querySelector('iframe').style.height = height + 'px';
						setSize(cover, 400, height);
						observer.callback([]);
					};
					return { wysiwyg, cover, observer, insertState, resize };
				};
				afterEach(() => jest.useRealTimers());

				it('saves a resize at once, and a burst of resizes at most once per 500ms (the last size always)', async () => {
					const { insertState, resize } = await renderAndResize();
					const overwrite = jest.spyOn(editor.$.history, 'overwrite');

					// the tweet resize ~1.8s after its render: saved at once
					jest.advanceTimersByTime(1800);
					resize(501);
					expect(overwrite).toHaveBeenCalledTimes(1);
					expect(insertState.content).toContain('501px');

					// a burst: saved once, with its last size
					resize(502);
					jest.advanceTimersByTime(100);
					resize(503);
					expect(overwrite).toHaveBeenCalledTimes(1);
					jest.advanceTimersByTime(400);
					expect(overwrite).toHaveBeenCalledTimes(2);
					expect(current()).toBe(insertState);
					expect(insertState.content).toContain('503px');
				});

				it('keeps the last size in the insert step when the embed is deleted right after a resize', async () => {
					const { wysiwyg, cover, insertState, resize } = await renderAndResize();
					resize(501); // within 500ms of the render save: pending

					await editor.$.plugins.embed.componentDestroy(cover.querySelector('iframe'));
					expect(wysiwyg.querySelector('.se-embed-container')).toBeNull();
					expect(insertState.content).toContain('501px');

					editor.$.history.undo();
					expect(wysiwyg.querySelector('.se-embed-container iframe').style.height).toBe('501px');
				});

				it('keeps the last size when the widget renders and resizes while an async delete handler runs', async () => {
					const wysiwyg = await setup();
					jest.useFakeTimers();
					expect(await editor.$.plugins.embed.submitSRC(QUOTE)).toBe(true);
					const cover = wysiwyg.querySelector('.se-embed-container figure');
					const observer = embedObservers().at(-1);
					setSize(cover, 142, 100);
					observer.callback([]);
					const insertState = current();
					let confirm;
					editor.events.onEmbedDeleteBefore = () => new Promise((resolve) => (confirm = resolve));

					const deleting = editor.$.plugins.embed.componentDestroy(cover.querySelector('blockquote'));
					render(cover); // the widget replaces the blockquote during the handler
					observer.callback([]);
					cover.querySelector('iframe').style.height = '501px';
					setSize(cover, 400, 501);
					observer.callback([]); // pending (within 500ms of the render save)
					confirm(true);
					await deleting;

					expect(wysiwyg.querySelector('.se-embed-container')).toBeNull();
					expect(insertState.content).toContain('501px');
					editor.$.history.undo();
					expect(wysiwyg.querySelector('.se-embed-container iframe').style.height).toBe('501px');
				});

				it('keeps the last size in the insert step when it is edited right after a resize', async () => {
					const { cover, insertState, resize } = await renderAndResize();
					const embed = editor.$.plugins.embed;
					resize(501); // pending

					embed.componentSelect(cover.firstElementChild);
					embed.modal.isUpdate = true;
					embed.modalOn(true);
					embed.inputX.value = '321px';
					expect(await embed.submitSRC(embed.embedInput.value)).toBe(true);
					expect(current()).not.toBe(insertState);
					expect(insertState.content).toContain('501px');
				});
			});

			it('keeps drag handle / copy classes out of the saved state', async () => {
				const { cover, observer } = await insertQuote();
				const insertState = current();
				const container = cover.parentElement;
				cover.classList.add('se-drag-over');
				container.classList.add('se-dragging', 'se-copy');

				render(cover);
				observer.callback([]);

				expect(insertState.content).toContain(RENDERED);
				expect(insertState.content).not.toMatch(/se-drag-over|se-dragging|se-copy/);
			});
		});

		it('does not watch an iframe embed (its size does not change on load)', async () => {
			await setup();
			expect(await editor.$.plugins.embed.submitSRC('https://codepen.io/u/pen/abc')).toBe(true);
			expect(embedObservers()).toHaveLength(0);
		});
	});

	describe('legacy embeds', () => {
		const LEGACY = 'https://www.linkedin.com/embed/feed/update/john-doe-activity-7123-AbCd';

		it('keeps an unchanged legacy LinkedIn embed editable (size / align)', async () => {
			const wysiwyg = await setup();
			editor.$.html.set(
				`<div class="se-component se-embed-container"><figure data-se-origin="${encodeURIComponent(LEGACY)}"><iframe src="${LEGACY}"></iframe></figure></div>`,
			);
			const iframe = wysiwyg.querySelector('iframe');
			expect(pluginOf(iframe)).toBe('embed');

			const embed = editor.$.plugins.embed;
			embed.componentSelect(iframe);
			embed.modal.isUpdate = true;
			embed.modalOn(true);
			expect(embed.embedInput.value).toBe(LEGACY);

			expect(await embed.submitSRC(embed.embedInput.value)).toBe(true);
			expect(wysiwyg.querySelector('iframe')).toBe(iframe);
			expect(iframe.getAttribute('src')).toBe(LEGACY);
		});

		it('still rejects a legacy LinkedIn URL as new input', async () => {
			const wysiwyg = await setup();
			expect(await editor.$.plugins.embed.submitSRC(LEGACY)).toBe(false);
			expect(wysiwyg.querySelector('iframe')).toBeNull();
		});
	});

	describe('custom patterns with the g / y flag', () => {
		it('are recognized every time', async () => {
			editor = createTestEditor({
				plugins: { embed: Embed },
				buttonList: [['embed']],
				embed: {
					urlPatterns: [/^https:\/\/g\.example\.com\//g],
					embedQuery: {
						sticky: { pattern: /https:\/\/y\.example\.com\/(\w+)/y, action: (url) => url, tag: 'iframe' },
					},
				},
			});
			await waitForEditorReady(editor);
			const frame = (src) => Object.assign(document.createElement('iframe'), { src });
			for (let i = 0; i < 3; i++) {
				expect(Embed.component(frame('https://g.example.com/a'))).not.toBeNull();
				expect(editor.$.plugins.embed.findProcessUrl('https://y.example.com/abc')).not.toBeNull();
			}
		});

		it('leave the pattern reusable by the service action', async () => {
			const sticky = /https:\/\/y\.example\.com\/(\w+)/y;
			editor = createTestEditor({
				plugins: { embed: Embed },
				buttonList: [['embed']],
				embed: {
					embedQuery: { sticky: { pattern: sticky, action: (url) => `https://y.example.com/embed/${url.match(sticky)[1]}`, tag: 'iframe' } },
				},
			});
			await waitForEditorReady(editor);
			expect(editor.$.plugins.embed.findProcessUrl('https://y.example.com/abc').url).toBe('https://y.example.com/embed/abc');
		});

		it('keep a scriptSrcWhitelist script every time', async () => {
			editor = createTestEditor({
				plugins: { embed: Embed },
				buttonList: [['embed']],
				embed: { scriptSrcWhitelist: [/^https:\/\/platform\.twitter\.com\/widgets\.js$/g] },
			});
			await waitForEditorReady(editor);
			const wysiwyg = editor.$.frameContext.get('wysiwyg');
			editor.$.html.set('<p>before</p>');
			const code = '<blockquote class="twitter-tweet"><a href="https://twitter.com/jack/status/20">x</a></blockquote><script src="https://platform.twitter.com/widgets.js"></script>';
			for (let i = 0; i < 3; i++) {
				const t = wysiwyg.querySelector('p').firstChild;
				editor.$.selection.setRange(t, 0, t, 0);
				expect(await editor.$.plugins.embed.submitSRC(code)).toBe(true);
			}
			expect(document.querySelectorAll('html > script[src*="widgets.js"]')).toHaveLength(3);
			expect(wysiwyg.querySelector('script')).toBeNull();
		});
	});

	describe('with the video plugin', () => {
		it('keeps an embed instagram post in the embed plugin (video loaded first)', async () => {
			const wysiwyg = await setup({ video: Video, embed: Embed });
			await editor.$.plugins.embed.submitSRC('https://www.instagram.com/p/CxYz123AbC/');

			const iframe = wysiwyg.querySelector('iframe');
			expect(pluginOf(iframe)).toBe('embed');

			editor.$.html.set(editor.$.html.get());
			expect(pluginOf(wysiwyg.querySelector('iframe'))).toBe('embed');
		});

		it('keeps an embed instagram reel in the embed plugin (video loaded first)', async () => {
			const wysiwyg = await setup({ video: Video, embed: Embed });
			await editor.$.plugins.embed.submitSRC('https://www.instagram.com/reel/CxYz123AbC/');
			expect(pluginOf(wysiwyg.querySelector('iframe'))).toBe('embed');
		});

		it('keeps a video iframe in the video plugin (embed loaded first)', async () => {
			const wysiwyg = await setup({ embed: Embed, video: Video });
			editor.$.html.set(
				'<div class="se-component se-video-container"><figure><iframe src="https://www.facebook.com/user/videos/123456"></iframe></figure></div>',
			);

			expect(pluginOf(wysiwyg.querySelector('iframe'))).toBe('video');
		});
	});

	describe('deferred edits and widget replacement', () => {
		const quote = (id) => `<blockquote class="twitter-tweet"><a href="https://twitter.com/jack/status/${id}">x</a></blockquote>`;
		const widget = (id) => `<div class="twitter-tweet-rendered"><iframe src="https://platform.twitter.com/embed/Tweet.html?id=${id}"></iframe></div>`;

		it('follows a deferred replacement of the still-selected iframe after modal close', async () => {
			const wysiwyg = await setup();
			const { component, plugins } = editor.$;
			const embed = plugins.embed;
			await embed.submitSRC('https://codepen.io/u/pen/a');
			component.select(wysiwyg.querySelector('iframe'), 'embed');
			jest.spyOn(component, 'isHoverSelected', 'get').mockReturnValue(false);
			let complete;
			editor.events.onEmbedInputBefore = ({ handler }) => {
				complete = handler;
			};
			embed.componentEdit();
			await embed.submitSRC('<iframe src="https://codepen.io/u/embed/newA"></iframe>');
			embed.modal.close();
			// Modal.close clears ui.opendModal on the next task.
			await new Promise((resolve) => setTimeout(resolve, 0));
			complete();

			const replacement = wysiwyg.querySelector('iframe');
			expect(replacement.getAttribute('src')).toBe('https://codepen.io/u/embed/newA');
			expect(component.currentTarget).toBe(replacement);
			await embed.componentDestroy(component.currentTarget);
			expect(wysiwyg.querySelector('.se-embed-container')).toBeNull();
		});

		it('applies a deferred edit to its own embed, not to a different one selected in the meantime', async () => {
			const wysiwyg = await setup();
			const embed = editor.$.plugins.embed;
			editor.$.html.set(['a', 'b'].map((id) =>
				`<div class="se-component se-embed-container"><figure><iframe src="https://codepen.io/u/embed/${id}"></iframe></figure></div>`,
			).join(''));
			const [first, second] = wysiwyg.querySelectorAll('iframe');
			const firstCover = first.closest('figure');
			const secondCover = second.closest('figure');
			let complete;
			editor.events.onEmbedInputBefore = ({ handler }) => {
				complete = handler;
			};

			embed.componentSelect(first);
			embed.modal.isUpdate = true;
			embed.modalOn(true);
			expect(await embed.submitSRC('<iframe src="https://codepen.io/u/embed/newA"></iframe>')).toBe(true);
			embed.modal.isUpdate = false;
			embed.componentSelect(second);
			complete();

			expect(firstCover.querySelector('iframe').getAttribute('src')).toBe('https://codepen.io/u/embed/newA');
			expect(secondCover.querySelector('iframe')).toBe(second);
			expect(second.getAttribute('src')).toBe('https://codepen.io/u/embed/b');
			// the plugin and its figure stay on the selected embed
			expect(embed.figure._element).toBe(second);
			embed.modalOn(true);
			expect(embed.embedInput.value).toBe('https://codepen.io/u/embed/b');
		});

		it.each(['load', 'error'])('keeps the temporary script out of redo after a size edit and script %s', async (event) => {
			const wysiwyg = await setup(undefined, { scriptSrcWhitelist: ['https://platform.twitter.com/'] });
			const embed = editor.$.plugins.embed;
			const code = '<iframe src="https://codepen.io/u/embed/a"></iframe><script src="https://platform.twitter.com/widgets.js"></script>';
			await embed.submitSRC(code);
			embed.componentSelect(wysiwyg.querySelector('iframe'));
			embed.modal.isUpdate = true;
			embed.modalOn(true);
			embed.inputX.value = '321px';
			expect(await embed.submitSRC(code)).toBe(true);
			loadingScript('widgets.js').dispatchEvent(new Event(event));
			editor.$.history.undo();
			editor.$.history.redo();
			expect(wysiwyg.querySelector('iframe').style.width).toBe('321px');
			expect(wysiwyg.querySelector('script')).toBeNull();
		});

		describe('a size edit while the script loads', () => {
			const code = '<iframe src="https://codepen.io/u/embed/a"></iframe><script src="https://platform.twitter.com/widgets.js"></script>';
			const steps = () => {
				const root = editor.$.history.getRootStack()[editor.$.frameContext.get('key')];
				return root.value.slice(0, root.index + 1).map((v) => v.content);
			};
			const sizeEdit = async () => {
				const wysiwyg = await setup(undefined, { scriptSrcWhitelist: ['https://platform.twitter.com/'] });
				const embed = editor.$.plugins.embed;
				await embed.submitSRC(code);
				embed.componentSelect(wysiwyg.querySelector('iframe'));
				embed.modal.isUpdate = true;
				embed.modalOn(true);
				embed.inputX.value = '321px';
				expect(await embed.submitSRC(code)).toBe(true);
				return { wysiwyg, embed };
			};

			it('keeps the script out of steps recorded by others while it loads (figure controls, another embed) and of the contents', async () => {
				const { wysiwyg, embed } = await sizeEdit();
				// a figure control (handle resize / align) records its own step
				embed.figure.setAlign(wysiwyg.querySelector('iframe'), 'center');
				editor.$.history.push(false);
				// another embed is inserted while the first script loads
				embed.modal.isUpdate = false;
				const t = wysiwyg.querySelector('p')?.firstChild;
				if (t) editor.$.selection.setRange(t, 0, t, 0);
				expect(await embed.submitSRC('https://codepen.io/u/pen/other')).toBe(true);

				expect(steps().some((c) => c.includes('<script'))).toBe(false);
				expect(editor.$.html.get()).not.toContain('<script');
				expect(loadingScript('widgets.js')).not.toBeNull();

				destroyTestEditor(editor);
				editor = null;
				expect(loadingScript('widgets.js')).toBeNull();
			});

			it('records the edit without the script, which stays loading', async () => {
				const { wysiwyg } = await sizeEdit();
				const script = loadingScript('widgets.js');
				expect(script).not.toBeNull();
				expect(wysiwyg.querySelector('script')).toBeNull();
				expect(script.onload).toEqual(expect.any(Function));
				expect(steps().some((c) => c.includes('<script'))).toBe(false);
			});

			it('keeps the script out of every step when the embed is deleted before the script loads', async () => {
				const { wysiwyg, embed } = await sizeEdit();
				await embed.componentDestroy(wysiwyg.querySelector('iframe'));
				expect(steps().some((c) => c.includes('<script'))).toBe(false);
				editor.$.history.undo();
				expect(wysiwyg.querySelector('iframe').style.width).toBe('321px');
				expect(wysiwyg.querySelector('script')).toBeNull();
			});

			it('keeps the script out of every step when the code is replaced before the script loads', async () => {
				const { wysiwyg, embed } = await sizeEdit();
				embed.componentSelect(wysiwyg.querySelector('iframe'));
				embed.modal.isUpdate = true;
				embed.modalOn(true);
				expect(await embed.submitSRC('<iframe src="https://codepen.io/u/embed/b"></iframe>')).toBe(true);
				expect(steps().some((c) => c.includes('<script'))).toBe(false);
				editor.$.history.undo();
				expect(wysiwyg.querySelector('script')).toBeNull();
			});
		});

		it.each(['before the first size observation', 'without changing size'])(
			'retains selection and the rendered widget on redo when it replaces the quote %s',
			async (timing) => {
				const wysiwyg = await setup();
				const observe = jest.spyOn(window.ResizeObserver.prototype, 'observe');
				expect(await editor.$.plugins.embed.submitSRC(quote(20))).toBe(true);
				const cover = wysiwyg.querySelector('.se-embed-container figure');
				const component = editor.$.component;
				component.select(cover.querySelector('blockquote'), 'embed');
				jest.spyOn(component, 'isHoverSelected', 'get').mockReturnValue(false);
				const observer = observe.mock.instances[observe.mock.calls.findIndex(([target]) => target === cover)];
				if (timing === 'without changing size') observer.callback([]);

				cover.querySelector('blockquote').outerHTML = widget(20);
				if (timing === 'before the first size observation') observer.callback([]);
				await new Promise((resolve) => setTimeout(resolve, 0));

				expect(component.currentTarget).toBe(cover.firstElementChild);
				editor.$.history.undo();
				expect(wysiwyg.querySelector('.se-embed-container')).toBeNull();
				editor.$.history.redo();
				expect(wysiwyg.querySelector('.se-embed-container iframe')?.src).toContain('Tweet.html?id=20');
			},
		);

		it('keeps watching the edited widget when the previous script fails late', async () => {
			const wysiwyg = await setup();
			const embed = editor.$.plugins.embed;
			embed.pluginOptions.scriptSrcWhitelist = ['https://platform.twitter.com/'];
			const code = (id) => quote(id) + `<script src="https://platform.twitter.com/${id}.js"></script>`;
			expect(await embed.submitSRC(code(20))).toBe(true);
			const cover = wysiwyg.querySelector('.se-embed-container figure');
			const firstScript = loadingScript('20.js');
			embed.componentSelect(cover.querySelector('blockquote'));
			embed.modal.isUpdate = true;
			embed.modalOn(true);
			expect(await embed.submitSRC(code(21))).toBe(true);
			expect(loadingScript('21.js')).not.toBeNull();

			firstScript.dispatchEvent(new Event('error'));
			cover.querySelector('blockquote').outerHTML = widget(21);
			await new Promise((resolve) => setTimeout(resolve, 0));

			editor.$.history.undo();
			editor.$.history.redo();
			expect(wysiwyg.querySelector('.se-embed-container iframe')?.src).toContain('Tweet.html?id=21');
		});
	});
});
