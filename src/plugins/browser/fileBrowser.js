import { PluginBrowser } from '../../interfaces';
import { Browser } from '../../modules/contract';

/** Item `type` → the plugin that inserts it */
const INSERT_PLUGINS = new Map([
	['image', 'image'],
	['video', 'video'],
	['audio', 'audio'],
	['file', 'fileUpload'],
]);

/**
 * @typedef {Object} FileBrowserPluginOptions
 * - Each item needs a `type`: `image`, `video`, `audio` or `file`. It is inserted by the `image`, `video`, `audio`
 *   or `fileUpload` plugin, which must be registered; the gallery plugins are not needed.
 * @property {Object<string, *>|Array<*>} [data] - Direct data without server calls (bypasses URL fetch).
 * @property {string} [url] - Server request URL
 * - The server must return a nested folder structure.
 * - `_data`: array (inline) or string URL (lazy-loaded on folder click).
 * - `"default": true` sets the initially selected folder.
 * ```js
 * {
 *   "result": {
 *     "root": {
 *       "name": "Root",
 *       "default": true,
 *       "_data": [
 *         { "src": "https://example.com/file1.pdf", "name": "file1.pdf", "type": "file" }
 *       ],
 *       "documents": {
 *         "name": "Documents",
 *         "_data": "https://api.example.com/files/documents"
 *       }
 *     }
 *   }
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
 * or a function that returns it per item. Used for non-image items without their own `thumbnail` URL.
 * - The markup is inserted as HTML: do not interpolate unescaped server data into it.
 * Default: a built-in icon per item `type`.
 * @property {number} [expand=1] - Initial folder expand depth. `1` expands the first level, `Infinity` expands all. Default: `1`.
 * @property {Array<string>} [props] - Additional tag names
 * ```js
 * { url: '/api/files', headers: { Authorization: 'Bearer token' }, thumbnail: (item) => (item.type === 'pdf' ? pdfIconSvg : fileIconSvg) }
 * ```
 */

/**
 * @class
 * @description File browser plugin. Can contain any media type.
 */
class FileBrowser extends PluginBrowser {
	static key = 'fileBrowser';
	static className = '';

	/**
	 * @constructor
	 * @param {SunEditor.Kernel} kernel - The Kernel instance
	 * @param {FileBrowserPluginOptions} pluginOptions
	 */
	constructor(kernel, pluginOptions) {
		// plugin bisic properties
		super(kernel);
		this.title = this.$.lang.fileBrowser;
		this.icon = 'file_browser';

		// modules
		const thumbnail = {
			video: this.$.icons.video_thumbnail,
			audio: this.$.icons.audio_thumbnail,
			file: this.$.icons.file_thumbnail,
		};
		const defaultThumbnail = this.$.icons.file_thumbnail;
		this.browser = new Browser(this, this.$, {
			title: this.$.lang.fileBrowser,
			data: pluginOptions.data,
			url: pluginOptions.url,
			headers: pluginOptions.headers,
			searchUrl: pluginOptions.searchUrl,
			searchInFolder: pluginOptions.searchInFolder,
			searchHeaders: pluginOptions.searchHeaders,
			selectorHandler: this.#SetItem.bind(this),
			columnSize: 4,
			className: 'se-file-browser',
			thumbnail:
				typeof pluginOptions.thumbnail === 'function'
					? pluginOptions.thumbnail
					: typeof pluginOptions.thumbnail === 'string'
						? () => /** @type {string} */ (pluginOptions.thumbnail)
						: (item) => thumbnail[item.type] || defaultThumbnail,
			props: [...new Set((pluginOptions.props ?? []).concat(['frame']))],
			expand: pluginOptions.expand,
		});
	}

	/**
	 * @override
	 * @type {PluginBrowser['open']}
	 */
	open(onSelectfunction) {
		this.browser.open({ onSelectfunction });
	}

	/**
	 * @override
	 * @type {PluginBrowser['close']}
	 */
	close() {
		this.browser.close();
	}

	/**
	 * @description Set browser item
	 * @param {HTMLElement} target - Target element
	 */
	#SetItem(target) {
		const type = target.getAttribute('data-type');
		const key = INSERT_PLUGINS.get(type);
		if (!key) {
			console.error(
				'[SUNEDITOR.plugin.fileBrowser.error] Item "type" must be "image", "video", "audio" or "file".',
				{ type, src: target.getAttribute('data-command') },
			);
			return;
		}

		const plugin = this.$.plugins[key];
		if (!plugin) {
			console.error(
				`[SUNEDITOR.plugin.fileBrowser.error] The "${key}" plugin is required to insert "${type}" items.`,
				{
					type,
					src: target.getAttribute('data-command'),
				},
			);
			return;
		}

		plugin.insertFromBrowser(target);
	}
}

export default FileBrowser;
