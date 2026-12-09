/**
 * @fileoverview Unit tests for plugins/browser/audioGallery.js
 */

import AudioGallery from '../../../../src/plugins/browser/audioGallery.js';
import { createMockEditor } from '../../../../test/__mocks__/editorMock.js';

// Mock Browser module
const mockBrowser = {
    open: jest.fn(),
    close: jest.fn()
};

jest.mock('../../../../src/modules/contract', () => ({
    Browser: jest.fn().mockImplementation(() => mockBrowser)
}));

describe('Plugins - Browser - AudioGallery', () => {
    let kernel;
    let audioGallery;

    beforeEach(() => {
        jest.clearAllMocks();

        kernel = createMockEditor();

        const pluginOptions = {
            data: [
                { url: '/audio1.mp3', name: 'audio1.mp3' },
                { url: '/audio2.mp3', name: 'audio2.mp3' }
            ],
            url: '/api/audios',
            headers: { 'Authorization': 'Bearer token' },
            thumbnail: '/default-audio-thumbnail.jpg'
        };

        audioGallery = new AudioGallery(kernel, pluginOptions);
    });

    describe('Constructor', () => {
        it('should create AudioGallery instance with required properties', () => {
            expect(audioGallery).toBeInstanceOf(AudioGallery);
            expect(audioGallery.title).toBe('Audio Gallery');
            expect(audioGallery.icon).toBe('audio_gallery');
            expect(audioGallery.browser).toBeDefined();
        });

        it('should initialize with plugin options', () => {
            const pluginOptions = {
                data: [{ url: '/test.mp3', name: 'test.mp3' }],
                url: '/custom/api',
                headers: { 'Custom-Header': 'value' }
            };

            const gallery = new AudioGallery(kernel, pluginOptions);
            expect(gallery).toBeInstanceOf(AudioGallery);
        });

        it('should handle string thumbnail', () => {
            const pluginOptions = {
                thumbnail: '/custom-thumbnail.jpg'
            };

            new AudioGallery(kernel, pluginOptions);

            const { Browser } = require('../../../../src/modules/contract');
            const browserOptions = Browser.mock.calls[Browser.mock.calls.length - 1][2];

            expect(browserOptions.thumbnail).toBeInstanceOf(Function);
            expect(browserOptions.thumbnail()).toBe('/custom-thumbnail.jpg');
        });

        it('should handle function thumbnail', () => {
            const thumbnailFn = jest.fn().mockReturnValue('/dynamic-thumbnail.jpg');
            const pluginOptions = {
                thumbnail: thumbnailFn
            };

            new AudioGallery(kernel, pluginOptions);

            const { Browser } = require('../../../../src/modules/contract');
            const browserOptions = Browser.mock.calls[Browser.mock.calls.length - 1][2];

            expect(browserOptions.thumbnail).toBe(thumbnailFn);
        });

        it('should use default icon thumbnail when no thumbnail provided', () => {
            new AudioGallery(kernel, {});

            const { Browser } = require('../../../../src/modules/contract');
            const browserOptions = Browser.mock.calls[Browser.mock.calls.length - 1][2];

            expect(browserOptions.thumbnail()).toBe('🎵');
        });
    });

    describe('Public methods', () => {
        describe('open', () => {
            it('should open browser without onSelectfunction', () => {
                audioGallery.open();

                expect(mockBrowser.open).toHaveBeenCalledWith({ onSelectfunction: undefined });
            });

            it('should open browser with custom onSelectfunction', () => {
                const customHandler = jest.fn();
                audioGallery.open(customHandler);

                expect(mockBrowser.open).toHaveBeenCalledWith({ onSelectfunction: customHandler });
            });
        });

        describe('close', () => {
            it('should delegate closing to Browser', () => {
                audioGallery.close();
                expect(mockBrowser.close).toHaveBeenCalledTimes(1);
            });
        });
    });

    describe('Item selection handling', () => {
        let insertFromBrowser;
        const getSelectorHandler = () => require('../../../../src/modules/contract').Browser.mock.calls[0][2].selectorHandler;

        beforeEach(() => {
            insertFromBrowser = kernel.$.plugins.audio.insertFromBrowser = jest.fn();
        });

        describe('with custom onSelectfunction', () => {
            it('should hand the callback to Browser; selectorHandler only inserts', () => {
                const customHandler = jest.fn();
                const mockTarget = { getAttribute: jest.fn(), alt: 'Test audio' };

                audioGallery.open(customHandler);
                expect(mockBrowser.open).toHaveBeenCalledWith({ onSelectfunction: customHandler });

                // Browser calls the callback instead of selectorHandler; selectorHandler itself is the default insertion
                getSelectorHandler()(mockTarget);

                expect(customHandler).not.toHaveBeenCalled();
                expect(insertFromBrowser).toHaveBeenCalledWith(mockTarget);
            });
        });

        describe('without custom onSelectfunction', () => {
            it('should delegate insertion of the clicked item to audio.insertFromBrowser', () => {
                const mockTarget = {
                    getAttribute: jest.fn((attr) => {
                        if (attr === 'data-command') return '/path/to/audio.mp3';
                        return '';
                    })
                };

                audioGallery.open();
                getSelectorHandler()(mockTarget);

                expect(insertFromBrowser).toHaveBeenCalledTimes(1);
                expect(insertFromBrowser).toHaveBeenCalledWith(mockTarget);
                // The gallery no longer submits the URL itself
                expect(kernel.$.plugins.audio.modalInit).not.toHaveBeenCalled();
                expect(kernel.$.plugins.audio.submitURL).not.toHaveBeenCalled();
            });

            it('should pass an item with a null data-command through unchanged', () => {
                const mockTarget = {
                    getAttribute: jest.fn().mockReturnValue(null)
                };

                audioGallery.open();

                expect(() => {
                    getSelectorHandler()(mockTarget);
                }).not.toThrow();
                expect(insertFromBrowser).toHaveBeenCalledWith(mockTarget);
            });
        });
    });

    describe('Browser integration', () => {
        it('should create Browser with correct options', () => {
            const { Browser } = require('../../../../src/modules/contract');
            const constructorCall = Browser.mock.calls[0];

            expect(constructorCall[0]).toBe(audioGallery); // instance
            expect(constructorCall[2]).toMatchObject({
                title: 'Audio Gallery',
                columnSize: 4,
                className: 'se-audio-gallery'
            });
            expect(constructorCall[2].selectorHandler).toBeInstanceOf(Function);
            expect(constructorCall[2].thumbnail).toBeInstanceOf(Function);
        });

        it('should pass plugin options to Browser', () => {
            const pluginOptions = {
                data: [{ url: '/test.mp3' }],
                url: '/api/test',
                headers: { 'Test-Header': 'test' }
            };

            new AudioGallery(kernel, pluginOptions);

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
                new AudioGallery(kernel, {});
            }).not.toThrow();
        });

        it('should handle missing audio plugin gracefully', () => {
            kernel.plugins.audio = undefined;

            expect(() => {
                new AudioGallery(kernel, {});
            }).not.toThrow();
        });

        it('should handle item selection with missing audio plugin', () => {
            kernel.plugins.audio = undefined;
            const mockTarget = {
                getAttribute: jest.fn().mockReturnValue('/test.mp3')
            };

            audioGallery.open();

            const { Browser } = require('../../../../src/modules/contract');
            const browserOptions = Browser.mock.calls[0][2];
            const selectorHandler = browserOptions.selectorHandler;

            expect(() => {
                selectorHandler(mockTarget);
            }).toThrow();
        });
    });
});
