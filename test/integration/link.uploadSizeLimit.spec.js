/**
 * @fileoverview Link file upload size limits, checked in a real editor:
 * - download links in the content count toward the total `uploadSizeLimit`, like `fileUpload` files
 * - the image link tab uploads with the link options and is checked against the same total
 * - replacing the file of a download link registers it again with the new size
 */

import { createTestEditor, destroyTestEditor, waitForEditorReady } from '../__mocks__/editorIntegration';
import { link, image } from '../../src/plugins';

const FILE_LINK = '<p><a href="https://files.example/a.pdf" download="a.pdf" data-se-file-name="a.pdf" data-se-file-size="80">a.pdf</a></p>';

function selectFile(input, size) {
	const file = new File(['x'.repeat(size)], 'b.pdf', { type: 'application/pdf' });
	Object.defineProperty(input, 'files', { configurable: true, value: [file] });
	return /** @type {Promise<void>} */ (
		new Promise((resolve) => {
			input.dispatchEvent(new Event('change'));
			setTimeout(resolve, 0);
		})
	);
}

describe('Link upload size limits', () => {
	let editor;

	const setup = async () => {
		jest.spyOn(console, 'warn').mockImplementation(() => {});
		editor = createTestEditor({
			plugins: { link, image },
			buttonList: [['link', 'image']],
			link: { uploadUrl: '/upload', uploadSizeLimit: 100 },
		});
		await waitForEditorReady(editor);
		editor.$.html.set(FILE_LINK);
		editor.$.pluginManager.checkFileInfo(false);
		jest.spyOn(editor.$.ui, 'alertOpen').mockImplementation(() => {});
		return editor.$.plugins;
	};

	const mockUpload = (anchor, size) =>
		jest.spyOn(anchor.fileManager, 'asyncUpload').mockResolvedValue({
			responseText: JSON.stringify({ result: [{ url: 'https://files.example/b.pdf', name: 'b.pdf', size }] }),
		});

	afterEach(() => {
		if (editor) destroyTestEditor(editor);
		editor = null;
		jest.restoreAllMocks();
	});

	it('counts the download links in the content', async () => {
		const plugins = await setup();
		expect(plugins.link.__fileManagement.kind).toBe('link');
		expect(plugins.link.__fileManagement.getSize()).toBe(80);
	});

	it.each(['link', 'image'])('rejects an upload over the total from the %s modal', async (key) => {
		const plugins = await setup();
		const upload = mockUpload(plugins[key].anchor, 30);

		await selectFile(plugins[key].anchor.input, 30);

		expect(upload).not.toHaveBeenCalled();
		expect(editor.$.ui.alertOpen).toHaveBeenCalledWith(expect.stringContaining('total files'), 'error');
	});

	it('registers a replaced file with its new size', async () => {
		const plugins = await setup();
		const anchor = plugins.link.anchor;
		const a = editor.$.frameContext.get('wysiwyg').querySelector('a');
		mockUpload(anchor, 10);

		anchor.set(a);
		anchor.on(true);
		await selectFile(anchor.input, 10);
		await new Promise((r) => setTimeout(r, 0));
		expect(editor.$.ui.alertOpen).not.toHaveBeenCalled();

		expect(anchor.create(false)).toBe(a);
		expect(a.getAttribute('href')).toBe('https://files.example/b.pdf');
		expect(a.getAttribute('data-se-file-size')).toBe('10');

		editor.$.pluginManager.checkFileInfo(false);
		expect(plugins.link.__fileManagement.getSize()).toBe(10);
		expect(plugins.link.__fileManagement.infoList[0].src).toBe('https://files.example/b.pdf');
	});

	it('keeps the file info when an edited link keeps its URL (relative href)', async () => {
		const plugins = await setup();
		const anchor = plugins.link.anchor;
		const a = editor.$.frameContext.get('wysiwyg').querySelector('a');
		a.setAttribute('href', '/files/a.pdf');

		anchor.set(a);
		anchor.on(true);
		anchor.create(false);

		editor.$.pluginManager.checkFileInfo(false);
		expect(a.getAttribute('data-se-file-size')).toBe('80');
		expect(plugins.link.__fileManagement.getSize()).toBe(80);
	});
});

describe('Link download file info', () => {
	let editor;

	const setup = async (html, withImage = true) => {
		jest.spyOn(console, 'warn').mockImplementation(() => {});
		editor = createTestEditor({
			plugins: withImage ? { link, image } : { link },
			buttonList: [withImage ? ['link', 'image'] : ['link']],
			link: { uploadUrl: '/upload' },
			events: { onFileAction: jest.fn() },
		});
		await waitForEditorReady(editor);
		editor.$.html.set(html);
		editor.$.pluginManager.checkFileInfo(false);
		return editor.$.plugins.link.__fileManagement;
	};

	afterEach(() => {
		if (editor) destroyTestEditor(editor);
		editor = null;
		jest.restoreAllMocks();
	});

	it.each(['https://files.example/a.pdf', '/files/a.pdf'])('exposes the download URL in file info and events: %s', async (href) => {
		const fm = await setup(`<p><a href="${href}" download="a.pdf">a.pdf</a></p>`);
		const url = new URL(href, document.baseURI).href;
		expect(fm.infoList[0].src).toBe(url);
		expect(editor.$.eventManager.events.onFileAction).toHaveBeenCalledWith(
			expect.objectContaining({ pluginName: 'link', state: 'create', info: expect.objectContaining({ src: url }) }),
		);

		const onFileLoad = jest.fn();
		editor.$.eventManager.events.onFileLoad = onFileLoad;
		editor.$.pluginManager.resetFileInfo();
		editor.$.pluginManager.checkFileInfo(true);
		expect(onFileLoad).toHaveBeenCalledWith(
			expect.objectContaining({ pluginName: 'link', infoList: [expect.objectContaining({ src: url })] }),
		);
	});

	it('info.delete() removes the download link and reports one delete', async () => {
		const fm = await setup('<p>before <a href="https://files.example/a.pdf" download="a.pdf">a.pdf</a> after</p>');
		const wysiwyg = editor.$.frameContext.get('wysiwyg');
		const onFileAction = jest.fn();
		editor.$.eventManager.events.onFileAction = onFileAction;

		expect(fm.infoList).toHaveLength(1);
		await fm.infoList[0].delete();
		await new Promise((r) => setTimeout(r, 50));

		expect(wysiwyg.querySelector('a')).toBeNull();
		expect(wysiwyg.textContent).toContain('before');
		expect(fm.infoList).toHaveLength(0);
		expect(onFileAction.mock.calls.filter(([p]) => p.state === 'delete')).toHaveLength(1);
	});

	it('info.delete() on an image link removes the whole component with one history entry and delete event', async () => {
		const fm = await setup(
			'<div class="se-component se-image-container __se__float-none"><figure><a href="https://files.example/a.pdf" download="a.pdf" data-se-non-link="true"><img src="https://example.com/a.png"></a></figure></div>',
		);
		const wysiwyg = editor.$.frameContext.get('wysiwyg');
		const img = wysiwyg.querySelector('img');
		const destroy = jest.spyOn(editor.$.plugins.image, 'componentDestroy');
		const historyPush = jest.spyOn(editor.$.history, 'push');
		const onFileAction = jest.fn();
		const onImageAction = jest.fn();
		editor.$.eventManager.events.onFileAction = onFileAction;
		editor.$.eventManager.events.onImageAction = onImageAction;
		expect(fm.infoList).toHaveLength(1);

		await fm.infoList[0].delete();
		await new Promise((r) => setTimeout(r, 0));

		expect(destroy).toHaveBeenCalledWith(img);
		expect(wysiwyg.querySelector('a[download]')).toBeNull();
		expect(wysiwyg.querySelector('img')).toBeNull();
		expect(wysiwyg.querySelector('.se-image-container')).toBeNull();
		expect(fm.infoList).toHaveLength(0);
		expect(editor.$.plugins.image.fileManager.infoList).toHaveLength(0);
		expect(historyPush).toHaveBeenCalledTimes(1);
		expect(onFileAction.mock.calls.filter(([p]) => p.state === 'delete')).toHaveLength(1);
		expect(onImageAction.mock.calls.filter(([p]) => p.state === 'delete')).toHaveLength(1);
	});

	it('info.delete() removes a link and its image when the image plugin is disabled', async () => {
		const fm = await setup(
			'<p>before <a href="https://files.example/a.pdf" download="a.pdf"><img src="https://example.com/a.png"></a> after</p>',
			false,
		);
		const wysiwyg = editor.$.frameContext.get('wysiwyg');
		expect(wysiwyg.querySelector('a img')).not.toBeNull();
		const historyPush = jest.spyOn(editor.$.history, 'push');

		await fm.infoList[0].delete();

		expect(wysiwyg.querySelector('a')).toBeNull();
		expect(wysiwyg.querySelector('img')).toBeNull();
		expect(wysiwyg.textContent).toBe('before  after');
		expect(fm.infoList).toHaveLength(0);
		expect(historyPush).toHaveBeenCalledTimes(1);
	});

	it('info.delete() keeps an image link and its file info when component deletion is canceled', async () => {
		const fm = await setup(
			'<div class="se-component se-image-container __se__float-none"><figure><a href="https://files.example/a.pdf" download="a.pdf" data-se-non-link="true"><img src="https://example.com/a.png"></a></figure></div>',
		);
		const wysiwyg = editor.$.frameContext.get('wysiwyg');
		const fileInfo = fm.infoList[0];
		const historyPush = jest.spyOn(editor.$.history, 'push');
		const onFileAction = jest.fn();
		editor.$.eventManager.events.onFileAction = onFileAction;
		editor.$.eventManager.events.onImageDeleteBefore = jest.fn().mockResolvedValue(false);

		await fileInfo.delete();

		expect(wysiwyg.querySelector('a img')).not.toBeNull();
		expect(wysiwyg.querySelector('.se-image-container')).not.toBeNull();
		expect(fm.infoList).toEqual([fileInfo]);
		expect(historyPush).not.toHaveBeenCalled();
		expect(onFileAction).not.toHaveBeenCalled();
	});

	it('info.delete() of the only content of a line keeps an editable line', async () => {
		const fm = await setup(
			'<p><span style="color: red;"><a href="https://files.example/a.pdf" download="a.pdf">a.pdf</a></span></p>',
		);
		const wysiwyg = editor.$.frameContext.get('wysiwyg');

		await fm.infoList[0].delete();

		expect(wysiwyg.querySelector('a')).toBeNull();
		expect(wysiwyg.querySelector('p').innerHTML).toBe('<br>');
	});

	it('onFileLoad reports the plugin name of the download links', async () => {
		const onFileLoad = jest.fn();
		await setup('<p><a href="https://files.example/a.pdf" download="a.pdf">a.pdf</a></p>');
		editor.$.eventManager.events.onFileLoad = onFileLoad;

		// as on editor load: no info yet
		editor.$.pluginManager.resetFileInfo();
		editor.$.pluginManager.checkFileInfo(true);

		expect(onFileLoad).toHaveBeenCalledWith(expect.objectContaining({ pluginName: 'link' }));
	});

	it('info.select() selects the download link contents', async () => {
		const fm = await setup('<p>before <a href="https://files.example/a.pdf" download="a.pdf">a.pdf</a> after</p>');
		Element.prototype.scrollIntoView ||= () => {};

		fm.infoList[0].select();

		expect(editor.$.selection.get().toString()).toBe('a.pdf');
	});

	it('info.select() and info.delete() act on the live link after undo and redo', async () => {
		const fm = await setup('<p>before <a href="https://files.example/a.pdf" download="a.pdf">a.pdf</a> after</p>');
		Element.prototype.scrollIntoView ||= () => {};
		const wysiwyg = editor.$.frameContext.get('wysiwyg');
		const info = fm.infoList[0];
		editor.$.history.push(false);
		wysiwyg.querySelector('p').appendChild(document.createTextNode(' more'));
		editor.$.history.push(false);

		editor.$.history.undo();
		expect(wysiwyg.textContent).not.toContain('more');
		expect(info.element).toBe(wysiwyg.querySelector('a'));
		editor.$.history.redo();
		expect(wysiwyg.textContent).toContain('more');
		expect(info.element).toBe(wysiwyg.querySelector('a'));
		expect(fm.infoList).toEqual([info]);

		info.select();
		expect(editor.$.selection.get().toString()).toBe('a.pdf');

		await info.delete();
		expect(wysiwyg.querySelector('a')).toBeNull();
		expect(fm.infoList).toHaveLength(0);
	});

	it('info.delete() of an image removes the live component after undo', async () => {
		await setup(
			'<div class="se-component se-image-container __se__float-none"><figure><img src="https://example.com/a.png"></figure></div><p>x</p>',
		);
		const wysiwyg = editor.$.frameContext.get('wysiwyg');
		const imageFiles = editor.$.plugins.image.fileManager;
		const info = imageFiles.infoList[0];
		editor.$.history.push(false);
		wysiwyg.querySelector('p').appendChild(document.createTextNode('y'));
		editor.$.history.push(false);
		editor.$.history.undo();

		const live = wysiwyg.querySelector('img');
		expect(info.element).toBe(live);
		const destroy = jest.spyOn(editor.$.plugins.image, 'componentDestroy');
		await info.delete();

		expect(destroy).toHaveBeenCalledWith(live);
		expect(wysiwyg.querySelector('img')).toBeNull();
		expect(imageFiles.infoList).toHaveLength(0);
	});
});
