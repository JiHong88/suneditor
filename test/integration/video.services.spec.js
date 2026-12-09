/**
 * @fileoverview Video URL conversion, checked in a real editor:
 * - YouTube: share time `t=` -> `start=`, no double `?`, share-only params dropped, nocookie host kept
 * - Vimeo: unlisted `vimeo.com/<id>/<hash>` -> `?h=<hash>`; the default Vimeo embed code (`<div><iframe>..</iframe></div><script>`)
 * - Dailymotion / TikTok / Loom / Wistia links were inserted as an unplayable `<video>`; now an iframe recognized as a video
 * - the YouTube / Vimeo conversion only applies to those hosts (a `.mp4` in a `youtube` folder stays a video file)
 */

import { createTestEditor, destroyTestEditor, waitForEditorReady } from '../__mocks__/editorIntegration';
import Video from '../../src/plugins/modal/video';

const CASES = [
	// youtube
	['https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'https://www.youtube.com/embed/dQw4w9WgXcQ'],
	['https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42s', 'https://www.youtube.com/embed/dQw4w9WgXcQ?start=42'],
	['https://youtu.be/dQw4w9WgXcQ?si=AbCdEf123&t=90', 'https://www.youtube.com/embed/dQw4w9WgXcQ?start=90'],
	['https://youtu.be/dQw4w9WgXcQ/', 'https://www.youtube.com/embed/dQw4w9WgXcQ'],
	['https://www.youtube.com/shorts/dQw4w9WgXcQ?feature=share', 'https://www.youtube.com/embed/dQw4w9WgXcQ'],
	['https://m.youtube.com/watch?v=dQw4w9WgXcQ&t=1m30s', 'https://www.youtube.com/embed/dQw4w9WgXcQ?start=90'],
	['https://www.youtube.com/embed/dQw4w9WgXcQ?start=30&rel=0', 'https://www.youtube.com/embed/dQw4w9WgXcQ?start=30&rel=0'],
	['https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ', 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ'],
	['https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=PL123', 'https://www.youtube.com/embed/dQw4w9WgXcQ?list=PL123'],
	['www.youtube.com/watch?v=dQw4w9WgXcQ', 'https://www.youtube.com/embed/dQw4w9WgXcQ'],
	['https://www.youtube.com/watch?v=dQw4w9WgXcQ#t=1m30s', 'https://www.youtube.com/embed/dQw4w9WgXcQ?start=90'],
	['https://youtu.be/dQw4w9WgXcQ#t=42', 'https://www.youtube.com/embed/dQw4w9WgXcQ?start=42'],
	['https://www.youtube.com/watch?time_continue=15&v=dQw4w9WgXcQ', 'https://www.youtube.com/embed/dQw4w9WgXcQ?start=15'],
	['https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42&list=PL123', 'https://www.youtube.com/embed/dQw4w9WgXcQ?start=42&list=PL123'],
	['https://www.youtube.com/embed/dQw4w9WgXcQ?start=30&t=99', 'https://www.youtube.com/embed/dQw4w9WgXcQ?start=30'],
	['https://www.youtube.com/watch?v=dQw4w9WgXcQ&start=1m30s', 'https://www.youtube.com/embed/dQw4w9WgXcQ?start=90'],
	['https://www.youtube.com/watch?v=dQw4w9WgXcQ&start=&t=10', 'https://www.youtube.com/embed/dQw4w9WgXcQ?start=10'],
	['https://www.youtube.com/watch?v=dQw4w9WgXcQ&time_continue=42&t=10', 'https://www.youtube.com/embed/dQw4w9WgXcQ?start=10'],
	['https://www.youtube.com/watch/dQw4w9WgXcQ?t=42', 'https://www.youtube.com/embed/dQw4w9WgXcQ?start=42'],
	['https://www.youtube.com/e/dQw4w9WgXcQ', 'https://www.youtube.com/embed/dQw4w9WgXcQ'],
	// vimeo
	['https://vimeo.com/76979871', 'https://player.vimeo.com/video/76979871'],
	['https://vimeo.com/76979871/8272103f6e', 'https://player.vimeo.com/video/76979871?h=8272103f6e'],
	['https://vimeo.com/76979871/8272103f6e?share=copy', 'https://player.vimeo.com/video/76979871?h=8272103f6e'],
	['https://vimeo.com/channels/staffpicks/76979871', 'https://player.vimeo.com/video/76979871'],
	['https://vimeo.com/76979871#t=30s', 'https://player.vimeo.com/video/76979871#t=30s'],
	['https://vimeo.com/76979871/8272103f6e#t=1m5s', 'https://player.vimeo.com/video/76979871?h=8272103f6e#t=1m5s'],
	['https://vimeo.com/showcase/123456/video/76979871', 'https://player.vimeo.com/video/76979871'],
	['https://vimeo.com/album/123456/video/76979871', 'https://player.vimeo.com/video/76979871'],
	['https://vimeo.com/channels/1234567/76979871', 'https://player.vimeo.com/video/76979871'],
	// an unlisted hash made only of digits
	['https://vimeo.com/76979871/1234567890', 'https://player.vimeo.com/video/76979871?h=1234567890'],
	// live events and showcases keep their own embed page (their id is not a video id)
	['https://vimeo.com/event/4567', 'https://vimeo.com/event/4567/embed'],
	['https://vimeo.com/event/4567/embed', 'https://vimeo.com/event/4567/embed'],
	['https://vimeo.com/event/4567/embed/1a2b3c4d5e', 'https://vimeo.com/event/4567/embed/1a2b3c4d5e'],
	['https://vimeo.com/showcase/111', 'https://vimeo.com/showcase/111/embed'],
	['https://vimeo.com/showcase/111/embed', 'https://vimeo.com/showcase/111/embed'],
	['https://player.vimeo.com/video/76979871?h=8272103f6e&badge=0', 'https://player.vimeo.com/video/76979871?h=8272103f6e&badge=0'],
	[
		'<div style="padding:56.25% 0 0 0;position:relative;"><iframe src="https://player.vimeo.com/video/76979871?h=8272103f6e&amp;badge=0" frameborder="0" allowfullscreen></iframe></div><script src="https://player.vimeo.com/api/player.js"></script>',
		'https://player.vimeo.com/video/76979871?h=8272103f6e&badge=0',
	],
	// services that were inserted as <video>
	['https://www.dailymotion.com/video/x8abcde', 'https://www.dailymotion.com/embed/video/x8abcde'],
	['https://dai.ly/x8abcde', 'https://www.dailymotion.com/embed/video/x8abcde'],
	['<iframe src="https://www.dailymotion.com/embed/video/x8abcde"></iframe>', 'https://www.dailymotion.com/embed/video/x8abcde'],
	['https://www.tiktok.com/@user/video/7234567890123456789?is_from_webapp=1', 'https://www.tiktok.com/embed/v2/7234567890123456789'],
	['https://www.loom.com/share/0281766fa2d04bb788eaf19e65135184', 'https://www.loom.com/embed/0281766fa2d04bb788eaf19e65135184'],
	['https://home.wistia.com/medias/e4a27b971d', 'https://fast.wistia.net/embed/iframe/e4a27b971d'],
	['<iframe src="https://fast.wistia.net/embed/iframe/e4a27b971d"></iframe>', 'https://fast.wistia.net/embed/iframe/e4a27b971d'],
];

describe('Video URL conversion', () => {
	let editor;

	const setup = async () => {
		jest.spyOn(console, 'warn').mockImplementation(() => {});
		editor = createTestEditor({ plugins: { video: Video }, buttonList: [['video']] });
		await waitForEditorReady(editor);
		const wysiwyg = editor.$.frameContext.get('wysiwyg');
		editor.$.html.set('<p>before</p>');
		const t = wysiwyg.querySelector('p').firstChild;
		editor.$.selection.setRange(t, 6, t, 6);
		return wysiwyg;
	};

	const submit = (input) => {
		const plugin = editor.$.plugins.video;
		plugin.videoUrlFile.value = input;
		plugin.videoUrlFile.dispatchEvent(new Event('input'));
		return plugin.submitURL();
	};

	afterEach(() => {
		if (editor) destroyTestEditor(editor);
		editor = null;
		jest.restoreAllMocks();
	});

	it.each(CASES)('inserts %s as a recognized iframe %s', async (input, src) => {
		const wysiwyg = await setup();
		expect(await submit(input)).toBe(true);

		expect(wysiwyg.querySelector('video')).toBeNull();
		const iframe = wysiwyg.querySelector('iframe');
		expect(iframe.getAttribute('src')).toBe(src);
		expect(editor.$.component.get(iframe)?.pluginName).toBe('video');

		// the result converts to itself (edit / reload)
		expect(editor.$.plugins.video.findProcessUrl(src).url).toBe(src);
		editor.$.html.set(editor.$.html.get());
		expect(editor.$.component.get(wysiwyg.querySelector('iframe'))?.pluginName).toBe('video');
	});

	it.each(['youtube.com/@channel', 'youtube.com/x/../../admin', '<iframe src="/youtube.com/x/../../admin"></iframe>'])(
		'never inserts a youtube page without a video id as a path on this site (%s)',
		async (input) => {
			const wysiwyg = await setup();
			await submit(input);
			const el = wysiwyg.querySelector('iframe, video');
			expect(el.getAttribute('src')).toMatch(/^https:\/\/(?:www\.)?youtube\.com\//);
		},
	);

	it('matches a custom embedQuery entry before the built-in services', async () => {
		jest.spyOn(console, 'warn').mockImplementation(() => {});
		editor = createTestEditor({
			plugins: { video: Video },
			buttonList: [['video']],
			video: {
				embedQuery: {
					myTiktok: { pattern: /tiktok\.com\/@[^/]+\/video\/(\d+)/i, action: () => 'https://custom.example/tt', tag: 'iframe' },
				},
			},
		});
		await waitForEditorReady(editor);
		const plugin = editor.$.plugins.video;

		expect(plugin.findProcessUrl('https://www.tiktok.com/@user/video/7234567890123456789').url).toBe('https://custom.example/tt');
		// the built-in one still handles the other forms
		expect(plugin.findProcessUrl('https://www.tiktok.com/embed/v2/7234567890123456789').url).toBe(
			'https://www.tiktok.com/embed/v2/7234567890123456789',
		);
	});

	it('inserts pasted <iframe> code of an unknown service as an iframe recognized as a video', async () => {
		const wysiwyg = await setup();
		expect(await submit('<iframe src="https://player.unknown.example/v/1"></iframe>')).toBe(true);

		expect(wysiwyg.querySelector('video')).toBeNull();
		const iframe = wysiwyg.querySelector('iframe');
		expect(iframe.getAttribute('src')).toBe('https://player.unknown.example/v/1');
		expect(editor.$.component.get(iframe)?.pluginName).toBe('video');

		editor.$.html.set(editor.$.html.get());
		expect(editor.$.component.get(wysiwyg.querySelector('iframe'))?.pluginName).toBe('video');
	});

	it('switches the tag on update like on insert, and the file info follows the new element', async () => {
		const wysiwyg = await setup();
		const plugin = editor.$.plugins.video;
		const fm = plugin.fileManager;
		const update = async (input) => {
			plugin.componentSelect(wysiwyg.querySelector('iframe, video'));
			plugin.modal.isUpdate = true;
			expect(await submit(input)).toBe(true);
			editor.$.pluginManager.checkFileInfo(false);
			const el = wysiwyg.querySelector('iframe, video');
			expect(wysiwyg.querySelectorAll('iframe, video')).toHaveLength(1);
			expect(fm.infoList).toHaveLength(1);
			expect(fm.infoList[0].element).toBe(el);
			expect(fm.infoList[0].src).toBe(el.src);
			expect(editor.$.component.get(el)?.pluginName).toBe('video');
			return el;
		};

		await submit('https://cdn.example.com/clip.mp4');
		expect((await update('https://www.youtube.com/watch?v=abc')).nodeName).toBe('IFRAME');
		// a plain URL is a video, as on insert
		expect((await update('https://cdn.example.com/other.mp4')).nodeName).toBe('VIDEO');
		expect((await update('<iframe src="https://player.unknown.example/v/1"></iframe>')).nodeName).toBe('IFRAME');
		expect((await update('https://player.unknown.example/v/2')).nodeName).toBe('VIDEO');
	});

	it('converts every URL of a custom embedQuery service with a global (/g) pattern', async () => {
		jest.spyOn(console, 'warn').mockImplementation(() => {});
		editor = createTestEditor({
			plugins: { video: Video },
			buttonList: [['video']],
			video: {
				embedQuery: {
					gsvc: { pattern: /gsvc\.example\/v\//g, action: (url) => url.replace('/v/', '/embed/'), tag: 'iframe' },
				},
			},
		});
		await waitForEditorReady(editor);
		const plugin = editor.$.plugins.video;

		for (const id of [1, 2, 3]) {
			expect(plugin.findProcessUrl(`https://gsvc.example/v/${id}`)?.url).toBe(`https://gsvc.example/embed/${id}`);
		}
	});

	it('keeps a video file in a "youtube" folder as a video tag', async () => {
		const wysiwyg = await setup();
		expect(await submit('https://cdn.example.com/youtube/clip.mp4')).toBe(true);
		expect(wysiwyg.querySelector('iframe')).toBeNull();
		expect(wysiwyg.querySelector('video').getAttribute('src')).toBe('https://cdn.example.com/youtube/clip.mp4');
	});
});
