import { PluginModal } from '../../interfaces';
import { Modal, Figure } from '../../modules/contract';
import { dom, numbers, env, keyCodeMap } from '../../helper';

const EMBED_CODE = /^<(?:iframe|blockquote)[\s>]/i;
const LEGACY_URL_PATTERNS = [/^(?:https?:)?\/*(?:[a-z0-9-]+\.)?linkedin\.com\/embed\/feed\/update\/[^/?#]+/i];
const { _w, NO_EVENT } = env;

// An embed rendered by a script (e.g. a tweet) is watched for size changes:
// - while its script loads, then until it renders, then while its widget keeps resizing (each change waits for the next).
// - (measured: a tweet is replaced ~1s after insert, then resized ~1.8s later)
const LOAD_WATCH_RENDER = 5000;
const LOAD_WATCH_SETTLE = 3000;
// upper bound of one watch (a slow script, or a widget that keeps resizing)
const LOAD_WATCH_MAX = 20000;
// a widget that keeps resizing is saved into its history state at most once per this interval (the last size is always saved)
const LOAD_SAVE_INTERVAL = 500;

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
class Embed extends PluginModal {
	static key = 'embed';
	static className = '';

	/**
	 * @param {HTMLElement} node - The node to check.
	 * @returns {HTMLElement|null} Returns a node if the node is a valid component.
	 */
	static component(node) {
		const children = node.children;
		let src = '';
		let target = null;

		if (dom.check.isIFrame(node)) {
			target = node;
			src = node.src;
		}
		if (!src && /^DIV$/i.test(node?.nodeName) && dom.check.isIFrame(children[0])) {
			target = children[0];
			src = target.src;
		}

		if (!src && dom.utils.hasClass(node, 'se-embed-container')) {
			const cover = node.querySelector('figure');
			const content = cover ? this.#figureContent(cover) : node;
			if (/^BLOCKQUOTE$/i.test(content?.nodeName)) return this.#hasEmbedLink(content) ? content : null;

			/** @type {*} */
			const srcNode =
				content?.hasAttribute?.('src') || content?.hasAttribute?.('href')
					? content
					: dom.query.getChildNode(content, (current) => current.src || current.href);
			target = srcNode;
			src = target?.src || target?.href;
		}

		if (/^BLOCKQUOTE$/i.test(node?.nodeName)) {
			if (!/^FIGURE$/i.test(node.parentElement?.nodeName) || !node.closest?.('.se-embed-container')) return null;
			return this.#hasEmbedLink(node) ? node : null;
		}

		if (target?.closest?.('.se-video-container')) return null;
		if (target?.matches?.('.se-embed-container > figure > iframe')) return target;
		if (src) {
			return this.#checkContentType(src) ? target : null;
		}

		return target;
	}

	/**
	 * @description Checks if the given URL matches any of the defined URL patterns.
	 * @param {string} url - The URL to check.
	 * @param {Array<RegExp>} [patterns] - Patterns to test (default: those of every editor on the page).
	 * @returns {boolean} `true` if the URL matches a known pattern; otherwise, `false`.
	 */
	static #checkContentType(url, patterns = this.#urlPatterns) {
		url = url?.toLowerCase() || '';
		if (patterns.some((pattern) => this.#testPattern(pattern, url))) {
			return true;
		}

		return false;
	}

	/**
	 * @description Tests a URL from its start: a `g`/`y` pattern's `test()` resumes from `lastIndex`,
	 * - so checking it repeatedly would alternate between a match and no match.
	 * - `lastIndex` is reset again after the test, so a service `action` can reuse the pattern (`url.match(pattern)`).
	 * @param {RegExp} pattern - The pattern (its flags are kept, so a `y` pattern stays anchored).
	 * @param {string} url - The URL.
	 * @returns {boolean}
	 */
	static #testPattern(pattern, url) {
		if (!pattern.global && !pattern.sticky) return pattern.test(url);
		pattern.lastIndex = 0;
		const matched = pattern.test(url);
		pattern.lastIndex = 0;
		return matched;
	}

	/**
	 * @description Checks whether any link in an embed blockquote points to a known service
	 * - (the first link of a tweet is often a mention or hashtag, not the tweet itself).
	 * @param {Element} quote - The blockquote.
	 * @returns {boolean}
	 */
	static #hasEmbedLink(quote) {
		const links = quote.querySelectorAll?.('a[href]') || [];
		for (let i = 0; i < links.length; i++) {
			if (this.#checkContentType(/** @type {HTMLAnchorElement} */ (links[i]).href)) return true;
		}
		return false;
	}

	/**
	 * @description Returns the figure's child that holds the element (itself, or the wrapper a widget script rendered it in).
	 * @param {HTMLElement} element - The embed element.
	 * @returns {HTMLElement}
	 */
	static #coverChild(element) {
		const cover = dom.query.getParentElement(element, 'FIGURE');
		let child = element;
		while (cover && child.parentElement && child.parentElement !== cover) child = child.parentElement;
		return /^figcaption$/i.test(child.nodeName) ? element : child;
	}

	/**
	 * @param {Element} cover - The embed figure.
	 * @returns {HTMLElement|undefined} The widget or its placeholder, excluding caption and a script (saved in the figure by older versions).
	 */
	static #figureContent(cover) {
		return Array.prototype.find.call(cover.children, (c) => !/^(?:figcaption|script)$/i.test(c.nodeName));
	}

	/**
	 * @description Returns the embed element now in a figure as the core selects it: the figure's child
	 * - (a widget script renders the element in a wrapper: `figure > div > iframe` gives the `div`), so size and transform go to one element.
	 * @param {HTMLElement} cover - The embed figure.
	 * @returns {HTMLElement|null}
	 */
	static #figureTarget(cover) {
		const found = this.component(/** @type {HTMLElement} */ (cover.parentElement));
		return found ? /** @type {HTMLElement} */ (Figure.GetContainer(found).target) : null;
	}

	/**
	 * @description Makes a protocol-less URL (`www.x.com/..`, `/www.x.com/..`, `//www.x.com/..`) absolute with `https://`,
	 * - and removes extra slashes after its protocol (`https:////www.x.com/..`: `defaultUrlProtocol` added to a protocol-relative input).
	 * @param {string} url - The URL.
	 * @returns {string}
	 */
	static #toAbsoluteUrl(url) {
		return url.replace(/^(?:(https?):)?\/*/i, (_, protocol) => (protocol?.toLowerCase() || 'https') + '://');
	}

	/**
	 * @param {string} value - A `data-se-origin` value.
	 * @returns {string} The decoded input (the value itself if it is not encoded validly, e.g. written by other software).
	 */
	static #decodeOrigin(value) {
		try {
			return decodeURIComponent(value);
		} catch {
			return value;
		}
	}

	/**
	 * @description Validate a `<script src>` against the configured whitelist for raw embed HTML.
	 * Inline scripts (no `src`) are always rejected.
	 * @param {string} src
	 * @param {Array<RegExp|string>} whitelist
	 * @returns {boolean}
	 */
	static #isAllowedScriptSrc(src, whitelist) {
		if (!src) return false;
		return whitelist.some((p) => (p instanceof RegExp ? this.#testPattern(p, src) : src.startsWith(p)));
	}

	/**
	 * @param {Array<RegExp>} items - Patterns.
	 * @returns {Array<RegExp>} The patterns without empty items and duplicates (compared by string form).
	 */
	static #uniquePatterns(items) {
		const keys = new Set();
		return items.filter((item) => {
			const key = String(item);
			if (!item || keys.has(key)) return false;
			keys.add(key);
			return true;
		});
	}

	/**
	 * @description Adds (`1`) or releases (`-1`) the patterns of one editor in the shared static list,
	 * - so every live editor on the page keeps recognizing its own services, and a destroyed editor's are dropped.
	 * @param {Array<RegExp>} patterns - The editor's unique patterns (see `#uniquePatterns`).
	 * @param {1|-1} delta - Add or release.
	 */
	static #retainPatterns(patterns, delta) {
		const refs = Embed.#patternRefs;
		for (const pattern of patterns) {
			const key = String(pattern);
			const ref = refs.get(key);
			if (delta > 0) {
				if (ref) ref.count++;
				else refs.set(key, { pattern, count: 1 });
			} else if (ref && --ref.count <= 0) {
				refs.delete(key);
			}
		}
		Embed.#urlPatterns = Array.from(refs.values(), (ref) => ref.pattern);
	}

	/** @type {Map<string, {pattern: RegExp, count: number}>} the patterns of the live editors by string form, with how many use each */
	static #patternRefs = new Map();
	/** @type {Array<RegExp>} the patterns of every live editor (recognition by the static `component()` and `retainFormat`; input uses `#ownUrlPatterns`) */
	static #urlPatterns = [];

	#defaultSizeX;
	#defaultSizeY;
	#origin_w;
	#origin_h;
	#resizing;
	#onlyPercentage;
	#nonResizing;

	/** @type {Array<RegExp>} this editor's own services: the whitelist for raw `<iframe>` input */
	#ownUrlPatterns = [];
	/** @type {Array<RegExp>} this editor's own and legacy services, held in the shared list until destroy */
	#recognizedPatterns = [];
	#linkValue = '';
	#align = 'none';
	#element = null;
	#cover = null;
	#container = null;
	#editId = 0;
	#ratio = { w: 0, h: 0 };
	/** @type {WeakMap<HTMLElement, string>} input read from the element of a figure without a usable saved one, by cover (see `#getOrigin`) */
	#readOrigins = new WeakMap();
	/** @type {Map<HTMLElement, {observer: ?ResizeObserver, mutations: ?MutationObserver, target: HTMLElement, scriptTag: ?HTMLElement, size: string, timer: *, start: number, until: number, dirty: boolean, lastSave: number, saveTimer: *, rootKey: *, state: *}>} embeds being rendered, by cover */
	#loadWatches = new Map();

	/**
	 * @constructor
	 * @param {SunEditor.Kernel} kernel - The Kernel instance
	 * @param {EmbedPluginOptions} pluginOptions
	 */
	constructor(kernel, pluginOptions) {
		// plugin basic properties
		super(kernel);
		this.title = this.$.lang.embed;
		this.icon = 'embed';

		// define plugin options
		this.pluginOptions = {
			canResize: pluginOptions.canResize === undefined ? true : pluginOptions.canResize,
			showHeightInput: pluginOptions.showHeightInput === undefined ? true : !!pluginOptions.showHeightInput,
			defaultWidth:
				!pluginOptions.defaultWidth || !numbers.get(pluginOptions.defaultWidth, 0)
					? ''
					: numbers.is(pluginOptions.defaultWidth)
						? pluginOptions.defaultWidth + 'px'
						: pluginOptions.defaultWidth,
			defaultHeight:
				!pluginOptions.defaultHeight || !numbers.get(pluginOptions.defaultHeight, 0)
					? ''
					: numbers.is(pluginOptions.defaultHeight)
						? pluginOptions.defaultHeight + 'px'
						: pluginOptions.defaultHeight,
			percentageOnlySize: !!pluginOptions.percentageOnlySize,
			uploadUrl: typeof pluginOptions.uploadUrl === 'string' ? pluginOptions.uploadUrl : null,
			uploadHeaders: pluginOptions.uploadHeaders || null,
			uploadSizeLimit: numbers.get(pluginOptions.uploadSizeLimit, 0),
			uploadSingleSizeLimit: numbers.get(pluginOptions.uploadSingleSizeLimit, 0),
			iframeTagAttributes: pluginOptions.iframeTagAttributes || null,
			query_youtube: pluginOptions.query_youtube || '',
			query_vimeo: pluginOptions.query_vimeo || '',
			scriptSrcWhitelist: Array.isArray(pluginOptions.scriptSrcWhitelist) ? pluginOptions.scriptSrcWhitelist : [],
			insertBehavior: pluginOptions.insertBehavior,
		};

		// create HTML
		const sizeUnit = this.pluginOptions.percentageOnlySize ? '%' : 'px';
		const modalEl = CreateHTML_modal(this.$, this.pluginOptions);
		const figureControls =
			pluginOptions.controls ||
			(!this.pluginOptions.canResize
				? [['align', 'edit', 'copy', 'remove']]
				: [['resize_auto,75,50', 'align', 'edit', 'revert', 'copy', 'remove']]);

		// show align
		if (!figureControls.some((subArray) => subArray.includes('align')))
			modalEl.figureAlignBtn.style.display = 'none';

		// modules
		this.modal = new Modal(this, this.$, modalEl.html);
		this.figure = new Figure(this, this.$, figureControls, { sizeUnit: sizeUnit });

		// members
		this.fileModalWrapper = modalEl.fileModalWrapper;
		this.embedInput = modalEl.embedInput;
		this.focusElement = this.embedInput;
		this.previewSrc = modalEl.previewSrc;
		this.sizeUnit = sizeUnit;
		this.proportion = null;
		this.inputX = null;
		this.inputY = null;

		this.#defaultSizeX = this.pluginOptions.defaultWidth;
		this.#defaultSizeY = this.pluginOptions.defaultHeight;
		this.#origin_w = this.pluginOptions.defaultWidth === 'auto' ? '' : this.pluginOptions.defaultWidth;
		this.#origin_h = this.pluginOptions.defaultHeight === 'auto' ? '' : this.pluginOptions.defaultHeight;
		this.#resizing = this.pluginOptions.canResize;
		this.#onlyPercentage = this.pluginOptions.percentageOnlySize;
		this.#nonResizing = !this.#resizing || !this.pluginOptions.showHeightInput || this.#onlyPercentage;

		this.query = {
			facebook: {
				pattern: /^(?:https?:)?\/*(?:[a-z0-9-]+\.)?facebook\.com\/(.+)/i,
				action: (url) => {
					url = Embed.#toAbsoluteUrl(url);
					if (/^https?:\/\/(?:[a-z0-9-]+\.)?facebook\.com\/plugins\//i.test(url)) return url;
					return `https://www.facebook.com/plugins/post.php?href=${encodeURIComponent(url)}&show_text=true&width=500`;
				},
				tag: 'iframe',
			},
			twitter: {
				pattern:
					/^(?:https?:)?\/*(?:(?:www\.)?(?:twitter\.com|x\.com)\/(?:[^/?#]+\/)?status\/\d+(?:[/?#]|$)|platform\.twitter\.com\/embed\/Tweet\.html(?:[?#].*)?$)/i,
				action: (url) => {
					url = Embed.#toAbsoluteUrl(url);
					if (/^https?:\/\/platform\.twitter\.com\/embed\//i.test(url)) return url;
					return `https://platform.twitter.com/embed/Tweet.html?url=${encodeURIComponent(url)}`;
				},
				tag: 'iframe',
			},
			instagram: {
				pattern:
					/^(?:https?:)?\/*(?:[a-z0-9-]+\.)?instagram\.com\/(?:p|reels?|tv)\/(?!audio(?:[/?#]|$))([^/?#]+)/i,
				action: (url) => {
					// a post, reel or IGTV shortcode: all are embedded from the post page
					const postId = url.match(this.query.instagram.pattern)[1];
					return `https://www.instagram.com/p/${postId}/embed`;
				},
				tag: 'iframe',
			},
			linkedin: {
				pattern:
					/^(?:https?:)?\/*(?:[a-z0-9-]+\.)?linkedin\.com\/(?:(?:embed\/)?feed\/update\/(urn(?::|%3a)li(?::|%3a)(?:activity|share|ugcpost)(?::|%3a)\d+)|posts\/[^/?#]*?-(activity|share|ugcpost)-(\d+))/i,
				action: (url) => {
					const [, urn, type, id] = url.match(this.query.linkedin.pattern);
					return `https://www.linkedin.com/embed/feed/update/${urn ? decodeURIComponent(urn) : `urn:li:${type}:${id}`}`;
				},
				tag: 'iframe',
			},
			pinterest: {
				pattern: /^(?:https?:)?\/*(?:[a-z0-9-]+\.)?pinterest\.com\/(?:pin\/|ext\/embed\.html\?id=)([^/?#&]+)/i,
				action: (url) => {
					const pinId = url.match(this.query.pinterest.pattern)[1];
					return `https://assets.pinterest.com/ext/embed.html?id=${pinId}`;
				},
				tag: 'iframe',
			},
			spotify: {
				pattern:
					/^(?:https?:)?\/*(?:[a-z0-9-]+\.)?spotify\.com\/(?:embed\/|intl-[a-z-]+\/)?(track|album|playlist|show|episode)\/([^/?#]+)/i,
				action: (url) => {
					const [, type, id] = url.match(this.query.spotify.pattern);
					return `https://open.spotify.com/embed/${type}/${id}`;
				},
				tag: 'iframe',
			},
			codepen: {
				pattern: /^(?:https?:)?\/*(?:[a-z0-9-]+\.)?codepen\.io\/(.+?)\/(?:pen|embed)\/(?:preview\/)?([^/?#]+)/i,
				action: (url) => {
					const [, user, penId] = url.match(this.query.codepen.pattern);
					return `https://codepen.io/${user}/embed/${penId}`;
				},
				tag: 'iframe',
			},
			...pluginOptions.embedQuery,
		};

		const urlPatterns = [];
		for (const key in this.query) {
			urlPatterns.push(this.query[key].pattern);
		}
		this.#ownUrlPatterns = urlPatterns.concat(pluginOptions.urlPatterns || []);
		// recognition only (embeds saved by the older LinkedIn `/posts/` conversion stay selectable / removable)
		this.#recognizedPatterns = Embed.#uniquePatterns(this.#ownUrlPatterns.concat(LEGACY_URL_PATTERNS));
		Embed.#retainPatterns(this.#recognizedPatterns, 1);

		// init
		this.$.eventManager.addEvent(this.embedInput, 'input', this.#OnLinkPreview.bind(this));

		if (this.#resizing) {
			this.proportion = modalEl.proportion;
			this.inputX = modalEl.inputX;
			this.inputY = modalEl.inputY;
			this.inputX.value = this.pluginOptions.defaultWidth;
			this.inputY.value = this.pluginOptions.defaultHeight;

			this.$.eventManager.addEvent(this.inputX, 'keyup', this.#OnInputSize.bind(this, 'x'));
			this.$.eventManager.addEvent(this.inputY, 'keyup', this.#OnInputSize.bind(this, 'y'));
			this.$.eventManager.addEvent(modalEl.revertBtn, 'click', this.#OnClickRevert.bind(this));
		}
	}

	/**
	 * @override
	 * @type {PluginModal['open']}
	 */
	open() {
		this.modal.open();
	}

	/**
	 * @hook Editor.Core
	 * @type {SunEditor.Hook.Core.RetainFormat}
	 */
	retainFormat() {
		return {
			query: 'iframe',
			/** @param {HTMLIFrameElement} element */
			method: (element) => {
				if (!Embed.#checkContentType(element.src)) return;

				const figureInfo = Figure.GetContainer(element);
				if (figureInfo && figureInfo.container && figureInfo.cover) return;

				this.#ready(element, true);
				const line = this.$.format.getLine(element);
				if (line) this.#align = line.style.textAlign || line.style.float;

				this.#fixTagStructure(element);
			},
		};
	}

	/**
	 * @hook Modules.Modal
	 * @type {SunEditor.Hook.Modal.On}
	 */
	modalOn(isUpdate) {
		if (!isUpdate && this.#resizing) {
			this.inputX.value = this.#origin_w = this.#toInputX(this.pluginOptions.defaultWidth);
			this.inputY.value = this.#origin_h =
				this.pluginOptions.defaultHeight === 'auto' ? '' : this.pluginOptions.defaultHeight;
			this.proportion.disabled = true;
		} else if (isUpdate) {
			this.#linkValue = this.previewSrc.textContent = this.embedInput.value = this.#getOrigin();
		}
	}

	/**
	 * @hook Modules.Modal
	 * @type {SunEditor.Hook.Modal.Action}
	 */
	async modalAction() {
		this.#align = /** @type {HTMLInputElement} */ (
			this.modal.form.querySelector('input[name="suneditor_embed_radio"]:checked')
		).value;

		let result = false;
		if (this.#linkValue.length > 0) {
			result = await this.submitSRC(this.#linkValue);
		}

		if (result) _w.setTimeout(this.$.component.select.bind(this.$.component, this.#element, Embed.key), 0);

		return result;
	}

	/**
	 * @hook Modules.Modal
	 * @type {SunEditor.Hook.Modal.Init}
	 */
	modalInit() {
		Modal.OnChangeFile(this.fileModalWrapper, []);
		this.#linkValue = this.previewSrc.textContent = this.embedInput.value = '';

		/** @type {HTMLInputElement} */ (
			this.modal.form.querySelector('input[name="suneditor_embed_radio"][value="none"]')
		).checked = true;
		this.#ratio = { w: 0, h: 0 };

		if (this.#resizing) {
			this.inputX.value =
				this.pluginOptions.defaultWidth === this.#defaultSizeX ? '' : this.pluginOptions.defaultWidth;
			this.inputY.value =
				this.pluginOptions.defaultHeight === this.#defaultSizeY ? '' : this.pluginOptions.defaultHeight;
			this.proportion.checked = false;
			this.proportion.disabled = true;
		}
	}

	/**
	 * @hook Editor.Component
	 * @type {SunEditor.Hook.Component.Select}
	 */
	componentSelect(target) {
		if (target?.isConnected === false) {
			const current = this.#liveElement(target);
			if (current !== target) {
				this.$.component.select(current, Embed.key);
				return;
			}
		}
		this.#ready(target);
	}

	/**
	 * @hook Editor.Component
	 * @type {SunEditor.Hook.Component.Edit}
	 */
	componentEdit() {
		this.modal.open();
	}

	/**
	 * @hook Editor.Component
	 * @type {SunEditor.Hook.Component.Destroy}
	 */
	async componentDestroy(target) {
		let targetEl = target || this.#element;
		if (targetEl === this.#element && targetEl?.isConnected === false) targetEl = this.#liveElement(targetEl);
		if (targetEl?.isConnected === false) return;

		const container = dom.query.getParentElement(targetEl, Figure.is) || targetEl;
		const focusEl = container.previousElementSibling || container.nextElementSibling;
		const emptyDiv = container.parentNode;
		// taken before the event: a widget can replace the element while an async handler runs
		const cover = dom.query.getParentElement(targetEl, 'FIGURE');

		const message = await this.$.eventManager.triggerEvent('onEmbedDeleteBefore', {
			element: targetEl,
			container,
			align: this.#align,
			url: this.#linkValue,
		});
		if (message === false) return;

		// the insert step keeps the last rendered size (undo of the delete restores it)
		if (cover) this.#endLoadWatch(cover);
		dom.utils.removeItem(container);
		this.modalInit();

		if (emptyDiv !== this.$.frameContext.get('wysiwyg')) {
			this.$.nodeTransform.removeAllParents(
				emptyDiv,
				function (current) {
					return current.childNodes.length === 0;
				},
				null,
			);
		}

		// focus
		this.$.focusManager.focusEdge(focusEl);
		this.$.history.push(false);
	}

	/**
	 * @description Finds and processes the URL for embedding by matching it against known service patterns.
	 * @param {string} url - The original URL.
	 * @returns {{origin: string, url: string, tag: string}|null} An object containing the original URL, the processed URL, and the tag type (e.g., `iframe`),
	 * or `null` if no matching pattern is found.
	 */
	findProcessUrl(url) {
		const query = this.query;
		for (const key in query) {
			const service = query[key];
			if (Embed.#testPattern(service.pattern, url)) {
				return {
					origin: url,
					url: service.action(url),
					tag: service.tag,
				};
			}
		}

		return null;
	}

	/**
	 * @description Processes the provided source (URL or embed code) and submits it for embedding.
	 * - It parses the input, triggers any necessary events, and creates or updates the embed component.
	 * @param {string} [src] - The embed source. If not provided, uses the internally stored link value.
	 * @returns {Promise<boolean>} A promise that resolves to `true` on success or `false` on failure.
	 */
	async submitSRC(src) {
		if (!(src ||= this.#linkValue)) return false;

		let embedInfo = null;
		if (EMBED_CODE.test(src)) {
			const embedDOM = new DOMParser().parseFromString(src, 'text/html').body.children;
			if (embedDOM.length === 0) return false;

			// Validate every iframe in the raw HTML against this editor's URL whitelist.
			for (let i = 0; i < embedDOM.length; i++) {
				const node = /** @type {Element} */ (embedDOM[i]);
				if (/^iframe$/i.test(node.nodeName) && !this.#isAllowedUrl(node.getAttribute('src'))) {
					return false;
				}

				if (
					/^blockquote$/i.test(node.nodeName) &&
					!Array.prototype.some.call(node.querySelectorAll('a[href]'), (a) =>
						this.#isAllowedUrl(a.getAttribute('href')),
					)
				) {
					return false;
				}

				const nested = node.querySelectorAll?.('iframe');
				if (nested) {
					for (let j = 0; j < nested.length; j++) {
						if (!this.#isAllowedUrl(nested[j].getAttribute('src'))) return false;
					}
				}
			}

			embedInfo = { children: embedDOM, ...this.#getInfo(), process: null };
		} else {
			const processUrl = this.findProcessUrl(src) || this.#keepCurrentUrl(src);
			if (!processUrl) return false;

			embedInfo = {
				...this.#getInfo(),
				url: processUrl.url,
				process: processUrl,
			};
		}

		// A hook can keep the handler after the modal closes. An edit belongs to the
		// submitted figure, even if its widget replaces the original element.
		const rootKey = this.$.frameContext.get('key');
		const edit = embedInfo.isUpdate
			? {
					id: ++this.#editId,
					element: embedInfo.element,
					cover: this.#cover,
					container: this.#container,
					origin: this.#getOrigin(),
				}
			: null;
		let applied;
		const handler = (newInfos) => {
			if (applied !== undefined) return;
			const infos = newInfos || embedInfo;
			applied = this.#create(
				src,
				infos.process,
				infos.url,
				infos.children,
				infos.inputWidth,
				infos.inputHeight,
				infos.align,
				rootKey,
				edit,
			);
		};

		const result = await this.$.eventManager.triggerEvent('onEmbedInputBefore', {
			...embedInfo,
			handler,
		});

		if (result === false) {
			applied = false;
			return false;
		}
		if (result !== null && typeof result === 'object') handler(result);

		if (result === true || result === NO_EVENT) handler(null);

		return applied !== false;
	}

	/**
	 * @description Prepares the component for selection.
	 * - Ensures that the controller is properly positioned and initialized.
	 * - Prevents duplicate event handling if the component is already selected.
	 * @param {HTMLElement} target - The selected element.
	 * @param {boolean} [infoOnly=false] - If `true`, only retrieves information without opening the controller.
	 */
	#ready(target, infoOnly = false) {
		if (!target) return;
		const figureInfo = this.figure.open(target, {
			nonResizing: this.#nonResizing,
			nonSizeInfo: false,
			nonBorder: false,
			figureTarget: false,
			infoOnly,
			nonDragHandle: false,
		});

		this.#element = target;
		this.#cover = figureInfo.cover;
		this.#container = figureInfo.container;
		this._caption = figureInfo.caption;
		this.#align = figureInfo.align;

		this.#getOrigin();

		target.style.float = '';

		this.#origin_w = String(figureInfo.originWidth || figureInfo.w || '');
		this.#origin_h = String(figureInfo.originHeight || figureInfo.h || '');

		/** @type {HTMLInputElement} */
		const activeAlign =
			this.modal.form.querySelector('input[name="suneditor_embed_radio"][value="' + this.#align + '"]') ||
			this.modal.form.querySelector('input[name="suneditor_embed_radio"][value="none"]');
		activeAlign.checked = true;

		if (!this.#resizing) return;

		const percentageRotation = this.#onlyPercentage && this.figure.isVertical;
		const { dw, dh } = this.figure.getSize(target);
		this.inputX.value = this.#toInputX(dw);

		if (this.#onlyPercentage) this.#origin_w = this.inputX.value || '100';
		this.inputY.value = dh === 'auto' ? '' : dh;

		this.proportion.checked = true;
		this.inputX.disabled = percentageRotation ? true : false;
		this.inputY.disabled = percentageRotation ? true : false;
		this.proportion.disabled = percentageRotation ? true : false;

		this.#ratio = this.proportion.checked
			? figureInfo.ratio
			: {
					w: 0,
					h: 0,
				};
	}

	/**
	 * @description Creates an `IFRAME` element for embedding external content.
	 * @returns {HTMLIFrameElement} The created `IFRAME` element.
	 */
	#createIframeTag() {
		/** @type {HTMLIFrameElement} */
		const iframeTag = dom.utils.createElement('IFRAME');
		this.#setIframeAttrs(iframeTag);
		return iframeTag;
	}

	/**
	 * @description Creates an embed component (`IFRAME` or `BLOCKQUOTE`) and inserts it into the editor.
	 * @param {string} originSrc - The origin input source.
	 * @param {SunEditor.EventParams.ProcessInfo} process - Processed embed information.
	 * @param {string} src - The source URL.
	 * @param {Node[]} children - The embed elements.
	 * @param {string} width - The width of the embed component.
	 * @param {string} height - The height of the embed component.
	 * @param {string} align - The alignment of the embed component.
	 * @param {*} rootKey - The submitting frame.
	 * @param {?{id: number, element: HTMLElement, cover: HTMLElement, container: HTMLElement, origin: string}} edit - The submitted edit target (`origin`: its input before the edit).
	 * @returns {boolean} Whether the embed was applied.
	 */
	#create(originSrc, process, src, children, width, height, align, rootKey, edit) {
		if (edit && edit.id !== this.#editId) return false;
		const frame = this.$.frameContext;
		if (frame.get('key') !== rootKey || frame.get('isReadOnly')) return false;
		width ||= this.#defaultSizeX;
		height ||= this.#defaultSizeY;
		const origin = encodeURIComponent(originSrc);
		let oFrame = null;
		let cover = null;
		let container = null;
		let scriptTag = null;

		// A deferred edit applies to its own figure. Another embed may be selected by then: it keeps the plugin and figure state.
		const isCurrent = !edit || edit.cover === this.#cover;

		/** update */
		if (edit) {
			({ cover, container } = edit);
			if (!cover || cover.isConnected === false || (cover.isConnected && !frame.get('wysiwyg').contains(cover)))
				return false;
			oFrame = /** @type {*} */ (this.#liveElement(edit.element, cover));
			if (!oFrame || oFrame.isConnected === false || cover.contains?.(oFrame) === false) return false;

			const root = Embed.#coverChild(oFrame);
			const wrapped = root !== oFrame;
			let replacement = null;
			const changeUrl = process && (wrapped || oFrame.src !== src);
			if (!process) {
				if (originSrc !== edit.origin) {
					const raw = this.#createRawEmbed(children);
					if (!raw) return false;
					replacement = raw.oFrame;
					scriptTag = raw.scriptTag;
				}
			} else if (changeUrl && (wrapped || !dom.check.isIFrame(oFrame))) {
				replacement = this.#createIframeTag();
				replacement.src = src;
			}

			if (
				this.$.frameOptions.get('charCounter_max') &&
				this.$.frameOptions.get('charCounter_type') === 'byte-html'
			) {
				const draft = /** @type {HTMLElement} */ (container.cloneNode(true));
				const draftCover = draft.querySelector('figure');
				const content = Embed.#figureContent(draftCover);
				const next = replacement ? /** @type {HTMLElement} */ (replacement.cloneNode(true)) : content;
				if (replacement) content.replaceWith(next);
				else if (changeUrl) next.setAttribute('src', src);
				this.#formatEmbed(next, draftCover, origin, width, height, align, true);
				if (!this.$.char.check(draft, container)) {
					this.#reopenFigureInfo(isCurrent ? oFrame : this.#element);
					return false;
				}
			} else if (replacement && !this.$.char.check(replacement, root)) return false;

			if (!replacement && !changeUrl) this.#flushLoadSave(cover);
			else {
				this.#endLoadWatch(cover);
				if (replacement) {
					root.replaceWith(replacement);
					oFrame = replacement;
				} else {
					oFrame.src = src;
				}
			}
		} else {
			/** create */
			if (process) {
				oFrame = this.#createIframeTag();
				oFrame.src = src;
				const figure = Figure.CreateContainer(oFrame, 'se-embed-container');
				cover = figure.cover;
				container = figure.container;
			} else {
				const raw = this.#createRawEmbed(children);
				if (!raw) return false;
				({ container, cover, oFrame, scriptTag } = raw);
			}
		}

		/** rendering */
		this.#formatEmbed(oFrame, cover, origin, width, height, align, !!edit);
		if (isCurrent) {
			this.#element = oFrame;
			this.#cover = cover;
			this.#container = container;
		} else {
			this.#reopenFigureInfo(this.#element);
		}

		if (!edit) {
			const inserted = this.$.component.insert(container, {
				skipHistory: true,
				scrollTo: false,
				insertBehavior: this.pluginOptions.insertBehavior,
			});
			if (inserted === null) return false;

			if (!this.$.options.get('componentInsertBehavior')) {
				const line = this.$.format.addLine(container, null);
				if (line) this.$.selection.setRange(line, 0, line, 0);
			}
		}

		const prevState = this.#historyState(rootKey);
		this.$.history.push(false);

		const state = this.#historyState(rootKey);

		if (scriptTag || /^blockquote$/i.test(oFrame.nodeName) || this.#loadWatches.has(cover)) {
			this.#watchLoad(cover, scriptTag, rootKey, state !== prevState ? state : null);
		}

		if (edit && this.$.component.currentTarget?.isConnected === false) this.#refreshSelection(cover);

		return true;
	}

	/**
	 * @param {HTMLElement} oFrame - The embed element.
	 * @param {HTMLElement} cover - Its figure.
	 * @param {string} origin - Encoded original input.
	 * @param {string} width - Submitted width.
	 * @param {string} height - Submitted height.
	 * @param {string} align - Submitted alignment.
	 * @param {boolean} isUpdate - Whether this is an edit.
	 */
	#formatEmbed(oFrame, cover, origin, width, height, align, isUpdate) {
		this.figure.open(oFrame, {
			nonResizing: this.#nonResizing,
			nonSizeInfo: false,
			nonBorder: false,
			figureTarget: false,
			infoOnly: true,
			nonDragHandle: false,
		});

		const size = this.figure.getSize(oFrame);
		const inputUpdate = size.w !== width || size.h !== height;
		const changeSize = !isUpdate || inputUpdate;

		// set size
		if (changeSize) {
			this.#applySize(width, height);
		}

		// align
		this.figure.setAlign(oFrame, align);

		// Keep raw markup out of serialized attribute values during HTML cleaning.
		cover.setAttribute('data-se-origin', origin);
		this.#readOrigins.delete(cover);
		if (isUpdate && (!this.#resizing || !changeSize || !this.figure.isVertical)) {
			this.figure.setTransform(oFrame, width, height, 0);
		}
	}

	/**
	 * @description Builds the embed element from raw embed code (`<iframe>`, `<blockquote>`), cleaned by the editor's HTML filter.
	 * - A `<script src>` in the code is kept only if it is in `scriptSrcWhitelist`.
	 * @param {Node[]} children - The parsed embed code elements.
	 * @returns {{container: HTMLElement, cover: HTMLElement, oFrame: HTMLElement, scriptTag: HTMLElement|null}|null} `null` if the code has no embed element.
	 */
	#createRawEmbed(children) {
		let scriptTag = null;
		const embedTarget = children[0];
		const scriptWhitelist = this.pluginOptions.scriptSrcWhitelist;
		for (const chd of Array.from(children)) {
			if (!/^script$/i.test(chd.nodeName)) continue;
			const scriptSrc = /** @type {Element} */ (chd).getAttribute('src') || '';
			if (!Embed.#isAllowedScriptSrc(scriptSrc, scriptWhitelist)) continue;
			scriptTag = dom.utils.createElement('script', { src: scriptSrc, async: 'true' }, null);
		}

		if (!/^(?:iframe|blockquote)$/i.test(embedTarget?.nodeName)) return null;

		const raw = Figure.CreateContainer(embedTarget, 'se-embed-container');
		const container = /** @type {HTMLElement} */ (
			new DOMParser().parseFromString(this.$.html.clean(raw.container.outerHTML), 'text/html').body
				.firstElementChild
		);
		const cover = container?.querySelector('figure');
		const oFrame = /** @type {HTMLElement} */ (cover?.firstElementChild);
		if (!/^(?:iframe|blockquote)$/i.test(oFrame?.nodeName)) return null;

		return { container, cover, oFrame, scriptTag };
	}

	/**
	 * @description Watches the size of an embed while it loads (a script replaces the blockquote with a widget and resizes it).
	 * - When it changes while the embed is selected, the embed is selected again so the selection frame and controller fit its new size.
	 * - While the insert (or edit) is still the latest history state of its root, that state is saved again with the rendered embed,
	 * - so undo/redo to it restores the widget, not the unrendered code (its script does not run again):
	 * - when the widget replaces its element, and on each later resize (at most once per `LOAD_SAVE_INTERVAL` ms, the last one always).
	 * - The watch waits for its script to load (or fail), then ends if it does not render within `LOAD_WATCH_RENDER` ms
	 * - (of insert, without a script), `LOAD_WATCH_SETTLE` ms after its last change (a change never shortens the wait),
	 * - `LOAD_WATCH_MAX` ms after it started, when the embed is removed, or on destroy.
	 * @param {HTMLElement} cover - The embed figure.
	 * @param {?HTMLElement} scriptTag - The script of the embed code, if any.
	 * @param {*} rootKey - The key of the root frame of the embed.
	 * @param {?Object} state - The history state of the insert/edit (`null`: not to be saved again).
	 */
	#watchLoad(cover, scriptTag, rootKey, state) {
		const current = this.#loadWatches.get(cover);
		if (current) {
			if (state) current.state = state;
			return;
		}

		// A widget can replace its placeholder before the first resize, or at exactly
		// the same size. Observe only the direct children of this loading figure.
		const view = cover.ownerDocument.defaultView;
		const resize = () => {
			if (this.#loadWatches.get(cover) === watch) this.#OnLoadResize(cover);
		};
		const observer = view?.ResizeObserver ? new view.ResizeObserver(resize) : null;
		const mutations = view?.MutationObserver ? new view.MutationObserver(resize) : null;
		const target = Embed.#figureContent(cover);
		const watch = {
			observer,
			mutations,
			target,
			scriptTag,
			size: null,
			timer: null,
			start: Date.now(),
			until: 0,
			dirty: false,
			lastSave: 0,
			saveTimer: null,
			rootKey,
			state,
		};
		this.#loadWatches.set(cover, watch);
		observer?.observe(cover);
		mutations?.observe(cover, { childList: true });
		// a script is awaited (up to LOAD_WATCH_MAX): the render wait starts when it loads
		this.#armLoadWatch(cover, scriptTag ? LOAD_WATCH_MAX : LOAD_WATCH_RENDER);

		if (scriptTag) {
			const finish = (failed) => {
				if (this.#loadWatches.get(cover)?.scriptTag !== scriptTag) return;
				this.#removeScript(scriptTag);
				watch.scriptTag = null;
				if (watch.dirty && cover.isConnected) this.#saveRendered(watch);
				if (failed) this.#endLoadWatch(cover);
				// loaded but not rendered yet (a render removes the script first): the render wait starts now
				else this.#armLoadWatch(cover, LOAD_WATCH_RENDER);
			};
			scriptTag.onload = () => finish(false);
			scriptTag.onerror = () => finish(true);

			// Outside the content, head and body (a widget script renders every embed of its document): no history state,
			// `getContents` (also `iframe_fullPage`, which copies the head), code view or char count holds it while it loads.
			cover.ownerDocument.documentElement.appendChild(scriptTag);
		}
	}

	/** @param {HTMLElement} scriptTag - The finished or superseded loading script. */
	#removeScript(scriptTag) {
		scriptTag.onload = scriptTag.onerror = null;
		dom.utils.removeItem(scriptTag);
	}

	/**
	 * @description (Re)starts the time after which the watch of an embed ends (never past `LOAD_WATCH_MAX` from its start).
	 * @param {HTMLElement} cover - The embed figure.
	 * @param {number} time - Milliseconds.
	 * @param {boolean} [extendOnly=false] - Keep the current end if it is later (a size change must not cut a script or render wait short).
	 */
	#armLoadWatch(cover, time, extendOnly = false) {
		const watch = this.#loadWatches.get(cover);
		if (!watch) return;
		const now = Date.now();
		const until = Math.min(now + time, watch.start + LOAD_WATCH_MAX);
		if (extendOnly && until <= watch.until) return;
		_w.clearTimeout(watch.timer);
		watch.until = until;
		watch.timer = _w.setTimeout(() => this.#endLoadWatch(cover), Math.max(0, until - now));
	}

	/**
	 * @description Ends the watch of an embed (timeout, script failure, its removal or replacement), after saving a pending resize (see `#throttleSave`).
	 * @param {HTMLElement} cover - The embed figure.
	 */
	#endLoadWatch(cover) {
		const watch = this.#loadWatches.get(cover);
		if (!watch) return;
		this.#unwatchLoad(cover);
		if (watch.dirty && cover.isConnected) this.#saveRendered(watch);
	}

	/**
	 * @description Saves a pending resize of a watched embed now (before a size edit records a new step for it).
	 * @param {HTMLElement} cover - The embed figure.
	 */
	#flushLoadSave(cover) {
		const watch = this.#loadWatches.get(cover);
		if (watch?.dirty && cover.isConnected) this.#saveRendered(watch);
	}

	/**
	 * @description Saves a resize of a watched embed at once, or at the end of `LOAD_SAVE_INTERVAL` after the last save.
	 * @param {HTMLElement} cover - The embed figure.
	 * @param {Object} watch - Its watch.
	 */
	#throttleSave(cover, watch) {
		const wait = watch.lastSave + LOAD_SAVE_INTERVAL - Date.now();
		if (wait <= 0) {
			this.#saveRendered(watch);
			return;
		}
		watch.dirty = true;
		watch.saveTimer ||= _w.setTimeout(() => {
			watch.saveTimer = null;
			if (this.#loadWatches.get(cover) === watch) this.#flushLoadSave(cover);
		}, wait);
	}

	/**
	 * @description Ends the watch of one embed, or of all embeds.
	 * @param {HTMLElement} [cover] - The embed figure (all if omitted).
	 */
	#unwatchLoad(cover) {
		if (!cover) {
			for (const key of this.#loadWatches.keys()) this.#unwatchLoad(key);
			return;
		}
		const watch = this.#loadWatches.get(cover);
		if (!watch) return;
		this.#loadWatches.delete(cover);
		watch.observer?.disconnect();
		watch.mutations?.disconnect();
		_w.clearTimeout(watch.timer);
		_w.clearTimeout(watch.saveTimer);
		watch.saveTimer = null;
		if (watch.scriptTag) {
			this.#removeScript(watch.scriptTag);
			watch.scriptTag = null;
		}
	}

	/**
	 * @description Resize of a watched embed: saves the rendered embed into its history state (see `#watchLoad`),
	 * - and re-selects it if it is selected (not on hover), with its current element
	 * - (the one the script rendered, as the blockquote may have been replaced).
	 * @param {HTMLElement} cover - The embed figure.
	 */
	#OnLoadResize(cover) {
		const watch = this.#loadWatches.get(cover);
		if (!watch) return;
		if (!cover.isConnected) {
			this.#unwatchLoad(cover);
			return;
		}

		const content = Embed.#figureContent(cover);
		if (!content) return;
		const replaced = content !== watch.target;
		const size = cover.offsetWidth + ',' + cover.offsetHeight;
		const previous = watch.size;
		watch.target = content;
		watch.size = size;
		if (!replaced && (previous === null || previous === size)) return;
		if (replaced) {
			if (watch.scriptTag) {
				this.#removeScript(watch.scriptTag);
				watch.scriptTag = null;
			}
			// rendered: from now on each change waits for the next
			this.#armLoadWatch(cover, LOAD_WATCH_SETTLE);
			this.#saveRendered(watch);
		} else {
			this.#armLoadWatch(cover, LOAD_WATCH_SETTLE, true);
			this.#throttleSave(cover, watch);
		}
		this.#refreshSelection(cover);
	}

	/**
	 * @description Saves the embed into the history state of its insert or most recent edit, while it is still the latest state of its root.
	 * @param {{rootKey: *, state: ?Object, dirty: boolean, lastSave: number, saveTimer: *}} watch - The watch.
	 */
	#saveRendered(watch) {
		watch.dirty = false;
		_w.clearTimeout(watch.saveTimer);
		watch.saveTimer = null;
		watch.lastSave = Date.now();
		if (watch.state && this.#historyState(watch.rootKey) === watch.state) this.$.history.overwrite(watch.rootKey);
	}

	/** @param {HTMLElement} cover - The updated figure, re-selected only if still active. */
	#refreshSelection(cover) {
		const component = this.$.component;
		if (!component.isSelected || component.currentInfo?.cover !== cover) return;
		if (this.$.ui.opendModal || this.figure._resizing) return;

		if (component.isHoverSelected) {
			component.deselect();
			return;
		}

		const target = Embed.#figureTarget(cover);
		if (target) component.select(target, Embed.key);
	}

	/**
	 * @description Returns the current history state of a root frame (compared by identity: a new state is a new object).
	 * @param {*} rootKey - The key of the root frame.
	 * @returns {?Object}
	 */
	#historyState(rootKey) {
		const root = this.$.history.getRootStack()[rootKey];
		return root?.value[root.index] || null;
	}

	/**
	 * @internal
	 * @description Ends the size watches of loading embeds and releases this editor's services from the shared list (called by the plugin manager on destroy).
	 */
	_destroy() {
		this.#editId++;
		this.#unwatchLoad();
		Embed.#retainPatterns(this.#recognizedPatterns, -1);
		this.#recognizedPatterns = [];
	}

	/**
	 * @description Updates an existing embed component within the editor.
	 * @param {HTMLIFrameElement} oFrame - The existing embed element to be updated.
	 */
	#fixTagStructure(oFrame) {
		if (!oFrame) return;

		this.#setIframeAttrs(oFrame);

		const prevFrame = oFrame;
		oFrame = /** @type {HTMLIFrameElement} */ (oFrame.cloneNode(true));
		const figure = Figure.CreateContainer(oFrame, 'se-embed-container');
		const container = figure.container;

		// size
		this.figure.open(oFrame, {
			nonResizing: this.#nonResizing,
			nonSizeInfo: false,
			nonBorder: false,
			figureTarget: false,
			infoOnly: true,
			nonDragHandle: false,
		});
		const size = (oFrame.getAttribute('data-se-size') || ',').split(',');

		const width = size[0] || prevFrame.width || '';
		const height = size[1] || prevFrame.height || '';
		this.#applySize(width, height);

		// align
		const format = this.$.format.getLine(prevFrame);
		if (format) this.#align = format.style.textAlign || format.style.float;
		this.figure.setAlign(oFrame, this.#align);

		this.figure.retainFigureFormat(container, this.#element, null, null);

		return oFrame;
	}

	/**
	 * @description Applies width and height to the embed component.
	 * @param {string|number} w - The width to apply.
	 * @param {string|number} h - The height to apply.
	 */
	#applySize(w, h) {
		w ||= this.inputX?.value || this.pluginOptions.defaultWidth;
		h ||= this.inputY?.value || this.pluginOptions.defaultHeight;

		if (this.#onlyPercentage) {
			if (!w) w = '100%';
			else if (!/%$/.test(w + '')) w += '%';
		}
		this.figure.setSize(w, h);
	}

	/**
	 * @description Retrieves embed component size and alignment information.
	 * @returns {{inputWidth: string, inputHeight: string, align: string, isUpdate: boolean, element: HTMLElement}} An object containing
	 * - inputWidth : The width of the embed component.
	 * - inputHeight : The height of the embed component.
	 * - align : The alignment of the embed component.
	 * - isUpdate : Whether the component is being updated.
	 * - element : The target element.
	 */
	#getInfo() {
		return {
			inputWidth: this.inputX?.value || '',
			inputHeight: this.inputY?.value || '',
			align: this.#align,
			isUpdate: this.modal.isUpdate,
			element: this.#element,
		};
	}

	/**
	 * @description Sets default attributes for an `IFRAME` element.
	 * @param {HTMLIFrameElement} element - The `IFRAME` element to modify.
	 */
	#setIframeAttrs(element) {
		element.frameBorder = '0';
		element.allowFullscreen = true;

		const attrs = this.pluginOptions.iframeTagAttributes;
		if (!attrs) return;

		for (const key in attrs) {
			element.setAttribute(key, attrs[key]);
		}
	}

	/**
	 * @description Checks a raw `<iframe src>` (or embed blockquote link) against this editor's whitelist.
	 * - Only an absolute or protocol-relative URL is accepted (a relative path would load from the editor's own site).
	 * @param {?string} src - The `src` attribute value.
	 * @returns {boolean}
	 */
	#isAllowedUrl(src) {
		src = (src || '').trim();
		return /^(?:https?:)?\/\//i.test(src) && Embed.#checkContentType(src, this.#ownUrlPatterns);
	}

	/**
	 * @description Returns the element, or if a script replaced it (a rendered widget) the embed element now in its figure.
	 * @param {HTMLElement} element - The embed element (of `cover`).
	 * @param {?HTMLElement} [cover] - Its figure (default: the current one).
	 * @returns {HTMLElement}
	 */
	#liveElement(element, cover = this.#cover) {
		if (element?.isConnected || !cover?.isConnected) return element;
		return Embed.#figureTarget(cover) || element;
	}

	/**
	 * @description Points the figure module back at an embed after it was opened on another one (info only: no controller).
	 * @param {?HTMLElement} element - The embed element.
	 */
	#reopenFigureInfo(element) {
		if (element?.isConnected) this.figure.open(element, { infoOnly: true, nonResizing: this.#nonResizing });
	}

	/**
	 * @description Returns the input of the current embed, as its edit input shows it: the saved original input (`data-se-origin`),
	 * - or if there is none (or only a link, saved for blockquote code by older versions) the code / URL of its element.
	 * - Read only: the figure gets the input when an edit is submitted (selecting or hovering it must not change the content).
	 * - A code read from the element is kept for its figure, so it stays the same after a script renders the element into a widget.
	 * @returns {string}
	 */
	#getOrigin() {
		const cover = this.#cover;
		if (!cover) return '';
		const read = this.#readOrigins.get(cover);
		if (read !== undefined) return read;

		const saved = Embed.#decodeOrigin(cover.getAttribute('data-se-origin') || '');
		const target = this.#element;
		const isQuote = /^blockquote$/i.test(target?.nodeName);
		if (saved && (!isQuote || saved.startsWith('<'))) return saved;

		const origin = isQuote
			? Embed.#hasEmbedLink(target) && target.outerHTML
			: Embed.#checkContentType(target?.getAttribute?.('src')) && target.getAttribute('src');
		if (!origin) return saved;
		this.#readOrigins.set(cover, origin);
		return origin;
	}

	/**
	 * @description On edit, an unchanged input of an embed that is recognized but whose URL is not accepted as input
	 * - (e.g. an iframe saved by an older conversion) keeps the element's source, so its size and alignment can still be changed.
	 * @param {string} src - The submitted input.
	 * @returns {{origin: string, url: string, tag: string}|null}
	 */
	#keepCurrentUrl(src) {
		if (!this.modal.isUpdate || !dom.check.isIFrame(this.#element)) return null;
		if (src !== this.#getOrigin()) return null;
		const url = /** @type {HTMLIFrameElement} */ (this.#element).src;
		return Embed.#checkContentType(url) ? { origin: src, url, tag: 'iframe' } : null;
	}

	/**
	 * @description Converts a size to the width input value. In `percentageOnlySize` mode the input is a 1-100 number, so only a percentage is kept (without `%`).
	 * @param {string} w - Width value
	 * @returns {string}
	 */
	#toInputX(w) {
		if (!w || w === 'auto') return '';
		if (this.#onlyPercentage) return /%$/.test(w) ? String(numbers.get(w, 2)) : '';
		return w;
	}

	/**
	 * @description Handles link preview input changes.
	 * @param {InputEvent} e - Event object
	 */
	#OnLinkPreview(e) {
		/** @type {HTMLInputElement} */
		const eventTarget = dom.query.getEventTarget(e);
		const value = eventTarget.value.trim();
		if (EMBED_CODE.test(value)) {
			this.#linkValue = value;
			this.previewSrc.textContent = /^<iframe/i.test(value) ? '<IFrame :src=".."></IFrame>' : value;
		} else {
			this.#linkValue = this.previewSrc.textContent = !value
				? ''
				: this.$.options.get('defaultUrlProtocol') && !value.includes('://') && value.indexOf('#') !== 0
					? this.$.options.get('defaultUrlProtocol') + value
					: !value.includes('://')
						? '/' + value
						: value;
		}
	}

	#OnClickRevert() {
		if (this.#onlyPercentage) {
			this.inputX.value = Number(this.#origin_w) > 100 ? '100' : this.#origin_w;
		} else {
			this.inputX.value = this.#origin_w;
			this.inputY.value = this.#origin_h;
		}
	}

	/**
	 * @param {"x"|"y"} xy - x or y
	 * @param {KeyboardEvent} e - Event object
	 */
	#OnInputSize(xy, e) {
		if (keyCodeMap.isSpace(e.code)) {
			e.preventDefault();
			return;
		}

		/** @type {HTMLInputElement} */
		const eventTarget = dom.query.getEventTarget(e);

		if (xy === 'x' && this.#onlyPercentage && Number(eventTarget.value) > 100) {
			eventTarget.value = '100';
		} else if (this.proportion.checked) {
			const ratioSize = Figure.CalcRatio(this.inputX.value, this.inputY.value, this.sizeUnit, this.#ratio);
			if (xy === 'x') {
				this.inputY.value = String(ratioSize.h);
			} else {
				this.inputX.value = String(ratioSize.w);
			}
		}
	}
}

/**
 * @param {SunEditor.Deps} $ Kernel deps
 * @param {*} pluginOptions
 * @returns {{
 * html: HTMLElement,
 * figureAlignBtn: HTMLButtonElement,
 * fileModalWrapper: HTMLElement,
 * embedInput: HTMLInputElement,
 * previewSrc: HTMLElement,
 * proportion: HTMLInputElement,
 * inputX: HTMLInputElement,
 * inputY: HTMLInputElement,
 * revertBtn: HTMLButtonElement
 * }}
 */
function CreateHTML_modal({ lang, icons }, pluginOptions) {
	let html = /*html*/ `
	<form method="post" enctype="multipart/form-data">
		<div class="se-modal-header">
			<button type="button" data-command="close" class="se-btn se-close-btn" title="${lang.close}" aria-label="${lang.close}">
			${icons.cancel}
			</button>
			<span class="se-modal-title">${lang.embed_modal_title}</span>
		</div>
		<div class="se-modal-body">
			<div class='se-modal-form'>
				<label>${lang.embed_modal_source}</label>
				<input class='se-input-form se-input-url' type='text' data-focus />
				<pre class='se-link-preview'></pre>
			</div>`;
	if (pluginOptions.canResize) {
		const onlyPercentage = pluginOptions.percentageOnlySize;
		const onlyPercentDisplay = onlyPercentage ? ' style="display: none !important;"' : '';
		const heightDisplay = !pluginOptions.showHeightInput ? ' style="display: none !important;"' : '';
		const ratioDisplay = !pluginOptions.showRatioOption ? ' style="display: none !important;"' : '';
		const onlyWidthDisplay =
			!onlyPercentage && !pluginOptions.showHeightInput && !pluginOptions.showRatioOption
				? ' style="display: none !important;"'
				: '';
		html += /*html*/ `
			<div class="se-modal-form">
				<div class="se-modal-size-text">
					<label class="size-w">${lang.width}</label>
					<label class="se-modal-size-x">&nbsp;</label>
					<label class="size-h"${heightDisplay}>${lang.height}</label>
					<label class="size-h"${ratioDisplay}>(${lang.ratio})</label>
				</div>
				<input class="se-input-control _se_size_x" placeholder="auto"${onlyPercentage ? ' type="number" min="1"' : 'type="text"'}${onlyPercentage ? ' max="100"' : ''}/>
				<label class="se-modal-size-x"${onlyWidthDisplay}>${onlyPercentage ? '%' : 'x'}</label>
				<input class="se-input-control _se_size_y" placeholder="auto"
				${onlyPercentage ? ' type="number" min="1"' : 'type="text"'}${onlyPercentage ? ' max="100"' : ''}${heightDisplay}/>
				<button type="button" title="${lang.revert}" aria-label="${lang.revert}" class="se-btn se-modal-btn-revert">${icons.revert}</button>
			</div>
			<div class="se-modal-form se-modal-form-footer"${onlyPercentDisplay}${onlyWidthDisplay}>
				<label>
					<input type="checkbox" class="se-modal-btn-check _se_check_proportion" />&nbsp;
					<span>${lang.proportion}</span>
				</label>
			</div>`;
	}

	html += /*html*/ `
		</div>
		<div class="se-modal-footer">
			<div class="se-figure-align">
				<label><input type="radio" name="suneditor_embed_radio" class="se-modal-btn-radio" value="none" checked>${lang.basic}</label>
				<label><input type="radio" name="suneditor_embed_radio" class="se-modal-btn-radio" value="left">${lang.left}</label>
				<label><input type="radio" name="suneditor_embed_radio" class="se-modal-btn-radio" value="center">${lang.center}</label>
				<label><input type="radio" name="suneditor_embed_radio" class="se-modal-btn-radio" value="right">${lang.right}</label>
			</div>
			<button type="submit" class="se-btn-primary" title="${lang.submitButton}" aria-label="${lang.submitButton}"><span>${lang.submitButton}</span></button>
		</div>
	</form>`;

	const content = dom.utils.createElement('DIV', { class: 'se-modal-content' }, html);

	return {
		html: content,
		figureAlignBtn: content.querySelector('.se-figure-align'),
		fileModalWrapper: content.querySelector('.se-flex-input-wrapper'),
		embedInput: content.querySelector('.se-input-url'),
		previewSrc: content.querySelector('.se-link-preview'),
		proportion: content.querySelector('._se_check_proportion'),
		inputX: content.querySelector('._se_size_x'),
		inputY: content.querySelector('._se_size_y'),
		revertBtn: content.querySelector('.se-modal-btn-revert'),
	};
}

export default Embed;
