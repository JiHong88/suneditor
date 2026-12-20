import type {} from '../../typedef';
export default ImageGallery;
export type ImageGalleryPluginOptions = {
	/**
	 * - Direct data without server calls
	 */
	data?: Array<any>;
	/**
	 * - Server request URL
	 * - The server must return:
	 * ```js
	 * {
	 * "result": [
	 * {
	 * "src": "https://example.com/img.jpg",
	 * "name": "img.jpg",
	 * "thumbnail": "https://example.com/img_thumb.jpg",
	 * "alt": "description",
	 * "tag": ["nature"]
	 * }
	 * ]
	 * }
	 * ```
	 * - Optional `"nullMessage"`: HTML shown when `result` is empty or missing (also for `searchUrl` responses).
	 * It is inserted as HTML: escape any server data in it.
	 */
	url?: string;
	/**
	 * - Server request headers
	 */
	headers?: {
		[x: string]: string;
	};
	/**
	 * - Server-side search URL. When set, the keyword is sent to this URL
	 * as `?keyword=<value>` and the server response replaces the list. When not set, search filters the
	 * already-loaded items locally.
	 * - Without `searchInFolder`, results come from every folder ("Search results" item); a folder clicked during the search is shown whole.
	 */
	searchUrl?: string;
	/**
	 * - Whether a `searchUrl` search covers only the selected folder, sent as `folder`
	 * (e.g. `?keyword=cat&folder=photos%2F2024`; the path is the folder's keys in `result`, joined by `/`). Default: `false`.
	 * The folder stays selected, and clicking another folder searches it with the same keyword.
	 */
	searchInFolder?: boolean;
	/**
	 * - Server-side search request headers
	 */
	searchHeaders?: {
		[x: string]: string;
	};
};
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
declare class ImageGallery extends PluginBrowser {
	/**
	 * @constructor
	 * @param {SunEditor.Kernel} kernel - The Kernel instance
	 * @param {ImageGalleryPluginOptions} pluginOptions
	 */
	constructor(kernel: SunEditor.Kernel, pluginOptions: ImageGalleryPluginOptions);
	title: any;
	browser: Browser;
	#private;
}
import { PluginBrowser } from '../../interfaces';
import { Browser } from '../../modules/contract';
