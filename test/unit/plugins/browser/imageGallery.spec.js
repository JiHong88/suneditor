/**
 * @fileoverview Unit tests for plugins/browser/imageGallery.js
 */

import ImageGallery from '../../../../src/plugins/browser/imageGallery.js';
import { createMockEditor } from '../../../../test/__mocks__/editorMock.js';

// Mock Browser module
const mockBrowser = {
    open: jest.fn(),
    close: jest.fn()
};

jest.mock('../../../../src/modules/contract', () => ({
    Browser: jest.fn().mockImplementation(() => mockBrowser)
}));

describe('Plugins - Browser - ImageGallery', () => {
    let kernel;
    let imageGallery;

    beforeEach(() => {
        jest.clearAllMocks();

        kernel = createMockEditor();

        const pluginOptions = {
            data: [
                { url: '/image1.jpg', name: 'image1.jpg' },
                { url: '/image2.jpg', name: 'image2.jpg' }
            ],
            url: '/api/images',
            headers: { 'Authorization': 'Bearer token' }
        };

        imageGallery = new ImageGallery(kernel, pluginOptions);
    });

    describe('Constructor', () => {
        it('should create ImageGallery instance with required properties', () => {
            expect(imageGallery).toBeInstanceOf(ImageGallery);
            expect(imageGallery.title).toBe('Image Gallery');
            expect(imageGallery.icon).toBe('image_gallery');
            expect(imageGallery.browser).toBeDefined();
        });

        it('should initialize with plugin options', () => {
            const pluginOptions = {
                data: [{ url: '/test.jpg', name: 'test.jpg' }],
                url: '/custom/api',
                headers: { 'Custom-Header': 'value' }
            };

            const gallery = new ImageGallery(kernel, pluginOptions);
            expect(gallery).toBeInstanceOf(ImageGallery);
        });

        it('should not resolve insertion size itself (owned by image.insertFromBrowser)', () => {
            delete kernel.$.plugins.image;

            const gallery = new ImageGallery(kernel, {});
            expect(gallery).not.toHaveProperty('width');
            expect(gallery).not.toHaveProperty('height');
        });
    });

    describe('Public methods', () => {
        describe('open', () => {
            it('should open browser without onSelectfunction', () => {
                imageGallery.open();

                expect(mockBrowser.open).toHaveBeenCalledWith({ onSelectfunction: undefined });
            });

            it('should open browser with custom onSelectfunction', () => {
                const customHandler = jest.fn();
                imageGallery.open(customHandler);

                expect(mockBrowser.open).toHaveBeenCalledWith({ onSelectfunction: customHandler });
            });
        });

        describe('close', () => {
            it('should delegate closing to Browser', () => {
                imageGallery.close();
                expect(mockBrowser.close).toHaveBeenCalledTimes(1);
            });
        });
    });

    describe('Item selection handling', () => {
        let insertFromBrowser;
        const getSelectorHandler = () => require('../../../../src/modules/contract').Browser.mock.calls[0][2].selectorHandler;

        beforeEach(() => {
            insertFromBrowser = kernel.$.plugins.image.insertFromBrowser = jest.fn();
        });

        describe('with custom onSelectfunction', () => {
            it('should hand the callback to Browser; selectorHandler only inserts', () => {
                const customHandler = jest.fn();
                const mockTarget = { getAttribute: jest.fn(), alt: 'Test image' };

                imageGallery.open(customHandler);
                expect(mockBrowser.open).toHaveBeenCalledWith({ onSelectfunction: customHandler });

                // Browser calls the callback instead of selectorHandler; selectorHandler itself is the default insertion
                getSelectorHandler()(mockTarget);

                expect(customHandler).not.toHaveBeenCalled();
                expect(insertFromBrowser).toHaveBeenCalledWith(mockTarget);
            });
        });

        describe('without custom onSelectfunction', () => {
            it('should delegate insertion of the clicked item to image.insertFromBrowser', () => {
                const mockTarget = {
                    getAttribute: jest.fn((attr) => {
                        if (attr === 'data-name') return 'test-image.jpg';
                        if (attr === 'data-command') return '/path/to/image.jpg';
                        return '';
                    }),
                    alt: 'Test image'
                };

                imageGallery.open();
                getSelectorHandler()(mockTarget);

                expect(insertFromBrowser).toHaveBeenCalledTimes(1);
                expect(insertFromBrowser).toHaveBeenCalledWith(mockTarget);
                // The gallery no longer builds the image itself
                expect(kernel.$.plugins.image.modalInit).not.toHaveBeenCalled();
                expect(kernel.$.plugins.image.create).not.toHaveBeenCalled();
            });
        });
    });

    describe('Browser integration', () => {
        it('should create Browser with correct options', () => {
            const { Browser } = require('../../../../src/modules/contract');
            const constructorCall = Browser.mock.calls[0];

            expect(constructorCall[0]).toBe(imageGallery); // instance
            expect(constructorCall[2]).toMatchObject({
                title: 'Image Gallery',
                columnSize: 4,
                className: 'se-image-gallery'
            });
            expect(constructorCall[2].selectorHandler).toBeInstanceOf(Function);
        });

        it('should pass plugin options to Browser', () => {
            const pluginOptions = {
                data: [{ url: '/test.jpg' }],
                url: '/api/test',
                headers: { 'Test-Header': 'test' }
            };

            new ImageGallery(kernel, pluginOptions);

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
                new ImageGallery(kernel, {});
            }).not.toThrow();
        });

        it('should pass an item with missing data attributes through unchanged', () => {
            const insertFromBrowser = (kernel.$.plugins.image.insertFromBrowser = jest.fn());
            const mockTarget = {
                getAttribute: jest.fn().mockReturnValue(null),
                alt: 'Test image'
            };

            imageGallery.open();

            const { Browser } = require('../../../../src/modules/contract');
            const selectorHandler = Browser.mock.calls[0][2].selectorHandler;

            expect(() => {
                selectorHandler(mockTarget);
            }).not.toThrow();
            expect(insertFromBrowser).toHaveBeenCalledWith(mockTarget);
        });
    });
});
