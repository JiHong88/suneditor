import { PluginBrowser } from '../../interfaces';
import { Browser } from '../../modules/contract';

/**
 * @typedef {Object} VideoGalleryPluginOptions
 * @property {Array<SunEditor.Module.Browser.File>} [data] - Direct data without server calls
 * @property {string} [url] - Server request URL
 * - The server must return:
 * ```js
 * {
 *   "result": [
 *     {
 *       "src": "https://example.com/video.mp4",
 *       "name": "video.mp4",
 *       "thumbnail": "https://example.com/video_thumb.jpg",
 *       "frame": "video",
 *       "tag": ["tutorial"]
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
 * @property {string|((item: SunEditor.Module.Browser.File) => string)} [thumbnail] - Default thumbnail HTML (e.g. an SVG icon or `<img>` markup),
 * or a function that returns it per item. Used for items without their own `thumbnail` URL.
 */

/**
 * @class
 * @description Video gallery plugin
 */
class VideoGallery extends PluginBrowser {
	static key = 'videoGallery';
	static className = '';

	/**
	 * @constructor
	 * @param {SunEditor.Kernel} kernel - The Kernel instance
	 * @param {VideoGalleryPluginOptions} pluginOptions
	 */
	constructor(kernel, pluginOptions) {
		// plugin bisic properties
		super(kernel);
		this.title = this.$.lang.videoGallery;
		this.icon = 'video_gallery';

		// members
		this.onSelectfunction = null;

		// modules
		const thumbnail =
			typeof pluginOptions.thumbnail === 'string' ? pluginOptions.thumbnail : this.$.icons.video_thumbnail;
		this.browser = new Browser(this, this.$, {
			title: this.$.lang.videoGallery,
			data: pluginOptions.data,
			url: pluginOptions.url,
			headers: pluginOptions.headers,
			searchUrl: pluginOptions.searchUrl,
			searchInFolder: pluginOptions.searchInFolder,
			searchHeaders: pluginOptions.searchHeaders,
			selectorHandler: this.#SetItem.bind(this),
			columnSize: 4,
			className: 'se-video-gallery',
			thumbnail: typeof pluginOptions.thumbnail === 'function' ? pluginOptions.thumbnail : () => thumbnail,
			props: ['frame'],
		});

		// members
		this.width =
			this.$.plugins.video.pluginOptions.defaultWidth === 'auto'
				? ''
				: this.$.plugins.video.pluginOptions.defaultWidth;
		this.height =
			this.$.plugins.video.pluginOptions.defaultHeight === 'auto'
				? ''
				: this.$.plugins.video.pluginOptions.defaultHeight;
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
	 * @param {HTMLElement} target - Target element
	 */
	#SetItem(target) {
		if (this.onSelectfunction) {
			this.onSelectfunction(target);
		} else {
			let url = target.getAttribute('data-command');
			const processUrl = this.$.plugins.video.findProcessUrl(url);
			if (processUrl) {
				url = processUrl.url;
			}

			const file = { name: target.getAttribute('data-name'), size: 0 };
			this.$.plugins.video.modalInit();
			this.$.plugins.video.create(
				this.$.plugins.video[
					target.getAttribute('data-frame') === 'iframe' ? 'createIframeTag' : 'createVideoTag'
				]({ poster: target.getAttribute('data-thumbnail') }),
				url,
				this.width,
				this.height,
				'none',
				false,
				file,
				true,
			);
		}
	}
}

export default VideoGallery;
