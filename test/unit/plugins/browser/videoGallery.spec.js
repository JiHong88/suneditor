/**
 * @fileoverview Unit tests for plugins/browser/videoGallery.js
 */

import VideoGallery from '../../../../src/plugins/browser/videoGallery.js';
import { createMockEditor } from '../../../../test/__mocks__/editorMock.js';

// Mock Browser module
const mockBrowser = {
    open: jest.fn(),
    close: jest.fn()
};

jest.mock('../../../../src/modules/contract', () => ({
    Browser: jest.fn().mockImplementation(() => mockBrowser)
}));

describe('Plugins - Browser - VideoGallery', () => {
    let kernel;
    let videoGallery;

    beforeEach(() => {
        jest.clearAllMocks();

        kernel = createMockEditor();

        const pluginOptions = {
            data: [
                { url: '/video1.mp4', name: 'video1.mp4' },
                { url: '/video2.mp4', name: 'video2.mp4' }
            ],
            url: '/api/videos',
            headers: { 'Authorization': 'Bearer token' },
            thumbnail: '/default-thumbnail.jpg'
        };

        videoGallery = new VideoGallery(kernel, pluginOptions);
    });

    describe('Constructor', () => {
        it('should create VideoGallery instance with required properties', () => {
            expect(videoGallery).toBeInstanceOf(VideoGallery);
            expect(videoGallery.title).toBe('Video Gallery');
            expect(videoGallery.icon).toBe('video_gallery');
            expect(videoGallery.browser).toBeDefined();
        });

        it('should initialize with plugin options', () => {
            const pluginOptions = {
                data: [{ url: '/test.mp4', name: 'test.mp4' }],
                url: '/custom/api',
                headers: { 'Custom-Header': 'value' }
            };

            const gallery = new VideoGallery(kernel, pluginOptions);
            expect(gallery).toBeInstanceOf(VideoGallery);
        });

        it('should not resolve insertion size itself (owned by video.insertFromBrowser)', () => {
            delete kernel.$.plugins.video;

            const gallery = new VideoGallery(kernel, {});
            expect(gallery).not.toHaveProperty('width');
            expect(gallery).not.toHaveProperty('height');
        });

        it('should handle string thumbnail', () => {
            const pluginOptions = {
                thumbnail: '/custom-thumbnail.jpg'
            };

            new VideoGallery(kernel, pluginOptions);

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

            new VideoGallery(kernel, pluginOptions);

            const { Browser } = require('../../../../src/modules/contract');
            const browserOptions = Browser.mock.calls[Browser.mock.calls.length - 1][2];

            expect(browserOptions.thumbnail).toBe(thumbnailFn);
        });

        it('should use default icon thumbnail when no thumbnail provided', () => {
            new VideoGallery(kernel, {});

            const { Browser } = require('../../../../src/modules/contract');
            const browserOptions = Browser.mock.calls[Browser.mock.calls.length - 1][2];

            expect(browserOptions.thumbnail()).toBe('🎥');
        });
    });

    describe('Public methods', () => {
        describe('open', () => {
            it('should open browser without onSelectfunction', () => {
                videoGallery.open();

                expect(mockBrowser.open).toHaveBeenCalledWith({ onSelectfunction: undefined });
            });

            it('should open browser with custom onSelectfunction', () => {
                const customHandler = jest.fn();
                videoGallery.open(customHandler);

                expect(mockBrowser.open).toHaveBeenCalledWith({ onSelectfunction: customHandler });
            });
        });

        describe('close', () => {
            it('should delegate closing to Browser', () => {
                videoGallery.close();
                expect(mockBrowser.close).toHaveBeenCalledTimes(1);
            });
        });
    });

    describe('Item selection handling', () => {
        let insertFromBrowser;
        const getSelectorHandler = () => require('../../../../src/modules/contract').Browser.mock.calls[0][2].selectorHandler;

        beforeEach(() => {
            insertFromBrowser = kernel.$.plugins.video.insertFromBrowser = jest.fn();
        });

        describe('with custom onSelectfunction', () => {
            it('should hand the callback to Browser; selectorHandler only inserts', () => {
                const customHandler = jest.fn();
                const mockTarget = { getAttribute: jest.fn(), alt: 'Test video' };

                videoGallery.open(customHandler);
                expect(mockBrowser.open).toHaveBeenCalledWith({ onSelectfunction: customHandler });

                // Browser calls the callback instead of selectorHandler; selectorHandler itself is the default insertion
                getSelectorHandler()(mockTarget);

                expect(customHandler).not.toHaveBeenCalled();
                expect(insertFromBrowser).toHaveBeenCalledWith(mockTarget);
            });
        });

        describe('without custom onSelectfunction', () => {
            it.each(['video', 'iframe'])('should delegate a data-frame="%s" item to video.insertFromBrowser', (frame) => {
                const mockTarget = {
                    getAttribute: jest.fn((attr) => {
                        if (attr === 'data-name') return 'test-video.mp4';
                        if (attr === 'data-command') return '/path/to/video.mp4';
                        if (attr === 'data-frame') return frame;
                        if (attr === 'data-thumbnail') return '/thumb.jpg';
                        return '';
                    })
                };

                videoGallery.open();
                getSelectorHandler()(mockTarget);

                expect(insertFromBrowser).toHaveBeenCalledTimes(1);
                expect(insertFromBrowser).toHaveBeenCalledWith(mockTarget);
                // URL processing, tag building and insertion are no longer done by the gallery
                const video = kernel.$.plugins.video;
                expect(video.findProcessUrl).not.toHaveBeenCalled();
                expect(video.createVideoTag).not.toHaveBeenCalled();
                expect(video.createIframeTag).not.toHaveBeenCalled();
                expect(video.modalInit).not.toHaveBeenCalled();
                expect(video.create).not.toHaveBeenCalled();
            });
        });
    });

    describe('Browser integration', () => {
        it('should create Browser with correct options', () => {
            const { Browser } = require('../../../../src/modules/contract');
            const constructorCall = Browser.mock.calls[0];

            expect(constructorCall[0]).toBe(videoGallery); // instance
            expect(constructorCall[2]).toMatchObject({
                title: 'Video Gallery',
                columnSize: 4,
                className: 'se-video-gallery',
                props: ['frame']
            });
            expect(constructorCall[2].selectorHandler).toBeInstanceOf(Function);
            expect(constructorCall[2].thumbnail).toBeInstanceOf(Function);
        });

        it('should pass plugin options to Browser', () => {
            const pluginOptions = {
                data: [{ url: '/test.mp4' }],
                url: '/api/test',
                headers: { 'Test-Header': 'test' }
            };

            new VideoGallery(kernel, pluginOptions);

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
                new VideoGallery(kernel, {});
            }).not.toThrow();
        });

        it('should pass an item with missing data attributes through unchanged', () => {
            const insertFromBrowser = (kernel.$.plugins.video.insertFromBrowser = jest.fn());
            const mockTarget = {
                getAttribute: jest.fn().mockReturnValue(null)
            };

            videoGallery.open();

            const { Browser } = require('../../../../src/modules/contract');
            const selectorHandler = Browser.mock.calls[0][2].selectorHandler;

            expect(() => {
                selectorHandler(mockTarget);
            }).not.toThrow();
            expect(insertFromBrowser).toHaveBeenCalledWith(mockTarget);
        });
    });
});
