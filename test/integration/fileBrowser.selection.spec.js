import { createTestEditor, destroyTestEditor, waitForEditorReady } from '../__mocks__/editorIntegration';
import {
	image,
	video,
	audio,
	fileUpload,
	imageGallery,
	videoGallery,
	audioGallery,
	fileGallery,
	fileBrowser,
} from '../../src/plugins';

const items = [
	{ type: 'image', src: 'https://example.com/photo.png', name: 'photo.png' },
	{ type: 'video', src: 'https://example.com/movie.mp4', name: 'movie.mp4', frame: 'video' },
	{ type: 'audio', src: 'https://example.com/sound.mp3', name: 'sound.mp3' },
	{ type: 'file', src: 'https://example.com/document.pdf', name: 'document.pdf' },
	{ src: 'https://example.com/untyped.pdf', name: 'untyped.pdf' },
];

function clickItem(browser, type) {
	const item = browser.list.querySelector(`[data-type="${type}"]`);
	expect(item).not.toBeNull();
	item.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
}

describe('File browser selection', () => {
	let editor;

	beforeEach(async () => {
		jest.spyOn(console, 'warn').mockImplementation(() => {});
		editor = createTestEditor({
			plugins: {
				image,
				video,
				audio,
				fileUpload,
				imageGallery,
				videoGallery,
				audioGallery,
				fileGallery,
				fileBrowser,
			},
			buttonList: [['imageGallery', 'videoGallery', 'audioGallery', 'fileGallery', 'fileBrowser']],
			fileUpload: { uploadUrl: '/upload' },
			imageGallery: { data: items.filter((item) => item.type === 'image') },
			videoGallery: { data: items.filter((item) => item.type === 'video') },
			audioGallery: { data: items.filter((item) => item.type === 'audio') },
			fileGallery: { data: items.filter((item) => item.type === 'file') },
			fileBrowser: { data: items },
		});
		await waitForEditorReady(editor);
		editor.$.html.set('<p>before</p>');
		const text = editor.$.frameContext.get('wysiwyg').querySelector('p').firstChild;
		editor.$.selection.setRange(text, text.length, text, text.length);
	});

	afterEach(() => {
		if (editor) destroyTestEditor(editor);
		editor = null;
		jest.restoreAllMocks();
	});

	it.each([
		['image', 'image', 'create', 'img'],
		['video', 'video', 'create', 'video'],
		['audio', 'audio', 'submitURL', 'audio'],
		['file', 'fileUpload', 'create', 'a[data-se-file-download]'],
	])('inserts %s after its gallery was used as a picker', async (type, pluginName, method, selector) => {
		const plugins = editor.$.plugins;
		const picker = plugins[type + 'Gallery'];
		const callback = jest.fn(function () {
			expect(this).toBe(picker);
			expect(picker.browser.area.style.display).toBe('none');
		});
		const open = jest.spyOn(picker.browser, 'open');
		picker.open(callback);
		expect(open).toHaveBeenCalledWith({ onSelectfunction: callback });
		clickItem(picker.browser, type);
		expect(callback).toHaveBeenCalledTimes(1);
		expect(callback.mock.calls[0][0].getAttribute('data-command')).toBe(
			items.find((item) => item.type === type).src,
		);

		const insert = jest.spyOn(plugins[pluginName], method);
		plugins.fileBrowser.open();
		clickItem(plugins.fileBrowser.browser, type);

		expect(callback).toHaveBeenCalledTimes(1);
		expect(insert).toHaveBeenCalledTimes(1);
		await new Promise((resolve) => setTimeout(resolve, 0));
		const inserted = editor.$.frameContext.get('wysiwyg').querySelector(selector);
		expect(inserted).not.toBeNull();
		expect(inserted.getAttribute(type === 'file' ? 'href' : 'src')).toBe(
			items.find((item) => item.type === type).src,
		);
	});
	it('reports an item without a type instead of inserting it', () => {
		const error = jest.spyOn(console, 'error').mockImplementation(() => {});
		const browser = editor.$.plugins.fileBrowser;
		const html = editor.$.frameContext.get('wysiwyg').innerHTML;
		browser.open();
		clickItem(browser.browser, '');
		expect(editor.$.frameContext.get('wysiwyg').innerHTML).toBe(html);
		expect(editor.$.plugins.fileUpload.fileManager.infoList).toHaveLength(0);
		expect(error).toHaveBeenCalledWith(expect.stringContaining('[SUNEDITOR.plugin.fileBrowser.error]'), {
			type: '',
			src: 'https://example.com/untyped.pdf',
		});
		error.mockRestore();
	});

	it('keeps a custom fileBrowser picker callback in control of selection', () => {
		const callback = jest.fn();
		const plugins = editor.$.plugins;
		const insert = jest.spyOn(plugins.fileUpload, 'create');
		plugins.fileBrowser.open(callback);
		clickItem(plugins.fileBrowser.browser, 'file');
		expect(callback).toHaveBeenCalledTimes(1);
		expect(callback.mock.calls[0][0].getAttribute('data-command')).toBe('https://example.com/document.pdf');
		expect(plugins.fileBrowser.browser.area.style.display).toBe('none');
		expect(insert).not.toHaveBeenCalled();
		expect(editor.$.frameContext.get('wysiwyg').querySelector('a[data-se-file-download]')).toBeNull();
	});

	it('uses default insertion when the Browser is reopened without a picker callback', () => {
		const picker = editor.$.plugins.fileBrowser;
		const callback = jest.fn();
		picker.open(callback);
		picker.browser.open();
		clickItem(picker.browser, 'file');
		expect(callback).not.toHaveBeenCalled();
		const inserted = editor.$.frameContext.get('wysiwyg').querySelector('a[data-se-file-download]');
		expect(inserted).not.toBeNull();
		expect(inserted.getAttribute('href')).toBe('https://example.com/document.pdf');
	});

	it.each([
		['imageGallery', 'image'],
		['videoGallery', 'video'],
		['audioGallery', 'audio'],
		['fileGallery', 'file'],
		['fileBrowser', 'file'],
	])(
		'closes the %s picker without its callback, then inserts on a plain open (overridden browserInit)',
		(name, type) => {
			const picker = editor.$.plugins[name];
			const callback = jest.fn();
			picker.browserInit = jest.fn();
			picker.open(callback);
			picker.browser.close();
			expect(callback).not.toHaveBeenCalled();
			expect(picker.browserInit).toHaveBeenCalledTimes(1);
			expect(picker.browser.area.style.display).toBe('none');

			const selector = jest.spyOn(picker.browser, 'selectorHandler').mockImplementation(() => {});
			picker.open();
			clickItem(picker.browser, type);
			expect(callback).not.toHaveBeenCalled();
			expect(selector).toHaveBeenCalledTimes(1);
			expect(selector.mock.calls[0][0].getAttribute('data-type')).toBe(type);
		},
	);

	it.each(['Escape', 'close button'])('clears a canceled picker via %s before fileBrowser inserts', async (mode) => {
		const picker = editor.$.plugins.imageGallery;
		const callback = jest.fn();
		picker.open(callback);
		if (mode === 'Escape') {
			document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
		} else {
			picker.browser.area.querySelector('[data-command="close"]').click();
		}
		expect(picker.browser.area.style.display).toBe('none');
		editor.$.plugins.fileBrowser.open();
		clickItem(editor.$.plugins.fileBrowser.browser, 'image');
		await new Promise((resolve) => setTimeout(resolve, 0));
		expect(editor.$.frameContext.get('wysiwyg').querySelector('img').getAttribute('src')).toBe(items[0].src);
		expect(callback).not.toHaveBeenCalled();
	});

	it('preserves a new picker session opened by the selected callback', () => {
		const picker = editor.$.plugins.fileBrowser;
		const insert = jest.spyOn(editor.$.plugins.fileUpload, 'create');
		const nextCallback = jest.fn();
		const callback = jest.fn(() => {
			expect(picker.browser.area.style.display).toBe('none');
			picker.open(nextCallback);
		});
		picker.open(callback);
		clickItem(picker.browser, 'file');
		expect(callback).toHaveBeenCalledTimes(1);
		expect(nextCallback).not.toHaveBeenCalled();
		expect(picker.browser.area.style.display).not.toBe('none');
		clickItem(picker.browser, 'file');
		expect(callback).toHaveBeenCalledTimes(1);
		expect(nextCallback).toHaveBeenCalledTimes(1);
		expect(nextCallback.mock.calls[0][0].getAttribute('data-command')).toBe('https://example.com/document.pdf');
		expect(picker.browser.area.style.display).toBe('none');
		expect(insert).not.toHaveBeenCalled();
	});
});

describe('File browser selection without gallery plugins', () => {
	const typedItems = [
		{ type: 'image', src: 'https://example.com/photo.png', name: 'photo.png' },
		{ type: 'video', src: 'https://example.com/movie.mp4', name: 'movie.mp4', frame: 'video' },
		{ type: 'video', src: 'https://www.youtube.com/watch?v=abcdefghijk', name: 'clip', frame: 'iframe' },
		{ type: 'audio', src: 'https://example.com/sound.mp3', name: 'sound.mp3' },
		{ type: 'file', src: 'https://example.com/document.pdf', name: 'document.pdf' },
		{ type: 'pdf', src: 'https://example.com/unknown.bin', name: 'unknown.bin' },
	];
	let editor;

	async function setupEditor(plugins) {
		editor = createTestEditor({
			plugins: { ...plugins, fileBrowser },
			buttonList: [['fileBrowser']],
			fileUpload: { uploadUrl: '/upload' },
			fileBrowser: { data: typedItems },
		});
		await waitForEditorReady(editor);
		editor.$.html.set('<p>before</p>');
		const text = editor.$.frameContext.get('wysiwyg').querySelector('p').firstChild;
		editor.$.selection.setRange(text, text.length, text, text.length);
	}

	function clickBySrc(src) {
		const item = editor.$.plugins.fileBrowser.browser.list.querySelector(`[data-command="${src}"]`);
		expect(item).not.toBeNull();
		item.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
	}

	beforeEach(() => {
		jest.spyOn(console, 'warn').mockImplementation(() => {});
	});

	afterEach(() => {
		if (editor) destroyTestEditor(editor);
		editor = null;
		jest.restoreAllMocks();
	});

	it.each([
		['image', 'https://example.com/photo.png', 'img', 'src', 'https://example.com/photo.png'],
		['video', 'https://example.com/movie.mp4', 'video', 'src', 'https://example.com/movie.mp4'],
		[
			'iframe video',
			'https://www.youtube.com/watch?v=abcdefghijk',
			'iframe',
			'src',
			'youtube.com/embed/abcdefghijk',
		],
		['audio', 'https://example.com/sound.mp3', 'audio', 'src', 'https://example.com/sound.mp3'],
		[
			'file',
			'https://example.com/document.pdf',
			'a[data-se-file-download]',
			'href',
			'https://example.com/document.pdf',
		],
	])('inserts a %s item through its insertion plugin', async (_label, src, selector, attr, expected) => {
		await setupEditor({ image, video, audio, fileUpload });
		const plugins = editor.$.plugins;
		['imageGallery', 'videoGallery', 'audioGallery', 'fileGallery'].forEach((name) =>
			expect(plugins[name]).toBeUndefined(),
		);
		const error = jest.spyOn(console, 'error');

		plugins.fileBrowser.open();
		clickBySrc(src);
		await new Promise((resolve) => setTimeout(resolve, 0));

		const inserted = editor.$.frameContext.get('wysiwyg').querySelectorAll(selector);
		expect(inserted).toHaveLength(1);
		expect(inserted[0].getAttribute(attr)).toContain(expected);
		expect(plugins.fileBrowser.browser.area.style.display).toBe('none');
		expect(error).not.toHaveBeenCalledWith(
			expect.stringContaining('[SUNEDITOR.plugin.fileBrowser.error]'),
			expect.anything(),
		);
	});

	it('reports the missing insertion plugin and inserts nothing', async () => {
		await setupEditor({ image, audio, fileUpload });
		const error = jest.spyOn(console, 'error').mockImplementation(() => {});
		const wysiwyg = editor.$.frameContext.get('wysiwyg');
		const html = wysiwyg.innerHTML;
		const browser = editor.$.plugins.fileBrowser;
		expect(editor.$.plugins.video).toBeUndefined();

		browser.open();
		clickBySrc('https://example.com/movie.mp4');
		await new Promise((resolve) => setTimeout(resolve, 0));

		expect(error).toHaveBeenCalledTimes(1);
		expect(error).toHaveBeenCalledWith(
			'[SUNEDITOR.plugin.fileBrowser.error] The "video" plugin is required to insert "video" items.',
			{ type: 'video', src: 'https://example.com/movie.mp4' },
		);
		expect(wysiwyg.innerHTML).toBe(html);
		expect(wysiwyg.querySelector('video, iframe')).toBeNull();

		// other types still insert through their registered plugins (console.error was checked above)
		browser.open();
		clickBySrc('https://example.com/document.pdf');
		expect(wysiwyg.querySelector('a[data-se-file-download]').getAttribute('href')).toBe(
			'https://example.com/document.pdf',
		);
	});

	it('reports an item with an unknown type and inserts nothing', async () => {
		await setupEditor({ image, video, audio, fileUpload });
		const error = jest.spyOn(console, 'error').mockImplementation(() => {});
		const wysiwyg = editor.$.frameContext.get('wysiwyg');
		const html = wysiwyg.innerHTML;

		editor.$.plugins.fileBrowser.open();
		clickBySrc('https://example.com/unknown.bin');

		expect(error).toHaveBeenCalledTimes(1);
		expect(error).toHaveBeenCalledWith(
			'[SUNEDITOR.plugin.fileBrowser.error] Item "type" must be "image", "video", "audio" or "file".',
			{ type: 'pdf', src: 'https://example.com/unknown.bin' },
		);
		expect(wysiwyg.innerHTML).toBe(html);
	});
});
