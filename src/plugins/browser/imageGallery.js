import { PluginBrowser } from '../../interfaces';
import { Browser } from '../../modules/contract';

/**
 * @typedef ImageGalleryPluginOptions
 * @property {Array<*>} [data] - Direct data without server calls
 * @property {string} [url] - Server request URL
 * - The server must return:
 * ```js
 * {
 *   "result": [
 *     {
 *       "src": "https://example.com/img.jpg",
 *       "name": "img.jpg",
 *       "thumbnail": "https://example.com/img_thumb.jpg",
 *       "alt": "description",
 *       "tag": ["nature"]
 *     }
 *   ]
 * }
 * ```
 * - Optional `"nullMessage"`: HTML shown when `result` is empty or missing (also for `searchUrl` responses).
 *   It is inserted as HTML: escape any server data in it.
 * @property {Object<string, string>} [headers] - Server request headers
 * @property {string} [searchUrl] - Server-side search URL. When set, the keyword is sent to this URL
 * as `?keyword=<value>` and the server response replaces the list. When not set, search filters the
 * already-loaded items locally.
 * - Without `searchInFolder`, results come from every folder ("Search results" item); a folder clicked during the search is shown whole.
 * @property {boolean} [searchInFolder] - Whether a `searchUrl` search covers only the selected folder, sent as `folder`
 * (e.g. `?keyword=cat&folder=photos%2F2024`; the path is the folder's keys in `result`, joined by `/`). Default: `false`.
 * The folder stays selected, and clicking another folder searches it with the same keyword.
 * @property {Object<string, string>} [searchHeaders] - Server-side search request headers
 */

/**
 * @class
 * @description Image gallery plugin
 */
class ImageGallery extends PluginBrowser {
	static key = 'imageGallery';
	static className = '';

	/**
	 * @constructor
	 * @param {SunEditor.Kernel} kernel - The Kernel instance
	 * @param {ImageGalleryPluginOptions} pluginOptions
	 */
	constructor(kernel, pluginOptions) {
		// plugin bisic properties
		super(kernel);
		this.title = this.$.lang.imageGallery;
		this.icon = 'image_gallery';

		// members
		this.onSelectfunction = null;

		// modules
		this.browser = new Browser(this, this.$, {
			title: this.$.lang.imageGallery,
			data: pluginOptions.data,
			url: pluginOptions.url,
			headers: pluginOptions.headers,
			searchUrl: pluginOptions.searchUrl,
			searchInFolder: pluginOptions.searchInFolder,
			searchHeaders: pluginOptions.searchHeaders,
			selectorHandler: this.#SetItem.bind(this),
			columnSize: 4,
			className: 'se-image-gallery',
		});

		// members
		this.width =
			this.$.plugins.image.pluginOptions.defaultWidth === 'auto'
				? ''
				: this.$.plugins.image.pluginOptions.defaultWidth;
		this.height =
			this.$.plugins.image.pluginOptions.defaultHeight === 'auto'
				? ''
				: this.$.plugins.image.pluginOptions.defaultHeight;
	}

	/**
	 * @override
	 * @type {PluginBrowser['open']}
	 */
	open(onSelectfunction) {
		this.onSelectfunction = onSelectfunction;
		this.browser.open();
	}

	/**
	 * @override
	 * @type {PluginBrowser['close']}
	 */
	close() {
		this.onSelectfunction = null;
		this.browser.close();
	}

	/**
	 * @description Set browser item
	 * @param {HTMLImageElement} target - Target element
	 */
	#SetItem(target) {
		if (this.onSelectfunction) {
			this.onSelectfunction(target);
		} else {
			const image = this.$.plugins.image;
			const src = target.getAttribute('data-command');
			const file = { name: target.getAttribute('data-name'), size: 0 };
			image.modalInit();

			if (image.as === 'inline') {
				image.createInline(src, null, this.width, this.height, file, target.alt, true);
			} else {
				image.create(src, null, this.width, this.height, 'none', file, target.alt, true);
			}
		}
	}
}

export default ImageGallery;
