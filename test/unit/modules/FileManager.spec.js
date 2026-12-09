/**
 * @fileoverview Unit tests for modules/manager/FileManager.js
 */

import FileManager from '../../../src/modules/manager/FileManager';
import { env } from '../../../src/helper';

const { NO_EVENT } = env;

// Mock ApiManager
jest.mock('../../../src/modules/manager/ApiManager', () => {
	return jest.fn().mockImplementation(() => ({
		call: jest.fn(),
		asyncCall: jest.fn().mockResolvedValue({}),
		cancel: jest.fn(),
	}));
});

describe('FileManager', () => {
	let fileManager;
	let mockInst;
	let mock$;

	beforeEach(() => {
		jest.clearAllMocks();

		const mockWysiwyg = document.createElement('div');

		mock$ = {
			ui: {
				showLoading: jest.fn(),
				hideLoading: jest.fn(),
			},
			frameContext: new Map([['wysiwyg', mockWysiwyg]]),
			eventManager: {
				triggerEvent: jest.fn(),
				addEvent: jest.fn(),
			},
			component: {
				get: jest.fn(),
				select: jest.fn(),
			},
			store: {
				_editorInitFinished: true,
			},
		};

		mockInst = {
			constructor: { key: 'image', name: 'Image' },
			componentDestroy: jest.fn(),
			componentSelect: jest.fn(),
		};

		fileManager = new FileManager(mockInst, mock$, {
			query: 'img',
			loadEventName: 'onImageLoad',
			actionEventName: 'onImageAction',
		});
	});

	describe('constructor', () => {
		it('should set kind from constructor.key', () => {
			expect(fileManager.kind).toBe('image');
		});

		it('should use constructor.name as fallback when key is missing', () => {
			const instNoKey = {
				constructor: { name: 'Video' },
			};
			const fm = new FileManager(instNoKey, mock$, {
				query: 'video',
				loadEventName: 'onVideoLoad',
				actionEventName: 'onVideoAction',
			});
			expect(fm.kind).toBe('Video');
		});

		it('should initialize empty infoList', () => {
			expect(fileManager.infoList).toEqual([]);
		});

		it('should initialize infoIndex to 0', () => {
			expect(fileManager.infoIndex).toBe(0);
		});

		it('should initialize uploadFileLength to 0', () => {
			expect(fileManager.uploadFileLength).toBe(0);
		});

		it('should store inst reference', () => {
			expect(fileManager.inst).toBe(mockInst);
		});

		it('should store query', () => {
			expect(fileManager.query).toBe('img');
		});

		it('should store event names', () => {
			expect(fileManager.loadEventName).toBe('onImageLoad');
			expect(fileManager.actionEventName).toBe('onImageAction');
		});

		it('should attach __fileManagement to inst', () => {
			expect(mockInst.__fileManagement).toBe(fileManager);
		});
	});

	describe('upload', () => {
		it('should show loading when uploading', () => {
			const files = [new File(['test'], 'test.jpg', { type: 'image/jpeg' })];
			fileManager.upload('/upload', null, files, jest.fn(), jest.fn());
			expect(mock$.ui.showLoading).toHaveBeenCalled();
		});

		it('should create FormData from FileList-like array', () => {
			const files = [
				new File(['test1'], 'test1.jpg', { type: 'image/jpeg' }),
				new File(['test2'], 'test2.jpg', { type: 'image/jpeg' }),
			];
			fileManager.upload('/upload', null, files, jest.fn(), jest.fn());
			expect(fileManager.uploadFileLength).toBe(2);
		});

		it('should use provided FormData when data has formData property', () => {
			const formData = new FormData();
			formData.append('file-0', new File(['test'], 'test.jpg'));
			const data = { formData, size: 3 };
			fileManager.upload('/upload', null, data, jest.fn(), jest.fn());
			expect(fileManager.uploadFileLength).toBe(3);
		});

		it('should call apiManager.call with correct params', () => {
			const files = [new File(['test'], 'test.jpg')];
			const cb = jest.fn();
			const errCb = jest.fn();
			fileManager.upload('/upload', { 'X-Token': 'abc' }, files, cb, errCb);
			expect(fileManager.apiManager.call).toHaveBeenCalledWith(
				expect.objectContaining({
					method: 'POST',
					url: '/upload',
					headers: { 'X-Token': 'abc' },
				})
			);
		});
	});

	describe('asyncUpload', () => {
		it('should show loading when uploading', async () => {
			const files = [new File(['test'], 'test.jpg')];
			await fileManager.asyncUpload('/upload', null, files);
			expect(mock$.ui.showLoading).toHaveBeenCalled();
		});

		it('should set uploadFileLength from files', async () => {
			const files = [new File(['a'], 'a.jpg'), new File(['b'], 'b.jpg')];
			await fileManager.asyncUpload('/upload', null, files);
			expect(fileManager.uploadFileLength).toBe(2);
		});

		it('should use FormData from data object', async () => {
			const formData = new FormData();
			const data = { formData, size: 5 };
			await fileManager.asyncUpload('/upload', null, data);
			expect(fileManager.uploadFileLength).toBe(5);
		});
	});

	describe('setFileData', () => {
		it('should set data-se-file-name attribute', () => {
			const img = document.createElement('img');
			fileManager.setFileData(img, { name: 'test.jpg', size: 1024 });
			expect(img.getAttribute('data-se-file-name')).toBe('test.jpg');
		});

		it('should set data-se-file-size attribute', () => {
			const img = document.createElement('img');
			fileManager.setFileData(img, { name: 'test.jpg', size: 1024 });
			expect(img.getAttribute('data-se-file-size')).toBe('1024');
		});

		it('should handle null element gracefully', () => {
			expect(() => {
				fileManager.setFileData(null, { name: 'test.jpg', size: 100 });
			}).not.toThrow();
		});
	});

	describe('getSize', () => {
		it('should return 0 when infoList is empty', () => {
			expect(fileManager.getSize()).toBe(0);
		});

		it('should return sum of all file sizes', () => {
			fileManager.infoList = [
				{ size: 1000, index: 0 },
				{ size: 2000, index: 1 },
				{ size: 500, index: 2 },
			];
			expect(fileManager.getSize()).toBe(3500);
		});

		it('should handle string sizes by coercion', () => {
			fileManager.infoList = [{ size: '100', index: 0 }, { size: '200', index: 1 }];
			expect(fileManager.getSize()).toBe(300);
		});
	});

	describe('checkUploadSize', () => {
		const files = [
			{ name: 'a.pdf', size: 40 },
			{ name: 'b.pdf', size: 60 },
		];

		beforeEach(() => {
			mock$.ui.alertOpen = jest.fn();
			mock$.eventManager.triggerEvent.mockResolvedValue(NO_EVENT);
		});

		it('passes files within the limits without an error', async () => {
			fileManager.infoList = [{ size: 100 }];
			await expect(fileManager.checkUploadSize(files, { singleSizeLimit: 60, sizeLimit: 200 })).resolves.toBe(true);
			expect(mock$.eventManager.triggerEvent).not.toHaveBeenCalled();
			expect(mock$.ui.alertOpen).not.toHaveBeenCalled();
		});

		it('passes any size when no limit is set', async () => {
			fileManager.infoList = [{ size: 1000 }];
			await expect(fileManager.checkUploadSize(files, { singleSizeLimit: 0, sizeLimit: null })).resolves.toBe(true);
		});

		it('rejects a file over the single limit', async () => {
			await expect(fileManager.checkUploadSize(files, { singleSizeLimit: 50 })).resolves.toBe(false);
			expect(mock$.eventManager.triggerEvent).toHaveBeenCalledWith('onFileUploadError', {
				error: '[SUNEDITOR.fileUpload.fail] Size of uploadable single file: 0.05KB',
				limitSize: 50,
				uploadSize: 60,
				file: files[1],
			});
			expect(mock$.ui.alertOpen).toHaveBeenCalledWith(
				'[SUNEDITOR.fileUpload.fail] Size of uploadable single file: 0.05KB',
				'error',
			);
		});

		it('rejects files over the total limit, counting the saved files', async () => {
			fileManager.infoList = [{ size: 30 }];
			await expect(fileManager.checkUploadSize(files, { sizeLimit: 120 })).resolves.toBe(false);
			expect(mock$.eventManager.triggerEvent).toHaveBeenCalledWith('onFileUploadError', {
				error: '[SUNEDITOR.fileUpload.fail] Size of uploadable total files: 0.12KB',
				limitSize: 120,
				currentSize: 30,
				uploadSize: 100,
			});
			expect(mock$.ui.alertOpen).toHaveBeenCalledWith(expect.stringContaining('total files'), 'error');
		});

		it('uses the given current size instead of its own files', async () => {
			fileManager.infoList = [{ size: 1000 }];
			await expect(fileManager.checkUploadSize(files, { sizeLimit: 120, currentSize: 10 })).resolves.toBe(true);
			await expect(fileManager.checkUploadSize(files, { sizeLimit: 120, currentSize: 30 })).resolves.toBe(false);
			expect(mock$.eventManager.triggerEvent).toHaveBeenCalledWith(
				'onFileUploadError',
				expect.objectContaining({ currentSize: 30 }),
			);
		});

		it.each([
			['the onFileUploadError message', 'too big', 'too big'],
			['the default message for an empty result', '', '[SUNEDITOR.fileUpload.fail] Size of uploadable single file: 0.05KB'],
		])('alerts %s', async (_, result, alert) => {
			mock$.eventManager.triggerEvent.mockResolvedValue(result);
			await fileManager.checkUploadSize(files, { singleSizeLimit: 50 });
			expect(mock$.ui.alertOpen).toHaveBeenCalledWith(alert, 'error');
		});
	});

	describe('_resetInfo', () => {
		it('should clear infoList', () => {
			fileManager.infoList = [{ index: 0, size: 100 }, { index: 1, size: 200 }];
			fileManager._resetInfo();
			expect(fileManager.infoList).toEqual([]);
		});

		it('should reset infoIndex to 0', () => {
			fileManager.infoIndex = 5;
			fileManager.infoList = [{ index: 4, size: 100 }];
			fileManager._resetInfo();
			expect(fileManager.infoIndex).toBe(0);
		});

		it('should trigger action events for each file being deleted', () => {
			fileManager.infoList = [{ index: 0, size: 100 }, { index: 1, size: 200 }];
			fileManager._resetInfo();
			// Should fire actionEvent for each item + onFileManagerAction for each
			expect(mock$.eventManager.triggerEvent).toHaveBeenCalledWith(
				'onImageAction',
				expect.objectContaining({ state: 'delete' })
			);
			expect(mock$.eventManager.triggerEvent).toHaveBeenCalledWith(
				'onFileManagerAction',
				expect.objectContaining({ state: 'delete', pluginName: 'image' })
			);
		});

		it('should trigger events for all items', () => {
			fileManager.infoList = [
				{ index: 0, size: 100 },
				{ index: 1, size: 200 },
				{ index: 2, size: 300 },
			];
			fileManager._resetInfo();
			// 3 items * 2 events each = 6 calls
			expect(mock$.eventManager.triggerEvent).toHaveBeenCalledTimes(6);
		});
	});

	describe('_checkInfo', () => {
		it('moves the info of a re-rendered file to its new node without events', () => {
			const wysiwyg = mock$.frameContext.get('wysiwyg');
			wysiwyg.innerHTML = '<img src="https://files.example/a.png" data-se-file-name="a.png">';
			fileManager._checkInfo(false);
			const info = fileManager.infoList[0];
			const before = info.element;

			// undo/redo and setContents rebuild the nodes with the same data-se-index
			wysiwyg.innerHTML = wysiwyg.innerHTML;
			const after = wysiwyg.querySelector('img');
			mock$.eventManager.triggerEvent.mockClear();
			fileManager._checkInfo(false);

			expect(after).not.toBe(before);
			expect(info.element).toBe(after);
			expect(fileManager.infoList).toEqual([info]);
			expect(mock$.eventManager.triggerEvent).not.toHaveBeenCalled();
		});

		it('keeps the info on its node while a copy with the same index is in the content', () => {
			const wysiwyg = mock$.frameContext.get('wysiwyg');
			wysiwyg.innerHTML = '<img src="https://files.example/b.png">';
			fileManager._checkInfo(false);
			const info = fileManager.infoList[0];
			const original = info.element;

			// pasted from another editor: another file with the same data-se-index
			const copy = document.createElement('img');
			copy.src = 'https://files.example/a.png';
			copy.setAttribute('data-se-index', original.getAttribute('data-se-index'));
			wysiwyg.appendChild(copy);
			fileManager._checkInfo(false);

			expect(info.element).toBe(original);
		});

		it('does not move the info to another file that reuses its index after a re-render', () => {
			const wysiwyg = mock$.frameContext.get('wysiwyg');
			wysiwyg.innerHTML = '<img src="https://files.example/y.png">';
			fileManager._checkInfo(false);
			const info = fileManager.infoList[0];
			const index = info.element.getAttribute('data-se-index');

			// undo to a snapshot taken before setContents reset the indexes
			wysiwyg.innerHTML = `<img src="https://files.example/x.png" data-se-index="${index}">`;
			fileManager._checkInfo(false);

			expect(wysiwyg.contains(info.element)).toBe(false);
			expect(info.element.getAttribute('src')).toBe('https://files.example/y.png');
		});

		it('names a download link without a file name after its URL', () => {
			fileManager.query = 'a';
			const anchor = document.createElement('a');
			anchor.href = 'https://files.example/docs/report.pdf';
			anchor.setAttribute('download', '');
			mock$.frameContext.get('wysiwyg').appendChild(anchor);

			fileManager._checkInfo(true);

			expect(fileManager.infoList[0].name).toBe('report.pdf');
			expect(anchor.getAttribute('data-se-file-name')).toBe('report.pdf');
		});

		it.each([
			['a', 'href'],
			['img', 'src'],
			['video', 'src'],
			['audio', 'src'],
			['iframe', 'src'],
		])('keeps the URL of %s files and skips unchanged load checks', (tagName, attribute) => {
			fileManager.query = tagName;
			const element = document.createElement(tagName);
			element.setAttribute(attribute, 'https://files.example/file.dat');
			element.setAttribute('data-se-file-name', 'file.dat');
			mock$.frameContext.get('wysiwyg').appendChild(element);

			fileManager._checkInfo(true);

			expect(fileManager.infoList[0].src).toBe('https://files.example/file.dat');
			const info = fileManager.infoList[0];
			mock$.eventManager.triggerEvent.mockClear();
			fileManager._checkInfo(true);
			expect(fileManager.infoList).toEqual([info]);
			expect(mock$.eventManager.triggerEvent).not.toHaveBeenCalled();
		});

		it('should handle empty wysiwyg (no matching tags)', () => {
			const wysiwyg = mock$.frameContext.get('wysiwyg');
			wysiwyg.innerHTML = '';
			fileManager.infoList = [];
			expect(() => fileManager._checkInfo(false)).not.toThrow();
		});

		it('should fire load event when loaded is true', () => {
			const wysiwyg = mock$.frameContext.get('wysiwyg');
			const img = document.createElement('img');
			img.src = 'test.jpg';
			wysiwyg.appendChild(img);
			fileManager.infoList = [];
			fileManager._checkInfo(true);
			expect(mock$.eventManager.triggerEvent).toHaveBeenCalledWith(
				'onImageLoad',
				expect.objectContaining({ infoList: expect.any(Array) })
			);
		});

		it('should detect removed files and trigger delete event', () => {
			const wysiwyg = mock$.frameContext.get('wysiwyg');
			wysiwyg.innerHTML = '';
			fileManager.infoList = [{ index: 0, size: 100, src: 'test.jpg' }];
			fileManager._checkInfo(false);
			expect(mock$.eventManager.triggerEvent).toHaveBeenCalledWith(
				'onImageAction',
				expect.objectContaining({ state: 'delete', index: 0 })
			);
		});

		it('should pass when tag count matches infoList and all src match', () => {
			const wysiwyg = mock$.frameContext.get('wysiwyg');
			const img = document.createElement('img');
			img.src = 'test.jpg';
			img.setAttribute('data-se-index', '0');
			wysiwyg.appendChild(img);
			fileManager.infoList = [{ index: 0, size: 100, src: 'test.jpg' }];
			fileManager._checkInfo(false);
			// Should not trigger any delete events since match
			const deleteCalls = mock$.eventManager.triggerEvent.mock.calls.filter(
				(call) => call[1]?.state === 'delete'
			);
			expect(deleteCalls.length).toBe(0);
		});
	});

	describe('__updateTags', () => {
		it('should initialize as empty array', () => {
			expect(fileManager.__updateTags).toEqual([]);
		});
	});
});
