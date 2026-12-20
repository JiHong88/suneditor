import type {} from '../../typedef';
export default FileGallery;
export type FileGalleryPluginOptions = {
	/**
	 * - Direct data without server calls
	 */
	data?: Array<SunEditor.Module.Browser.File>;
	/**
	 * - Server request URL
	 * - The server must return:
	 * ```js
	 * {
	 * "result": [
	 * {
	 * "src": "https://example.com/doc.pdf",
	 * "name": "doc.pdf",
	 * "thumbnail": "https://example.com/pdf_icon.png",
	 * "type": "file", // video, image ..[plugin name]
	 * "tag": ["document"]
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
	/**
	 * - Default thumbnail HTML (e.g. an SVG icon or `<img>` markup),
	 * or a function that returns it per item. Used for items without their own `thumbnail` URL.
	 */
	thumbnail?: string | ((item: SunEditor.Module.Browser.File) => string);
};
/**
 * @typedef {Object} FileGalleryPluginOptions
 * @property {Array<SunEditor.Module.Browser.File>} [data] - Direct data without server calls
 * @property {string} [url] - Server request URL
 * - The server must return:
 * ```js
 * {
 *   "result": [
 *     {
 *       "src": "https://example.com/doc.pdf",
 *       "name": "doc.pdf",
 *       "thumbnail": "https://example.com/pdf_icon.png",
 *       "type": "file", // video, image ..[plugin name]
 *       "tag": ["document"]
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
 * @description File gallery plugin
 */
declare class FileGallery extends PluginBrowser {
	/**
	 * @constructor
	 * @param {SunEditor.Kernel} kernel - The Kernel instance
	 * @param {FileGalleryPluginOptions} pluginOptions
	 */
	constructor(kernel: SunEditor.Kernel, pluginOptions: FileGalleryPluginOptions);
	title: any;
	browser: Browser;
	#private;
}
import { PluginBrowser } from '../../interfaces';
import { Browser } from '../../modules/contract';
