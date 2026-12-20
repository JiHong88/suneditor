import type {} from '../../typedef';
export default Embed;
export type EmbedPluginOptions = {
	/**
	 * - Whether the embed element can be resized.
	 */
	canResize?: boolean;
	/**
	 * - Whether to display the height input field.
	 */
	showHeightInput?: boolean;
	/**
	 * - The default width of the embed element (numeric value or with unit).
	 */
	defaultWidth?: string;
	/**
	 * - The default height of the embed element (numeric value or with unit).
	 */
	defaultHeight?: string;
	/**
	 * - Whether to allow only percentage-based sizing.
	 */
	percentageOnlySize?: boolean;
	/**
	 * - The URL for file uploads.
	 * - The server must return:
	 * ```js
	 * {
	 * "result": [
	 * {
	 * "url": "https://example.com/embed.html",
	 * "name": "embed.html",
	 * "size": 2048
	 * }
	 * ]
	 * }
	 * ```
	 */
	uploadUrl?: string;
	/**
	 * - Headers to include in file upload requests.
	 */
	uploadHeaders?: {
		[x: string]: string;
	};
	/**
	 * - The total file upload size limit in bytes.
	 */
	uploadSizeLimit?: number;
	/**
	 * - The single file upload size limit in bytes.
	 */
	uploadSingleSizeLimit?: number;
	/**
	 * - Additional attributes to set on the `IFRAME` tag.
	 * ```js
	 * { iframeTagAttributes: { allowfullscreen: 'true', loading: 'lazy' } }
	 * ```
	 */
	iframeTagAttributes?: {
		[x: string]: string;
	};
	/**
	 * - YouTube query parameter appended to the embed URL.
	 * ```js
	 * { query_youtube: 'autoplay=1&mute=1' }
	 * ```
	 */
	query_youtube?: string;
	/**
	 * - Vimeo query parameter appended to the embed URL.
	 * ```js
	 * { query_vimeo: 'autoplay=1' }
	 * ```
	 */
	query_vimeo?: string;
	/**
	 * - Additional URL patterns to recognize as embeddable content.
	 */
	urlPatterns?: Array<RegExp>;
	/**
	 * - Allowed `<script src=...>` patterns for raw embed HTML
	 * - (e.g. Twitter blockquote + `widgets.js`). Each entry is a `RegExp` (tested against the full src) or a `string` (matched via `startsWith`).
	 * - Defaults to `[]` — all script tags are rejected.** Inline scripts (no `src`) are always rejected.
	 * ```js
	 * {
	 * scriptSrcWhitelist: [
	 * /^https:\/\/platform\.x\.com\/widgets\.js$/,
	 * /^https:\/\/www\.instagram\.com\/embed\.js$/,
	 * ]
	 * }
	 * ```
	 */
	scriptSrcWhitelist?: Array<RegExp | string>;
	/**
	 * - Custom embed service definitions.
	 * Each key is a service name, with `pattern` to match the URL, `action` to transform it into an embed URL, and `tag` for the output element.
	 * ```js
	 * {
	 * embedQuery: {
	 * facebook: {
	 * pattern: /(?:https?:\/\/)?(?:www\.)?facebook\.com\/(.+)/i,
	 * action: (url) => `https://www.facebook.com/plugins/post.php?href=${encodeURIComponent(url)}`,
	 * tag: 'iframe'
	 * }
	 * }
	 * }
	 * ```
	 */
	embedQuery?: {
		[x: string]: {
			pattern: RegExp;
			action: (url: string) => string;
			tag: string;
		};
	};
	/**
	 * - Figure controls.
	 */
	controls?: SunEditor.Module.Figure.Controls;
	/**
	 * - Component insertion behavior for selection and cursor placement.
	 * - [default: `options.get('componentInsertBehavior')`]
	 * - `auto`: Move cursor to the next line if possible, otherwise select the component.
	 * - `select`: Always select the inserted component.
	 * - `line`: Move cursor to the next line if possible, or create a new line and move there.
	 * - `none`: Do nothing.
	 */
	insertBehavior?: SunEditor.ComponentInsertType;
};
/**
 * @typedef {Object} EmbedPluginOptions
 * @property {boolean} [canResize=true] - Whether the embed element can be resized.
 * @property {boolean} [showHeightInput=true] - Whether to display the height input field.
 * @property {string} [defaultWidth] - The default width of the embed element (numeric value or with unit).
 * @property {string} [defaultHeight] - The default height of the embed element (numeric value or with unit).
 * @property {boolean} [percentageOnlySize=false] - Whether to allow only percentage-based sizing.
 * @property {string} [uploadUrl] - The URL for file uploads.
 * - The server must return:
 * ```js
 * {
 *   "result": [
 *     {
 *       "url": "https://example.com/embed.html",
 *       "name": "embed.html",
 *       "size": 2048
 *     }
 *   ]
 * }
 * ```
 * @property {Object<string, string>} [uploadHeaders] - Headers to include in file upload requests.
 * @property {number} [uploadSizeLimit] - The total file upload size limit in bytes.
 * @property {number} [uploadSingleSizeLimit] - The single file upload size limit in bytes.
 * @property {Object<string, string>} [iframeTagAttributes] - Additional attributes to set on the `IFRAME` tag.
 * ```js
 * { iframeTagAttributes: { allowfullscreen: 'true', loading: 'lazy' } }
 * ```
 * @property {string} [query_youtube] - YouTube query parameter appended to the embed URL.
 * ```js
 * { query_youtube: 'autoplay=1&mute=1' }
 * ```
 * @property {string} [query_vimeo] - Vimeo query parameter appended to the embed URL.
 * ```js
 * { query_vimeo: 'autoplay=1' }
 * ```
 * @property {Array<RegExp>} [urlPatterns] - Additional URL patterns to recognize as embeddable content.
 * @property {Array<RegExp|string>} [scriptSrcWhitelist] - Allowed `<script src=...>` patterns for raw embed HTML
 * - (e.g. Twitter blockquote + `widgets.js`). Each entry is a `RegExp` (tested against the full src) or a `string` (matched via `startsWith`).
 * - Defaults to `[]` — all script tags are rejected.** Inline scripts (no `src`) are always rejected.
 * ```js
 * {
 *   scriptSrcWhitelist: [
 *     /^https:\/\/platform\.x\.com\/widgets\.js$/,
 *     /^https:\/\/www\.instagram\.com\/embed\.js$/,
 *   ]
 * }
 * ```
 * @property {Object<string, {pattern: RegExp, action: (url: string) => string, tag: string}>} [embedQuery] - Custom embed service definitions.
 * Each key is a service name, with `pattern` to match the URL, `action` to transform it into an embed URL, and `tag` for the output element.
 * ```js
 * {
 *   embedQuery: {
 *     facebook: {
 *       pattern: /(?:https?:\/\/)?(?:www\.)?facebook\.com\/(.+)/i,
 *       action: (url) => `https://www.facebook.com/plugins/post.php?href=${encodeURIComponent(url)}`,
 *       tag: 'iframe'
 *     }
 *   }
 * }
 * ```
 * @property {SunEditor.Module.Figure.Controls} [controls] - Figure controls.
 * @property {SunEditor.ComponentInsertType} [insertBehavior] - Component insertion behavior for selection and cursor placement.
 * - [default: `options.get('componentInsertBehavior')`]
 * - `auto`: Move cursor to the next line if possible, otherwise select the component.
 * - `select`: Always select the inserted component.
 * - `line`: Move cursor to the next line if possible, or create a new line and move there.
 * - `none`: Do nothing.
 */
/**
 * @class
 * @description Embed modal plugin.
 * - This plugin provides a modal interface for embedding external content
 * - (e.g., videos, `IFRAME` elements) into the editor.
 */
declare class Embed extends PluginModal {
	/**
	 * @param {HTMLElement} node - The node to check.
	 * @returns {HTMLElement|null} Returns a node if the node is a valid component.
	 */
	static component(node: HTMLElement): HTMLElement | null;
	/**
	 * @description Checks if the given URL matches any of the defined URL patterns.
	 * @param {string} url - The URL to check.
	 * @param {Array<RegExp>} [patterns] - Patterns to test (default: those of every editor on the page).
	 * @returns {boolean} `true` if the URL matches a known pattern; otherwise, `false`.
	 */
	static #checkContentType(url: string, patterns?: Array<RegExp>): boolean;
	/**
	 * @description Tests a URL from its start: a `g`/`y` pattern's `test()` resumes from `lastIndex`,
	 * - so checking it repeatedly would alternate between a match and no match.
	 * - `lastIndex` is reset again after the test, so a service `action` can reuse the pattern (`url.match(pattern)`).
	 * @param {RegExp} pattern - The pattern (its flags are kept, so a `y` pattern stays anchored).
	 * @param {string} url - The URL.
	 * @returns {boolean}
	 */
	static #testPattern(pattern: RegExp, url: string): boolean;
	/**
	 * @description Checks whether any link in an embed blockquote points to a known service
	 * - (the first link of a tweet is often a mention or hashtag, not the tweet itself).
	 * @param {Element} quote - The blockquote.
	 * @returns {boolean}
	 */
	static #hasEmbedLink(quote: Element): boolean;
	/**
	 * @description Returns the figure's child that holds the element (itself, or the wrapper a widget script rendered it in).
	 * @param {HTMLElement} element - The embed element.
	 * @returns {HTMLElement}
	 */
	static #coverChild(element: HTMLElement): HTMLElement;
	/**
	 * @param {Element} cover - The embed figure.
	 * @returns {HTMLElement|undefined} The widget or its placeholder, excluding caption and a script (saved in the figure by older versions).
	 */
	static #figureContent(cover: Element): HTMLElement | undefined;
	/**
	 * @description Returns the embed element now in a figure as the core selects it: the figure's child
	 * - (a widget script renders the element in a wrapper: `figure > div > iframe` gives the `div`), so size and transform go to one element.
	 * @param {HTMLElement} cover - The embed figure.
	 * @returns {HTMLElement|null}
	 */
	static #figureTarget(cover: HTMLElement): HTMLElement | null;
	/**
	 * @description Makes a protocol-less URL (`www.x.com/..`, `/www.x.com/..`, `//www.x.com/..`) absolute with `https://`,
	 * - and removes extra slashes after its protocol (`https:////www.x.com/..`: `defaultUrlProtocol` added to a protocol-relative input).
	 * @param {string} url - The URL.
	 * @returns {string}
	 */
	static #toAbsoluteUrl(url: string): string;
	/**
	 * @param {string} value - A `data-se-origin` value.
	 * @returns {string} The decoded input (the value itself if it is not encoded validly, e.g. written by other software).
	 */
	static #decodeOrigin(value: string): string;
	/**
	 * @description Validate a `<script src>` against the configured whitelist for raw embed HTML.
	 * Inline scripts (no `src`) are always rejected.
	 * @param {string} src
	 * @param {Array<RegExp|string>} whitelist
	 * @returns {boolean}
	 */
	static #isAllowedScriptSrc(src: string, whitelist: Array<RegExp | string>): boolean;
	/**
	 * @param {Array<RegExp>} items - Patterns.
	 * @returns {Array<RegExp>} The patterns without empty items and duplicates (compared by string form).
	 */
	static #uniquePatterns(items: Array<RegExp>): Array<RegExp>;
	/**
	 * @description Adds (`1`) or releases (`-1`) the patterns of one editor in the shared static list,
	 * - so every live editor on the page keeps recognizing its own services, and a destroyed editor's are dropped.
	 * @param {Array<RegExp>} patterns - The editor's unique patterns (see `#uniquePatterns`).
	 * @param {1|-1} delta - Add or release.
	 */
	static #retainPatterns(patterns: Array<RegExp>, delta: 1 | -1): void;
	/** @type {Map<string, {pattern: RegExp, count: number}>} the patterns of the live editors by string form, with how many use each */
	static #patternRefs: Map<
		string,
		{
			pattern: RegExp;
			count: number;
		}
	>;
	/** @type {Array<RegExp>} the patterns of every live editor (recognition by the static `component()` and `retainFormat`; input uses `#ownUrlPatterns`) */
	static #urlPatterns: Array<RegExp>;
	/**
	 * @constructor
	 * @param {SunEditor.Kernel} kernel - The Kernel instance
	 * @param {EmbedPluginOptions} pluginOptions
	 */
	constructor(kernel: SunEditor.Kernel, pluginOptions: EmbedPluginOptions);
	title: any;
	pluginOptions: {
		canResize: boolean;
		showHeightInput: boolean;
		defaultWidth: string;
		defaultHeight: string;
		percentageOnlySize: boolean;
		uploadUrl: string;
		uploadHeaders: {
			[x: string]: string;
		};
		uploadSizeLimit: number;
		uploadSingleSizeLimit: number;
		iframeTagAttributes: {
			[x: string]: string;
		};
		query_youtube: string;
		query_vimeo: string;
		scriptSrcWhitelist: (string | RegExp)[];
		insertBehavior: SunEditor.ComponentInsertType;
	};
	modal: Modal;
	figure: Figure;
	fileModalWrapper: HTMLElement;
	embedInput: HTMLInputElement;
	focusElement: HTMLInputElement;
	previewSrc: HTMLElement;
	sizeUnit: string;
	proportion: HTMLInputElement;
	inputX: HTMLInputElement;
	inputY: HTMLInputElement;
	query: {
		facebook: {
			pattern: RegExp;
			action: (url: any) => any;
			tag: string;
		};
		twitter: {
			pattern: RegExp;
			action: (url: any) => any;
			tag: string;
		};
		instagram: {
			pattern: RegExp;
			action: (url: any) => string;
			tag: string;
		};
		linkedin: {
			pattern: RegExp;
			action: (url: any) => string;
			tag: string;
		};
		pinterest: {
			pattern: RegExp;
			action: (url: any) => string;
			tag: string;
		};
		spotify: {
			pattern: RegExp;
			action: (url: any) => string;
			tag: string;
		};
		codepen: {
			pattern: RegExp;
			action: (url: any) => string;
			tag: string;
		};
	};
	retainFormat(): {
		query: string;
		method: (element: HTMLElement) => void;
	};
	modalOn(isUpdate: boolean): void;
	modalAction(): Promise<boolean>;
	modalInit(): void;
	componentSelect(target: HTMLElement): void | boolean;
	componentEdit(target: HTMLElement): void;
	componentDestroy(target: HTMLElement): Promise<void>;
	/**
	 * @description Finds and processes the URL for embedding by matching it against known service patterns.
	 * @param {string} url - The original URL.
	 * @returns {{origin: string, url: string, tag: string}|null} An object containing the original URL, the processed URL, and the tag type (e.g., `iframe`),
	 * or `null` if no matching pattern is found.
	 */
	findProcessUrl(url: string): {
		origin: string;
		url: string;
		tag: string;
	} | null;
	/**
	 * @description Processes the provided source (URL or embed code) and submits it for embedding.
	 * - It parses the input, triggers any necessary events, and creates or updates the embed component.
	 * @param {string} [src] - The embed source. If not provided, uses the internally stored link value.
	 * @returns {Promise<boolean>} A promise that resolves to `true` on success or `false` on failure.
	 */
	submitSRC(src?: string): Promise<boolean>;
	_caption: HTMLElement;
	/**
	 * @internal
	 * @description Ends the size watches of loading embeds and releases this editor's services from the shared list (called by the plugin manager on destroy).
	 */
	_destroy(): void;
	#private;
}
import { PluginModal } from '../../interfaces';
import { Modal } from '../../modules/contract';
import { Figure } from '../../modules/contract';
