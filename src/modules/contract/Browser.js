import { dom, converter, keyCodeMap } from '../../helper';
import { _w } from '../../helper/env';
import ApiManager from '../manager/ApiManager';

/**
 * Browser file item structure
 * @typedef {Object} BrowserFile
 * @property {string} [src=""] - Source url
 * @property {string} [name=""] - File name | Folder name
 * @property {string} [thumbnail] - Thumbnail url
 * @property {string} [alt] - Image alt
 * @property {Array<string>|string} [tag] - Tag name list
 * @property {string} [type] - Type (image, video, audio, etc.)
 * @property {string} [frame] - Frame name (iframe, video, etc.)
 * @property {boolean} [default] - Whether this folder is the default selection.
 * @property {Object<string, *>} [meta] - Metadata
 * @property {BrowserFile | string} [_data] - Internal: The folder's contents or an API URL (⚠️ DO NOT USE directly)
 */

/**
 * @typedef BrowserParams
 * @property {string} title - File browser window title. Required. Can be overridden in browser.
 * @property {string} [className] - Class name of the file browser. Optional. Default: ''.
 * @property {Object<string, *>|Array<*>} [data] - direct data without server calls
 * @property {string} [url] - File server url. Required. Can be overridden in browser.
 * - The server returns `{ "result": BrowserFile[] | folders, "nullMessage"?: string }`.
 * - `nullMessage`: HTML shown when `result` is empty or missing (also for `searchUrl` and folder URL responses).
 *   It is inserted as HTML: escape any server data in it.
 * @property {Object<string, string>} [headers] - File server http header. Required. Can be overridden in browser.
 * @property {(target: Node) => void} selectorHandler - Function that actions when an item is clicked. Required. Can be overridden in browser.
 * @property {boolean} [useSearch] - Whether to use the search function. Optional. Default: `true`.
 * @property {string} [searchUrl] - File server search url. Optional. Can be overridden in browser.
 * - Requested as `searchUrl + '?keyword=' + keyword`. The server must return:
 * ```js
 * {
 *   "result": [
 *     {
 *       "src": "https://example.com/file.jpg",
 *       "name": "file.jpg",
 *       "thumbnail": "https://example.com/file_thumb.jpg",
 *       "tag": ["photo"]
 *     }
 *   ]
 * }
 * ```
 * - The results are shown as-is. A non-array `result` is an empty result.
 * - Without `searchInFolder`, the results come from every folder, under the "Search results" item at the top of the folder list.
 *   A folder clicked during the search is shown whole; the "Search results" item shows the results again.
 * @property {boolean} [searchInFolder] - Whether a `searchUrl` search covers only the selected folder. Optional. Default: `false`.
 * - The folder's path is sent as `folder`: `searchUrl?keyword=cat&folder=photos%2F2024`.
 *   The path is the folder's keys in `result`, joined by `/`. The response format is the same.
 * - The folder stays selected, and clicking another folder searches it with the same keyword.
 * - Without a selected folder (flat list), `folder` is not sent.
 * @property {Object<string, string>} [searchHeaders] - File server search http header. Optional. Can be overridden in browser.
 * @property {string} [listClass] - Class name of list div. Required. Can be overridden in browser.
 * @property {(item: BrowserFile) => string} [drawItemHandler] - Function that returns HTML string for rendering each file item. Required. Can be overridden in browser.
 * ```js
 * // drawItemHandler
 * (item) => `<div><img src="${item.thumbnail}"><span>${item.name}</span></div>`
 * ```
 * @property {Array<*>} [props] - `props` argument to `drawItemHandler` function. Optional. Can be overridden in browser.
 * @property {number} [columnSize] - Number of `div.se-file-item-column` to be created.
 * - Optional. Can be overridden in browser. Default: 4.
 * @property {number} [expand=1] - Initial folder expand depth. `1` expands the first level, `Infinity` expands all. Default: `1`.
 * @property {((item: BrowserFile) => string)} [thumbnail] - Returns the default thumbnail HTML (inserted as markup, not a URL)
 * for non-image items without their own `thumbnail` URL.
 */

/**
 * @class
 * @description File browser plugin
 */
class Browser {
	#$;

	#loading;
	#globalEventHandler;
	/** @type {?(target: HTMLElement) => *} Picker callback of the current `open()`, called instead of `selectorHandler` */
	#onSelect = null;

	/** @type {Array<BrowserFile>} */
	#allItems = [];
	#searchInput;
	#searchClearBtn;
	/**
	 * @description Active search over all folders or the server, which replaces the folder list until cleared.
	 * - `server`: `searchUrl` results, shown as-is (no client-side name filter).
	 * @type {?{items: Array<BrowserFile>, server: boolean, nullMessage: string|undefined}}
	 */
	#searchView = null;
	/** Search keyword as typed (`this.keyword` is lowercased), sent again when a folder search follows a folder click */
	#searchKeyword = '';
	/** Server search request id, bumped to discard stale responses */
	#searchRequest = 0;
	#searchPending = false;

	/**
	 * @description Results of the "Search results" item at the top of the folder list (every folder, or the `searchUrl`
	 * search without a folder), kept while the user moves between folders until the search is cleared.
	 * @type {?{items: Array<BrowserFile>, server: boolean, nullMessage: string|undefined}}
	 */
	#allResults = null;
	/** The "Search results" item is selected: its results are shown instead of a folder */
	#inAllResults = false;
	/** @type {?HTMLElement} "Search results" item at the top of the folder list, shown during a search */
	#searchItem = null;
	/** @type {?HTMLElement} Status bar of an active search: the keyword and the searched scope */
	#searchStatus = null;

	/** The list request that shows the loading box (the initial list) is pending */
	#listLoading = false;
	/** @type {string|undefined} `nullMessage` of the response that loaded `this.items` */
	#itemsNullMessage = undefined;
	/** @type {?HTMLElement} Last clicked folder; selected again when a search is cleared */
	#folderTarget = null;

	#closeSignal = false;
	#bindClose = null;

	/**
	 * @constructor
	 * @param {*} host The instance object that called the constructor.
	 * @param {SunEditor.Deps} $ Kernel dependencies
	 * @param {BrowserParams} params Browser options
	 * @example
	 * // Inside a PluginBrowser constructor:
	 * this.browser = new Browser(this, this.$, {
	 *   title: this.$.lang.imageGallery,
	 *   data: pluginOptions.data,
	 *   url: pluginOptions.url,
	 *   headers: pluginOptions.headers,
	 *   selectorHandler: this.#OnSelect.bind(this),
	 *   columnSize: 4,
	 *   className: 'se-image-gallery',
	 * });
	 */
	constructor(host, $, params) {
		this.#$ = $;

		// create HTML
		this.useSearch = params.useSearch ?? true;
		const browserFrame = dom.utils.createElement('DIV', {
			class: 'se-browser sun-editor-common' + (params.className ? ` ${params.className}` : ''),
		});
		const contentHTML = CreateHTMLInfos(this.#$, this.useSearch);
		const content = contentHTML.html;

		// members
		this.kind = host.constructor['key'] || host.constructor.name;
		this.host = host;
		this.area = browserFrame;
		this.header = contentHTML.header;
		this.titleArea = contentHTML.titleArea;
		this.tagArea = contentHTML.tagArea;
		this.body = contentHTML.body;
		this.list = contentHTML.list;
		this.side = contentHTML.side;
		this.wrapper = contentHTML.wrapper;
		this.#loading = contentHTML._loading;

		this.title = params.title;
		this.listClass = params.listClass || 'se-preview-list';
		this.directData = params.data;
		this.url = params.url;
		this.headers = params.headers;
		this.searchUrl = params.searchUrl;
		this.searchInFolder = !!params.searchInFolder;
		this.searchHeaders = params.searchHeaders;
		this.drawItemHandler = (params.drawItemHandler || DrawItems).bind({
			thumbnail: params.thumbnail,
			props: params.props || [],
		});
		this.selectorHandler = params.selectorHandler;
		this.columnSize = params.columnSize || 4;
		this.expand = params.expand ?? 1;
		this.folderDefaultPath = '';
		this.closeArrow = this.#$.icons.menu_arrow_right;
		this.openArrow = this.#$.icons.menu_arrow_down;
		this.icon_folder = this.#$.icons.side_menu_folder_item;
		this.icon_folder_item = this.#$.icons.side_menu_folder;
		this.icon_item = this.#$.icons.side_menu_item;

		/** @type {Array<BrowserFile>} */
		this.items = [];
		/** @type {Object<string, {name: string, meta: Object<string, *>}>} */
		this.folders = {};
		/** @type {Object<string, {key?: string, name?: string, children?: *}>} */
		this.tree = {};
		/** @type {BrowserFile} */
		this.data = {};
		this.selectedTags = [];
		this.keyword = '';
		this.sideInner = null;

		// api manager
		this.apiManager = new ApiManager(this, $, { method: 'GET' });

		/**
		 * @description `searchUrl` requests, created on the first server search.
		 * - Separate from `apiManager`, so a search never aborts a pending list request.
		 * @type {?ApiManager}
		 */
		this.searchApiManager = null;

		this.#globalEventHandler = (e) => {
			if (!keyCodeMap.isEsc(e.code)) return;
			this.close();
		};

		// init
		browserFrame.appendChild(dom.utils.createElement('DIV', { class: 'se-browser-back' }));
		browserFrame.appendChild(content);
		browserFrame.setAttribute('popover', 'manual');
		this.#$.contextProvider.carrierWrapper.appendChild(browserFrame);

		this.#$.eventManager.addEvent(this.tagArea, 'click', this.#OnClickTag.bind(this));
		this.#$.eventManager.addEvent(this.list, 'click', this.#OnClickFile.bind(this));
		this.#$.eventManager.addEvent(this.side, 'click', this.#OnClickSide.bind(this));
		this.#$.eventManager.addEvent(content, 'mousedown', this.#OnMouseDown_browser.bind(this));
		this.#$.eventManager.addEvent(content, 'click', this.#OnClick_browser.bind(this));
		this.#$.eventManager.addEvent(
			(this.sideOpenBtn = /** @type {HTMLButtonElement} */ (browserFrame.querySelector('.se-side-open-btn'))),
			'click',
			this.#SideOpen.bind(this),
		);
		this.#$.eventManager.addEvent(
			[this.header, browserFrame.querySelector('.se-browser-main')],
			'mousedown',
			this.#SideClose.bind(this),
		);

		// search
		const searchForm = browserFrame.querySelector('form.se-browser-search-form');
		this.#searchInput = /** @type {HTMLInputElement} */ (searchForm?.querySelector('input[type="text"]'));
		this.#searchClearBtn = /** @type {HTMLButtonElement} */ (
			browserFrame.querySelector('.se-browser-search-clear')
		);
		this.#searchStatus = contentHTML.searchStatus;
		this.#$.eventManager.addEvent(searchForm, 'submit', this.#Search.bind(this));
		this.#$.eventManager.addEvent(this.#searchClearBtn, 'click', this.#ClearSearch.bind(this));
		this.#$.eventManager.addEvent(
			this.#searchStatus?.querySelector('.se-browser-search-status-clear'),
			'click',
			this.#ClearSearch.bind(this),
		);
	}

	/**
	 * @description Open a file browser plugin
	 * @param {Object} [params={}]
	 * @param {?(target: HTMLElement) => *} [params.onSelectfunction] - Picker callback for this open only, called with the
	 * clicked item instead of `selectorHandler` (bound to the host). Cleared on close.
	 * @param {string} [params.listClass] - Class name of list div. If not, use `this.listClass`.
	 * @param {string} [params.title] - File browser window title. If not, use `this.title`.
	 * @param {string} [params.url] - File server url. If not, use `this.url`.
	 * @param {Object<string, string>} [params.headers] - File server http header. If not, use `this.headers`.
	 * @example
	 * // Open with default settings (configured at construction):
	 * this.browser.open();
	 *
	 * // Open as a picker: the clicked item goes to the callback instead of being inserted
	 * this.browser.open({ onSelectfunction: (item) => setUrl(item.getAttribute('data-command')) });
	 *
	 * // Open with runtime overrides:
	 * this.browser.open({
	 *   title: 'Select a video',
	 *   url: '/api/videos',
	 *   headers: { Authorization: 'Bearer token' },
	 * });
	 */
	open(params = {}) {
		this.#onSelect = params.onSelectfunction ?? null;
		this.#addGlobalEvent();

		const listClassName = params.listClass || this.listClass;
		if (!dom.utils.hasClass(this.list, listClassName)) {
			this.list.className = 'se-browser-list ' + listClassName;
		}

		this.titleArea.textContent = params.title || this.title;
		this.area.style.display = 'block';
		this.area.showPopover?.();
		this.#$.ui.opendBrowser = this;
		this.closeArrow = this.#$.options.get('_rtl') ? this.#$.icons.menu_arrow_left : this.#$.icons.menu_arrow_right;

		if (this.directData) {
			this.#drowItems(this.directData, undefined);
		} else {
			this.#drawFileList(params.url || this.url, params.headers || this.headers, false);
		}

		this.body.style.maxHeight =
			dom.utils.getClientSize().h - (this.#$.offset.getGlobal(this.body).top - _w.scrollY) - 20 + 'px';
	}

	/**
	 * @description Close a browser plugin
	 * - The plugin's `init` method is called.
	 */
	close() {
		this.#removeGlobalEvent();
		this.apiManager.cancel();
		this.#listLoading = false;
		this.#endSearch();
		this.closeBrowserLoading();

		this.area.hidePopover?.();
		this.area.style.display = 'none';
		this.selectedTags = [];
		this.items = [];
		this.#allItems = [];
		this.#itemsNullMessage = undefined;
		this.#folderTarget = null;
		this.folders = {};
		this.tree = {};
		this.data = {};
		this.#resetSearchInput();
		this.#renderSearchUI();
		this.list.innerHTML = this.tagArea.innerHTML = this.titleArea.textContent = '';

		this.#$.ui.opendBrowser = null;
		this.sideInner = null;

		this.#onSelect = null;
		this.host.browserInit?.();
	}

	/**
	 * @description Search files
	 * @param {string} keyword - Search keyword
	 */
	search(keyword) {
		const inAllResults = this.#inAllResults;
		this.#searchKeyword = keyword;
		this.keyword = keyword.toLowerCase();
		this.#endSearch();

		if (!keyword) {
			this.#showFolder();
		} else {
			const folder = inAllResults ? '' : this.#searchFolder();
			if (folder) {
				this.#selectFolder(this.#folderTarget);
				this.#searchServer(keyword, folder);
			} else if (this.searchUrl || this.#allItems.length > 0) {
				this.#showAllResults();
			} else {
				this.#drawCurrentList(true);
			}
		}

		this.#renderSearchUI();
	}

	/**
	 * @description Ends the active search: cancels its request and drops its results and its "Search results" item state.
	 * - The caller draws the next list and calls `#renderSearchUI`.
	 */
	#endSearch() {
		this.#cancelSearch();
		this.#searchView = this.#allResults = null;
		this.#inAllResults = false;
		this.selectedTags = [];
	}

	/**
	 * @description Cancels the pending server search request; a late response is discarded.
	 */
	#cancelSearch() {
		this.#searchRequest++;
		if (this.#searchPending) {
			this.searchApiManager.cancel();
			this.#searchPending = false;
			this.#hideLoadingIfIdle();
		}
	}

	/**
	 * @description Selects the "Search results" item and shows its results: every folder (local search) or the
	 * `searchUrl` search without a folder. Kept results are shown again without a new request.
	 */
	#showAllResults() {
		this.#inAllResults = true;
		this.#deselectFolder();
		this.selectedTags = [];

		if (this.#allResults) {
			this.#searchView = this.#allResults;
			this.#drawCurrentList(true);
		} else if (this.searchUrl) {
			this.#searchServer(this.#searchKeyword, '');
		} else {
			this.#searchView = this.#allResults = { items: this.#allItems, server: false, nullMessage: undefined };
			this.#drawCurrentList(true);
		}
	}

	/**
	 * @description Requests the `searchUrl` results on their own channel, so a pending list request keeps loading.
	 * @param {string} keyword - Search keyword
	 * @param {string} folder - Folder path sent as `folder` (`searchInFolder`); `''` searches every folder.
	 */
	#searchServer(keyword, folder) {
		const enc = _w.encodeURIComponent;
		const sep = this.searchUrl.includes('?') ? '&' : '?';
		const folderQuery = folder ? '&folder=' + enc(folder) : '';
		const request = this.#searchRequest;
		this.searchApiManager ||= new ApiManager(this, this.#$, { method: 'GET' });
		this.#searchPending = true;

		this.selectedTags = [];
		this.tagArea.innerHTML = '';
		this.searchApiManager.call({
			method: 'GET',
			url: this.searchUrl + sep + 'keyword=' + enc(keyword) + folderQuery,
			headers: this.searchHeaders,
			callBack: this.#CallBackSearch.bind(this, request, !folder),
			errorCallBack: this.#CallBackSearchError.bind(this, request),
		});

		this.showBrowserLoading();
	}

	/**
	 * @description Shows the search state: the "Search results" item at the top of the folder list,
	 * and the status bar with the keyword and the searched scope. Hidden when no search is active.
	 */
	#renderSearchUI() {
		const keyword = this.#searchKeyword;
		const sideInner = this.sideInner;

		if (keyword && sideInner && (this.searchUrl || this.#allItems.length > 0)) {
			const item = (this.#searchItem ||= CreateSearchItem(this.#$));

			if (sideInner.firstElementChild !== item) {
				sideInner.prepend(item);
			}

			const parts = [item, item.firstElementChild];
			if (this.#inAllResults) {
				dom.utils.addClass(parts, 'active');
			} else {
				dom.utils.removeClass(parts, 'active');
			}
		} else {
			this.#searchItem?.remove();
		}

		const status = this.#searchStatus;
		if (!status) return;
		if (!keyword) {
			status.style.display = 'none';
			return;
		}

		const lang = this.#$.lang;
		let scope = '';
		if (this.#inAllResults) {
			if (sideInner) scope = lang.allFolders;
		} else if (this.#folderTarget && sideInner) {
			scope = this.#folderTarget.getAttribute('aria-label') || '';
			if (this.searchUrl && !this.searchInFolder) scope += ` · ${lang.allFiles}`;
		}

		// display the search status with the keyword and scope
		status.querySelector('.se-browser-search-status-text').textContent =
			`"${keyword}"` + (scope ? ` · ${scope}` : '');
		status.style.display = '';
	}

	/**
	 * @description The folder path sent with a server search (`searchInFolder`), or `''` to search every folder.
	 * @returns {string}
	 */
	#searchFolder() {
		return (this.searchInFolder && this.#folderTarget?.getAttribute('data-command')) || '';
	}

	/**
	 * @description Empties the search input and the keyword.
	 */
	#resetSearchInput() {
		if (this.#searchInput) this.#searchInput.value = '';
		if (this.#searchClearBtn) this.#searchClearBtn.style.display = 'none';
		this.keyword = this.#searchKeyword = '';
	}

	/**
	 * @description Whether search results replace the folder list (shown, or pending from the server).
	 * @returns {boolean}
	 */
	#isSearching() {
		return !!this.#searchView || this.#searchPending;
	}

	/**
	 * @description Hides the loading box once neither the initial list nor a search request is pending.
	 */
	#hideLoadingIfIdle() {
		if (!this.#listLoading && !this.#searchPending) this.closeBrowserLoading();
	}

	/**
	 * @description Draws the active search results, or the current folder list (`this.items`).
	 * @param {boolean} [updateTags=false] - Redraw the tags when switching between search and folder results.
	 */
	#drawCurrentList(updateTags = false) {
		const view = this.#searchView;
		const items = view ? view.items : this.items;
		this.#drawListItem(items, false, view ? view.nullMessage : this.#itemsNullMessage);
		if (updateTags) this.tagArea.innerHTML = CreateTagsHTML(items, this.selectedTags);
	}

	/**
	 * @description Selects the last clicked folder again and draws its list.
	 */
	#showFolder() {
		if (this.#folderTarget) this.#selectFolder(this.#folderTarget);
		this.#drawCurrentList(true);
	}

	/**
	 * @param {HTMLElement} target - Folder item in the side menu
	 */
	#selectFolder(target) {
		this.#deselectFolder();
		dom.utils.addClass([target, dom.query.getParentElement(target, '.se-menu-folder')], 'active');
	}

	#deselectFolder() {
		dom.utils.removeClass(this.side.querySelectorAll('.active'), 'active');
	}

	/**
	 * @description Collects all file items from every folder in `this.data`.
	 * @returns {Array<BrowserFile>}
	 */
	#collectAllItems() {
		const all = [];
		for (const key in this.data) {
			const items = this.data[key];
			if (Array.isArray(items)) {
				for (let i = 0; i < items.length; i++) {
					all.push(items[i]);
				}
			}
		}
		return all;
	}

	/**
	 * @description Filter items by tag
	 * @param {Array<BrowserFile>} items - Items to filter
	 * @returns {Array<BrowserFile>}
	 * @example
	 * // Filter items by currently selected tags:
	 * browser.selectedTags = ['photo', 'landscape'];
	 * const filtered = browser.tagfilter(items);
	 * // Returns only items whose `tag` array includes 'photo' or 'landscape'
	 */
	tagfilter(items) {
		const selectedTags = this.selectedTags;
		return selectedTags.length === 0
			? items
			: items.filter((item) => !Array.isArray(item.tag) || item.tag.some((tag) => selectedTags.includes(tag)));
	}

	/**
	 * @description Show file browser loading box
	 */
	showBrowserLoading() {
		this.#loading.style.display = 'block';
	}

	/**
	 * @description Close file browser loading box
	 */
	closeBrowserLoading() {
		this.#loading.style.display = 'none';
	}

	/**
	 * @description Fetches the file list from the server.
	 * @param {string} url - The file server URL.
	 * @param {Object<string, string>} headers - The HTTP headers for the request.
	 * @param {boolean} pageLoading - Indicates if this is a paginated request.
	 */
	#drawFileList(url, headers, pageLoading) {
		this.apiManager.call({
			method: 'GET',
			url,
			headers,
			callBack: this.#CallBackGet.bind(this),
			errorCallBack: this.#CallBackError.bind(this),
		});
		// `call` aborts the previous list request, so the loading state is this request's
		this.#listLoading = !pageLoading;
		if (!pageLoading) {
			this.sideOpenBtn.style.display = 'none';
			this.showBrowserLoading();
		}
	}

	/**
	 * @description Updates the displayed list of file items.
	 * @param {Array<BrowserFile>} items - The file items to display (before the tag and keyword filters).
	 * @param {boolean} update - Whether `items` becomes the current folder list (`this.items`) and its tags are redrawn.
	 * @param {string|undefined} nullMessage - HTML shown when `items` is empty (the response's `nullMessage`).
	 */
	#drawListItem(items, update, nullMessage) {
		const keyword = this.keyword;
		const filterByName = !!keyword && !this.searchUrl;
		const searched = filterByName || (!!keyword && !!this.#searchView);

		for (let i = 0, len = items.length; i < len; i++) {
			items[i].tag = NormalizeTags(items[i].tag);
		}

		if (update) {
			this.items = items;
			this.#itemsNullMessage = nullMessage;

			if (this.#isSearching()) return;
			this.tagArea.innerHTML = CreateTagsHTML(items, this.selectedTags);
		}

		let list = this.tagfilter(items);
		if (filterByName) {
			list = list.filter((item) => GetItemName(item).toLowerCase().includes(keyword));
		}

		const len = list.length;
		if (len === 0) {
			this.list.innerHTML =
				items.length === 0 && nullMessage
					? nullMessage
					: searched
						? `<div class="se-browser-list-empty">${this.#$.lang.noResults}</div>`
						: '';
			return;
		}

		const columnSize = this.columnSize;
		const splitSize = columnSize <= 1 ? 1 : Math.round(len / columnSize) || 1;
		const drawItemHandler = this.drawItemHandler;

		let listHTML = '<div class="se-file-item-column">';
		let columns = 1;
		for (let i = 0; i < len; i++) {
			listHTML += drawItemHandler(list[i]);

			if ((i + 1) % splitSize === 0 && columns < columnSize && i + 1 < len) {
				columns++;
				listHTML += '</div><div class="se-file-item-column">';
			}
		}
		listHTML += '</div>';

		this.list.innerHTML = listHTML;

		if (searched) {
			this.#highlightKeyword(keyword);
		}
	}

	/**
	 * @description Adds a global event listener for closing the browser.
	 */
	#addGlobalEvent() {
		this.#removeGlobalEvent();
		this.#bindClose = this.#$.eventManager.addGlobalEvent('keydown', this.#globalEventHandler, true);
	}

	/**
	 * @description Removes the global event listener for closing the browser.
	 */
	#removeGlobalEvent() {
		this.#bindClose &&= this.#$.eventManager.removeGlobalEvent(this.#bindClose);
	}

	/**
	 * @description Renders the file items or folder structure from data.
	 * @param {BrowserFile[]|BrowserFile} data - The data representing the file structure.
	 * @param {string|undefined} nullMessage - HTML shown when the list is empty (the response's `nullMessage`).
	 */
	#drowItems(data, nullMessage) {
		if (Array.isArray(data)) {
			this.#drawListItem(data, true, nullMessage);
		} else if (data && typeof data === 'object') {
			this.sideOpenBtn.style.display = '';
			this.#parseFolderData(data);
			this.#allItems = this.#collectAllItems();

			this.side.innerHTML = '';
			const sideInner = (this.sideInner = dom.utils.createElement('div', null));
			this.#createFolderList(this.tree, sideInner);
			this.side.appendChild(sideInner);

			if (this.folderDefaultPath) {
				const openFolder = /** @type {HTMLButtonElement} */ (
					sideInner.querySelector(`[data-command="${this.folderDefaultPath}"]`)
				);

				if (this.#isSearching()) {
					this.#loadFolder(openFolder);
				} else {
					openFolder.click();
					if (this.keyword && !this.searchUrl) this.search(this.#searchKeyword);
				}

				if (this.folderDefaultPath.includes('/')) {
					dom.utils.removeClass(openFolder.parentElement, 'se-menu-hidden');
					openFolder.parentElement.previousElementSibling.querySelector('button').innerHTML = this.openArrow;
				}
			}

			this.#renderSearchUI();
		}
	}

	/**
	 * @description Parses folder data into a structured format.
	 * @param {BrowserFile} data - The folder data.
	 * @param {string} [path] - The current path in the folder hierarchy.
	 */
	#parseFolderData(data, path) {
		let current = this.tree;

		// _data
		if (data._data) {
			this.data[path] = data._data;
			if (!this.folderDefaultPath || data.default) {
				this.folderDefaultPath = path;
			}

			const parts = path.split('/');
			const len = parts.length - 1;
			parts.forEach((part, index) => {
				current[part] ||= { children: {} };

				if (index === len) {
					current[part].key = path;
					current[part].name = this.folders[path].name;
				} else {
					current = current[part].children;
				}
			});
		} else if (path) {
			current[path] = { name: this.folders[path].name, children: {} };
		}

		// create folders, file path
		Object.entries(data).forEach(([key, value]) => {
			if (key === '_data' || !value || typeof value !== 'object') return;

			const v = /** @type {BrowserFile} */ (value);
			const currentPath = path ? `${path}/${key}` : key;

			this.folders[currentPath] = {
				name: v.name || key,
				meta: v.meta || {},
			};

			this.#parseFolderData(v, currentPath);
		});
	}

	/**
	 * @description Creates a nested folder list from parsed data.
	 * @param {BrowserFile[]|BrowserFile} folderData - The structured folder data.
	 * @param {HTMLElement} parentElement - The parent element to append folder structure to.
	 * @param {number} [depth=0] - Current depth level.
	 */
	#createFolderList(folderData, parentElement, depth = 0) {
		const expanded = depth < this.expand;

		for (const key in folderData) {
			const item = folderData[key];
			if (!item) continue;

			if (Object.keys(item.children).length > 0) {
				const folderLabel = dom.utils.createElement(
					'div',
					item.key ? { 'data-command': item.key, 'aria-label': item.name } : null,
					`<span class="se-menu-icon">${item.key ? this.icon_folder : this.icon_folder_item}</span><span>${converter.htmlToEntity(item.name ?? '')}</span>`,
				);
				const folderDiv = dom.utils.createElement('div', { class: 'se-menu-folder' }, folderLabel);

				folderLabel.insertBefore(
					dom.utils.createElement('button', { type: 'button' }, expanded ? this.openArrow : this.closeArrow),
					folderLabel.firstElementChild,
				);
				const childContainer = document.createElement('div');
				dom.utils.addClass(childContainer, expanded ? 'se-menu-child' : 'se-menu-child|se-menu-hidden');
				this.#createFolderList(item.children, childContainer, depth + 1);
				folderDiv.appendChild(childContainer);

				parentElement.appendChild(folderDiv);
			} else {
				const folderLabel = dom.utils.createElement(
					'div',
					{ 'data-command': item.key, 'aria-label': item.name, class: 'se-menu-folder-item' },
					`<span class="se-menu-icon">${this.icon_item}</span><span>${converter.htmlToEntity(item.name ?? '')}</span>`,
				);
				if (parentElement === this.sideInner) {
					const folderDiv = dom.utils.createElement('div', { class: 'se-menu-folder' }, folderLabel);
					parentElement.appendChild(folderDiv);
				} else {
					parentElement.appendChild(folderLabel);
				}
			}
		}
	}

	/**
	 * @param {XMLHttpRequest} xmlHttp - XMLHttpRequest object.
	 */
	#CallBackGet(xmlHttp) {
		this.#listLoading = false;

		try {
			const res = JSON.parse(xmlHttp.responseText);
			const data = res.result;
			this.#drowItems(data && typeof data === 'object' ? data : [], res.nullMessage);
		} catch (e) {
			throw Error(`[SUNEDITOR.browser.drawList.fail] cause: "${e.message}"`);
		} finally {
			this.#hideLoadingIfIdle();
		}
	}

	/**
	 * @param {*} res - response data.
	 * @param {XMLHttpRequest} xmlHttp - XMLHttpRequest object.
	 */
	#CallBackError(res, xmlHttp) {
		this.#listLoading = false;
		this.#hideLoadingIfIdle();
		throw Error(
			`[SUNEDITOR.browser.get.serverException] status: ${xmlHttp.status}, response: ${res.errorMessage || xmlHttp.responseText}`,
		);
	}

	/**
	 * @param {number} request - Server search request id; a response of an older request is discarded.
	 * @param {boolean} all - The search covers every folder: its results are kept for the "Search results" item.
	 * @param {XMLHttpRequest} xmlHttp - XMLHttpRequest object.
	 */
	#CallBackSearch(request, all, xmlHttp) {
		if (request !== this.#searchRequest) return;
		this.#searchPending = false;

		try {
			const res = JSON.parse(xmlHttp.responseText);
			const data = res.result;
			const view = { items: Array.isArray(data) ? data : [], server: true, nullMessage: res.nullMessage };
			if (all) this.#allResults = view;
			this.#searchView = view;
			this.selectedTags = [];
			this.#drawCurrentList(true);
		} catch (e) {
			throw Error(`[SUNEDITOR.browser.drawList.fail] cause: "${e.message}"`);
		} finally {
			this.#hideLoadingIfIdle();
		}
	}

	/**
	 * @param {number} request - Server search request id; an error of an older request is discarded.
	 * @param {*} res - response data.
	 * @param {XMLHttpRequest} xmlHttp - XMLHttpRequest object.
	 */
	#CallBackSearchError(request, res, xmlHttp) {
		if (request !== this.#searchRequest) return;

		this.#searchPending = false;
		this.#searchView = { items: [], server: true, nullMessage: undefined };

		this.#drawCurrentList(true);
		this.#hideLoadingIfIdle();

		throw Error(
			`[SUNEDITOR.browser.get.serverException] status: ${xmlHttp.status}, response: ${res.errorMessage || xmlHttp.responseText}`,
		);
	}

	/**
	 * @param {MouseEvent} e - Event object
	 */
	#OnClickTag(e) {
		const eventTarget = dom.query.getEventTarget(e);
		if (!dom.check.isAnchor(eventTarget)) return;

		const tagName = eventTarget.textContent;
		const selectTag = this.tagArea.querySelector('a[title="' + tagName + '"]');
		const sTagIndex = this.selectedTags.indexOf(tagName);

		if (sTagIndex > -1) {
			this.selectedTags.splice(sTagIndex, 1);
			dom.utils.removeClass(selectTag, 'on');
		} else {
			this.selectedTags.push(tagName);
			dom.utils.addClass(selectTag, 'on');
		}

		this.#drawCurrentList();
	}

	/**
	 * @param {MouseEvent} e - Event object
	 */
	#OnClickFile(e) {
		const eventTarget = dom.query.getEventTarget(e);

		e.preventDefault();
		e.stopPropagation();

		if (eventTarget === this.list) return;

		const target = dom.query.getCommandTarget(eventTarget);
		if (!target) return;

		const onSelect = this.#onSelect;
		this.close();
		if (typeof onSelect === 'function') onSelect.call(this.host, target);
		else this.selectorHandler(target);
	}

	/**
	 * @param {MouseEvent} e - Event object
	 */
	#OnClickSide(e) {
		const eventTarget = dom.query.getEventTarget(e);
		e.stopPropagation();

		if (/^button$/i.test(eventTarget.nodeName)) {
			const childContainer = eventTarget.parentElement.parentElement.querySelector('.se-menu-child');
			if (dom.utils.hasClass(childContainer, 'se-menu-hidden')) {
				dom.utils.removeClass(childContainer, 'se-menu-hidden');
				eventTarget.innerHTML = this.openArrow;
			} else {
				dom.utils.addClass(childContainer, 'se-menu-hidden');
				eventTarget.innerHTML = this.closeArrow;
			}
			return;
		}

		// "Search results" item: back to the results across folders
		if (this.#searchItem?.contains(eventTarget)) {
			if (!this.#inAllResults) {
				this.#cancelSearch();
				this.#searchView = null;
				this.#showAllResults();
				this.#renderSearchUI();
			}
			return;
		}

		const cmdTarget = dom.query.getCommandTarget(eventTarget);
		if (!cmdTarget || dom.utils.hasClass(cmdTarget, 'active')) return;

		this.#selectFolder(cmdTarget);

		this.tagArea.innerHTML = '';
		this.selectedTags = [];
		this.#cancelSearch();
		this.#searchView = null;
		this.#inAllResults = false;

		if (this.keyword && this.searchUrl && this.searchInFolder) {
			this.#folderTarget = cmdTarget;
			this.#searchServer(this.#searchKeyword, this.#searchFolder());
		}

		this.#loadFolder(cmdTarget);
		this.#renderSearchUI();
	}

	/**
	 * @description Loads a folder's items into `this.items`; they are drawn unless a search is active.
	 * @param {HTMLElement} target - Folder item in the side menu
	 */
	#loadFolder(target) {
		const data = this.data[target.getAttribute('data-command')];
		this.#folderTarget = target;

		if (typeof data === 'string') {
			this.#drawFileList(data, this.headers, true);
		} else {
			this.apiManager.cancel();
			this.#drawListItem(data, true, undefined);
		}
	}

	/**
	 * @param {MouseEvent} e - Event object
	 */
	#OnMouseDown_browser(e) {
		const eventTarget = dom.query.getEventTarget(e);
		if (/se-browser-inner/.test(eventTarget.className)) {
			this.#closeSignal = true;
		} else {
			this.#closeSignal = false;
		}
	}

	/**
	 * @param {MouseEvent} e - Event object
	 */
	#OnClick_browser(e) {
		const eventTarget = dom.query.getEventTarget(e);
		e.stopPropagation();

		if (/close/.test(eventTarget.getAttribute('data-command')) || this.#closeSignal) {
			this.close();
		}
	}

	/**
	 * @param {SubmitEvent} e - Event object
	 */
	#Search(e) {
		e.preventDefault();

		const keyword = this.#searchInput.value;
		this.search(keyword);

		if (this.#searchClearBtn) this.#searchClearBtn.style.display = keyword ? '' : 'none';
	}

	/**
	 * @description Clears the search keyword and restores the current folder's item list.
	 */
	#ClearSearch() {
		this.#resetSearchInput();
		this.#endSearch();
		this.#showFolder();
		this.#renderSearchUI();
	}

	/**
	 * @description Highlights the search keyword in file name elements.
	 * @param {string} keyword - Lowercase keyword to highlight.
	 */
	#highlightKeyword(keyword) {
		const nameEls = this.list.querySelectorAll('.se-file-name-image:not(.se-file-name-back)');
		for (let i = 0; i < nameEls.length; i++) {
			const el = nameEls[i];
			const text = el.textContent;
			const idx = text.toLowerCase().indexOf(keyword);
			if (idx > -1) {
				const mark = dom.utils.createElement('mark');
				mark.textContent = text.substring(idx, idx + keyword.length);
				el.replaceChildren(text.substring(0, idx), mark, text.substring(idx + keyword.length));
			}
		}
	}

	/**
	 * @param {MouseEvent} e - Event object
	 */
	#SideOpen(e) {
		const eventTarget = dom.query.getEventTarget(e);
		if (dom.utils.hasClass(eventTarget, 'active')) {
			dom.utils.removeClass(this.side, 'se-side-show');
			dom.utils.removeClass(eventTarget, 'active');
		} else {
			dom.utils.addClass(this.side, 'se-side-show');
			dom.utils.addClass(eventTarget, 'active');
		}
	}

	/**
	 * @param {MouseEvent} e - Event object
	 */
	#SideClose({ target }) {
		if (target === this.sideOpenBtn) return;
		if (dom.utils.hasClass(this.sideOpenBtn, 'active')) {
			dom.utils.removeClass(this.side, 'se-side-show');
			dom.utils.removeClass(this.sideOpenBtn, 'active');
		}
	}
}

/**
 * @param {SunEditor.Deps} $ - Kernel dependencies
 * @param {boolean} useSearch - Whether to use the search function
 * @returns {{ html: HTMLElement, header: HTMLElement, titleArea: HTMLElement, tagArea: HTMLElement, body: HTMLElement, list: HTMLElement, side: HTMLElement, wrapper: HTMLElement, searchStatus: ?HTMLElement, _loading: HTMLElement }} HTML
 */
function CreateHTMLInfos($, useSearch) {
	const lang = $.lang;
	const icons = $.icons;
	const htmlString = /*html*/ `
		<div class="se-browser-content">
			<div class="se-browser-header">
				<button type="button" data-command="close" class="se-btn se-browser-close" class="close" title="${lang.close}" aria-label="${lang.close}">
					${icons.cancel}
				</button>
				<span class="se-browser-title"></span>
			</div>
			<div class="se-browser-wrapper">
				<div class="se-browser-side"></div>
				<div class="se-browser-main"> 
					<div class="se-browser-bar">
						<div class="se-browser-search">
							<button type="button" class="se-btn se-side-open-btn">${icons.side_menu_hamburger}</button>
							${
								useSearch
									? /*html*/ `
										<form class="se-browser-search-form">
											<div class="se-browser-search-input-wrap">
												<input type="text" class="se-input-form" placeholder="${lang.search}" aria-label="${lang.search}">
												<button type="button" class="se-btn se-btn-plain se-browser-search-clear" title="${lang.cancel}" aria-label="${lang.cancel}" style="display:none">${icons.cancel}</button>
											</div>
											<button type="submit" class="se-btn" title="${lang.search}" aria-label="${lang.search}">${icons.search}</button>
										</form>`
									: ''
							}
						</div>
					</div>
					<div class="se-browser-body">
						${
							useSearch
								? /*html*/ `
									<div class="se-browser-search-status" style="display:none">
										<span class="se-browser-search-status-icon">${icons.search}</span>
										<span class="se-browser-search-status-text"></span>
										<button type="button" class="se-btn se-btn-plain se-browser-search-status-clear" title="${lang.cancel}" aria-label="${lang.cancel}">${icons.cancel}</button>
									</div>`
								: ''
						}
						<div class="se-browser-tags"></div>
						<div class="se-loading-box sun-editor-common"><div class="se-loading-effect"></div></div>
						<div class="se-browser-menus"></div>
						<div class="se-browser-list"></div>
					</div>
				</div>
			</div>
		</div>`;

	const content = dom.utils.createElement('DIV', { class: 'se-browser-inner' }, htmlString);

	return {
		html: content,
		header: content.querySelector('.se-browser-header'),
		titleArea: content.querySelector('.se-browser-title'),
		tagArea: content.querySelector('.se-browser-tags'),
		body: content.querySelector('.se-browser-body'),
		list: content.querySelector('.se-browser-list'),
		side: content.querySelector('.se-browser-side'),
		wrapper: content.querySelector('.se-browser-wrapper'),
		searchStatus: content.querySelector('.se-browser-search-status'),
		_loading: content.querySelector('.se-loading-box'),
	};
}

/**
 * @description Creates the "Search results" item put at the top of the folder list during a search.
 * - Same structure as a top-level folder item, without `data-command`, so it never matches a folder path.
 * @param {SunEditor.Deps} $ - Kernel dependencies
 * @returns {HTMLElement}
 */
function CreateSearchItem($) {
	const label = $.lang.searchResults;
	const item = dom.utils.createElement(
		'div',
		{ class: 'se-menu-folder-item', 'aria-label': label },
		`<span class="se-menu-icon">${$.icons.search}</span><span>${label}</span>`,
	);
	return dom.utils.createElement('div', { class: 'se-menu-folder se-menu-search' }, item);
}

/**
 * @description Returns the display name of an item (`name`, or the file name of `src`).
 * @param {BrowserFile} item - Browser item
 * @returns {string}
 */
function GetItemName(item) {
	return item.name || item.src?.split('/').pop() || '';
}

/**
 * @description Normalizes an item's `tag` (array or comma-separated string) to a trimmed array.
 * @param {BrowserFile['tag']} tag - Item tag
 * @returns {Array<string>}
 */
function NormalizeTags(tag) {
	return !tag ? [] : (typeof tag === 'string' ? tag.split(',') : tag).map((v) => v.trim());
}

/**
 * @description Creates the tag filter links of the items (unique, in order of appearance).
 * @param {Array<BrowserFile>} items - Items with normalized tags
 * @param {Array<string>} selectedTags - Tags whose filter is active
 * @returns {string}
 */
function CreateTagsHTML(items, selectedTags) {
	const tags = new Set();
	let html = '';
	for (let i = 0, len = items.length; i < len; i++) {
		const itemTags = /** @type {Array<string>} */ (items[i].tag);
		for (let t = 0, tLen = itemTags.length, tag; t < tLen; t++) {
			tag = itemTags[t];
			if (!tag || tags.has(tag)) continue;
			tags.add(tag);
			const tagText = converter.htmlToEntity(tag);
			const className = selectedTags.includes(tag) ? ' class="on"' : '';
			html += `<a title="${tagText}" aria-label="${tagText}"${className}>${tagText}</a>`;
		}
	}
	return html;
}

/**
 * @this {{ thumbnail: ((...args: *) => *), props: Array<*> }}
 * @description Define the HTML of the item to be put in `div.se-file-item-column`.
 * - Format:
 * - `[ { src: "image src", name: "name(@option)", alt: "image alt(@option)", tag: "tag name(@option)" } ]`
 * @param {BrowserFile} item Item of the response data's array
 */
function DrawItems(item) {
	const esc = converter.htmlToEntity;
	const srcName = item.src.split('/').pop();
	const thumbnail = item.thumbnail || '';
	const src = thumbnail || item.src;
	const name = esc(item.name || srcName);
	const customProps =
		this.props?.map((v) => `data-${esc(String(v))}="${esc(String(item[v] ?? ''))}"`).join(' ') || '';
	const attrs = `data-type="${esc(item.type || '')}" data-command="${esc(item.src)}" data-name="${name}" data-thumbnail="${esc(thumbnail)}" data-extension="${esc(item.src.split('.').pop())}" ${customProps}`;
	const className = esc(thumbnail) || 'se-browser-empty-image';
	const props = `class="${className}" src="${esc(src)}" alt="${esc(item.alt || srcName)}" ${attrs}`;
	return /*html*/ `
		<div class="se-file-item-img">
			${this.thumbnail && !thumbnail && item.type !== 'image' ? `<div class="se-browser-empty-thumbnail" ${props}>${this.thumbnail(item)}</div>` : `<img class="${className}" ${props}>`}
			<div class="se-file-name-image se-file-name-back"></div>
			<div class="se-file-name-image">${name}</div>
		</div>`;
}

export default Browser;
