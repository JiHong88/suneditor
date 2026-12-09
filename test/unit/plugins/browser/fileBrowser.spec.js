/**
 * @fileoverview Unit tests for plugins/browser/fileBrowser.js
 */

import FileBrowser from '../../../../src/plugins/browser/fileBrowser.js';
import { createMockEditor } from '../../../../test/__mocks__/editorMock.js';

// Mock Browser module
const mockBrowser = {
    open: jest.fn(),
    close: jest.fn()
};

jest.mock('../../../../src/modules/contract', () => ({
    Browser: jest.fn().mockImplementation(() => mockBrowser)
}));

describe('Plugins - Browser - FileBrowser', () => {
    let kernel;
    let fileBrowser;

    beforeEach(() => {
        jest.clearAllMocks();

        kernel = createMockEditor();

        const pluginOptions = {
            data: [
                { url: '/file1.pdf', name: 'file1.pdf', type: 'file' },
                { url: '/image1.jpg', name: 'image1.jpg', type: 'image' }
            ],
            url: '/api/files',
            headers: { 'Authorization': 'Bearer token' },
            props: ['custom-prop']
        };

        fileBrowser = new FileBrowser(kernel, pluginOptions);
    });

    describe('Constructor', () => {
        it('should create FileBrowser instance with required properties', () => {
            expect(fileBrowser).toBeInstanceOf(FileBrowser);
            expect(fileBrowser.title).toBe('File Browser');
            expect(fileBrowser.icon).toBe('file_browser');
            expect(fileBrowser.browser).toBeDefined();
        });

        it('should initialize with plugin options', () => {
            const pluginOptions = {
                data: [{ url: '/test.pdf', name: 'test.pdf', type: 'file' }],
                url: '/custom/api',
                headers: { 'Custom-Header': 'value' }
            };

            const browser = new FileBrowser(kernel, pluginOptions);
            expect(browser).toBeInstanceOf(FileBrowser);
        });

        it('should handle thumbnail function', () => {
            const thumbnailFn = jest.fn();
            const pluginOptions = {
                thumbnail: thumbnailFn
            };

            new FileBrowser(kernel, pluginOptions);

            const { Browser } = require('../../../../src/modules/contract');
            const browserOptions = Browser.mock.calls[Browser.mock.calls.length - 1][2];

            expect(browserOptions.thumbnail).toBe(thumbnailFn);
        });

        it('should use default thumbnail mapping when no thumbnail function provided', () => {
            new FileBrowser(kernel, {});

            const { Browser } = require('../../../../src/modules/contract');
            const browserOptions = Browser.mock.calls[Browser.mock.calls.length - 1][2];

            // Test thumbnail mapping
            expect(browserOptions.thumbnail({ type: 'video' })).toBe('🎥');
            expect(browserOptions.thumbnail({ type: 'audio' })).toBe('🎵');
            expect(browserOptions.thumbnail({ type: 'file' })).toBe('📁');
            expect(browserOptions.thumbnail({ type: 'unknown' })).toBe('📁');
        });

        it('should use a string thumbnail for every item (like the sibling galleries)', () => {
            new FileBrowser(kernel, { thumbnail: '<img src="/thumb.png">' });

            const { Browser } = require('../../../../src/modules/contract');
            const browserOptions = Browser.mock.calls[Browser.mock.calls.length - 1][2];

            expect(browserOptions.thumbnail({ type: 'video' })).toBe('<img src="/thumb.png">');
            expect(browserOptions.thumbnail({ type: 'file' })).toBe('<img src="/thumb.png">');
        });

        it('should merge props with frame prop', () => {
            const pluginOptions = {
                props: ['custom1', 'custom2']
            };

            new FileBrowser(kernel, pluginOptions);

            const { Browser } = require('../../../../src/modules/contract');
            const browserOptions = Browser.mock.calls[Browser.mock.calls.length - 1][2];

            expect(browserOptions.props).toEqual(expect.arrayContaining(['custom1', 'custom2', 'frame']));
        });

        it('should handle empty props', () => {
            new FileBrowser(kernel, {});

            const { Browser } = require('../../../../src/modules/contract');
            const browserOptions = Browser.mock.calls[Browser.mock.calls.length - 1][2];

            expect(browserOptions.props).toEqual(['frame']);
        });
    });

    describe('Public methods', () => {
        describe('open', () => {
            it('should open browser without onSelectfunction', () => {
                fileBrowser.open();

                expect(mockBrowser.open).toHaveBeenCalledWith({ onSelectfunction: undefined });
            });

            it('should open browser with custom onSelectfunction', () => {
                const customHandler = jest.fn();
                fileBrowser.open(customHandler);

                expect(mockBrowser.open).toHaveBeenCalledWith({ onSelectfunction: customHandler });
            });
        });

        describe('close', () => {
            it('should delegate closing to Browser', () => {
                fileBrowser.close();
                expect(mockBrowser.close).toHaveBeenCalledTimes(1);
            });
        });
    });

    describe('Item selection handling', () => {
        const INSERT_PLUGINS = { image: 'image', video: 'video', audio: 'audio', file: 'fileUpload' };
        const GALLERIES = ['imageGallery', 'videoGallery', 'audioGallery', 'fileGallery'];
        const getSelectorHandler = () => require('../../../../src/modules/contract').Browser.mock.calls[0][2].selectorHandler;
        const createTarget = (type, src = '/path/to/item') => ({
            getAttribute: jest.fn((attr) => {
                if (attr === 'data-type') return type;
                if (attr === 'data-command') return src;
                return null;
            })
        });

        beforeEach(() => {
            for (const key of Object.values(INSERT_PLUGINS)) {
                kernel.$.plugins[key].insertFromBrowser = jest.fn();
            }
        });

        const expectNothingInserted = () => {
            for (const key of Object.values(INSERT_PLUGINS)) {
                expect(kernel.$.plugins[key].insertFromBrowser).not.toHaveBeenCalled();
            }
            for (const key of GALLERIES) {
                expect(kernel.$.plugins[key].browser.selectorHandler).not.toHaveBeenCalled();
            }
        };

        describe('with custom onSelectfunction', () => {
            it('should hand the callback to Browser; selectorHandler only inserts', () => {
                const customHandler = jest.fn();
                const mockTarget = createTarget('image');

                fileBrowser.open(customHandler);
                expect(mockBrowser.open).toHaveBeenCalledWith({ onSelectfunction: customHandler });

                // Browser calls the callback instead of selectorHandler; selectorHandler itself is the default insertion
                getSelectorHandler()(mockTarget);

                expect(customHandler).not.toHaveBeenCalled();
                expect(kernel.$.plugins.image.insertFromBrowser).toHaveBeenCalledWith(mockTarget);
            });
        });

        describe('without custom onSelectfunction', () => {
            beforeEach(() => {
                fileBrowser.open();
            });

            it.each(Object.entries(INSERT_PLUGINS))('should route a "%s" item to %s.insertFromBrowser', (type, key) => {
                const mockTarget = createTarget(type);

                getSelectorHandler()(mockTarget);

                expect(kernel.$.plugins[key].insertFromBrowser).toHaveBeenCalledTimes(1);
                expect(kernel.$.plugins[key].insertFromBrowser).toHaveBeenCalledWith(mockTarget);
                for (const other of Object.values(INSERT_PLUGINS)) {
                    if (other !== key) expect(kernel.$.plugins[other].insertFromBrowser).not.toHaveBeenCalled();
                }
            });

            it.each(Object.entries(INSERT_PLUGINS))('should insert a "%s" item without any gallery plugin registered', (type, key) => {
                for (const gallery of GALLERIES) delete kernel.$.plugins[gallery];
                const mockTarget = createTarget(type);

                getSelectorHandler()(mockTarget);

                expect(kernel.$.plugins[key].insertFromBrowser).toHaveBeenCalledWith(mockTarget);
            });

            it('should not go through the gallery plugins', () => {
                getSelectorHandler()(createTarget('image'));

                for (const key of GALLERIES) {
                    expect(kernel.$.plugins[key].browser.selectorHandler).not.toHaveBeenCalled();
                }
            });

            it('should report an unknown type without inserting', () => {
                const error = jest.spyOn(console, 'error').mockImplementation(() => {});

                expect(() => {
                    getSelectorHandler()(createTarget('unknown', '/x.bin'));
                }).not.toThrow();

                expect(error).toHaveBeenCalledTimes(1);
                expect(error).toHaveBeenCalledWith(
                    expect.stringContaining('[SUNEDITOR.plugin.fileBrowser.error] Item "type" must be'),
                    { type: 'unknown', src: '/x.bin' }
                );
                error.mockRestore();

                expectNothingInserted();
            });

            it('should report a missing type without inserting', () => {
                const error = jest.spyOn(console, 'error').mockImplementation(() => {});

                expect(() => {
                    getSelectorHandler()(createTarget(null, '/x.bin'));
                }).not.toThrow();

                expect(error).toHaveBeenCalledTimes(1);
                expect(error).toHaveBeenCalledWith(
                    expect.stringContaining('[SUNEDITOR.plugin.fileBrowser.error] Item "type" must be'),
                    { type: null, src: '/x.bin' }
                );
                error.mockRestore();

                expectNothingInserted();
            });

            it.each(Object.entries(INSERT_PLUGINS))(
                'should report a missing insertion plugin for a "%s" item without throwing',
                (type, key) => {
                    const error = jest.spyOn(console, 'error').mockImplementation(() => {});
                    delete kernel.$.plugins[key];
                    const mockTarget = createTarget(type, '/path/to/item');

                    expect(() => {
                        getSelectorHandler()(mockTarget);
                    }).not.toThrow();

                    expect(error).toHaveBeenCalledTimes(1);
                    expect(error).toHaveBeenCalledWith(
                        `[SUNEDITOR.plugin.fileBrowser.error] The "${key}" plugin is required to insert "${type}" items.`,
                        { type, src: '/path/to/item' }
                    );
                    error.mockRestore();

                    for (const other of Object.values(INSERT_PLUGINS)) {
                        if (other !== key) expect(kernel.$.plugins[other].insertFromBrowser).not.toHaveBeenCalled();
                    }
                }
            );
        });
    });

    describe('Browser integration', () => {
        it('should create Browser with correct options', () => {
            const { Browser } = require('../../../../src/modules/contract');
            const constructorCall = Browser.mock.calls[0];

            expect(constructorCall[0]).toBe(fileBrowser); // instance
            expect(constructorCall[2]).toMatchObject({
                title: 'File Browser',
                columnSize: 4,
                className: 'se-file-browser'
            });
            expect(constructorCall[2].selectorHandler).toBeInstanceOf(Function);
            expect(constructorCall[2].thumbnail).toBeInstanceOf(Function);
            expect(constructorCall[2].props).toEqual(expect.arrayContaining(['frame']));
        });

        it('should pass plugin options to Browser', () => {
            const pluginOptions = {
                data: [{ url: '/test.pdf', type: 'file' }],
                url: '/api/test',
                headers: { 'Test-Header': 'test' }
            };

            new FileBrowser(kernel, pluginOptions);

            const { Browser } = require('../../../../src/modules/contract');
            const lastCall = Browser.mock.calls[Browser.mock.calls.length - 1];
            const browserOptions = lastCall[2];

            expect(browserOptions.data).toEqual(pluginOptions.data);
            expect(browserOptions.url).toBe(pluginOptions.url);
            expect(browserOptions.headers).toEqual(pluginOptions.headers);
        });
    });

    describe('Error handling', () => {
        it('should handle missing plugin options gracefully', () => {
            expect(() => {
                new FileBrowser(kernel, {});
            }).not.toThrow();
        });

        it('should construct without gallery or insertion plugins', () => {
            for (const key of ['image', 'video', 'audio', 'fileUpload', 'imageGallery', 'videoGallery', 'audioGallery', 'fileGallery']) {
                delete kernel.$.plugins[key];
            }

            expect(() => {
                new FileBrowser(kernel, {});
            }).not.toThrow();
        });
    });
});
