import type {} from '../typedef';
/**
 * @description Parses an HTML string into a DOM tree, then recursively traverses the nodes to convert them into a structured JSON representation.
 * - Each element includes its tag name, attributes, and children.
 * - Text nodes are represented as `{ type: 'text', content: '...' }`.
 * @example
 * const json = converter.htmlToJson('<p class="txt">Hello</p>');
 * // { type: 'element', tag: 'p', attributes: { class: 'txt' }, children: [
 * //   { type: 'text', content: 'Hello' }
 * // ]}
 * @param {string} content HTML string
 * @returns {Object<string, *>} JSON data
 */
export function htmlToJson(content: string): {
	[x: string]: any;
};
/**
 * @description Takes a JSON structure representing HTML elements and recursively serializes it into a valid HTML string.
 * - It rebuilds each tag with attributes and inner content.
 * Text content and attributes are safely escaped to prevent parsing issues or XSS.
 * Useful for restoring dynamic HTML from a data format.
 * @example
 * const html = converter.jsonToHtml({
 *   type: 'element', tag: 'p', attributes: { class: 'txt' },
 *   children: [{ type: 'text', content: 'Hello' }],
 * });
 * // '<p class="txt">Hello</p>'
 * @param {Object<string, *>} jsonData
 * @returns {string} HTML string
 */
export function jsonToHtml(jsonData: { [x: string]: any }): string;
/**
 * @description Convert HTML string to HTML Entity
 * @param {string} content
 * @returns {string} Content string
 * @example
 * converter.htmlToEntity('<div>'); // '&lt;div&gt;'
 */
export function htmlToEntity(content: string): string;
/**
 * @description Convert HTML Entity to HTML string
 * @param {string} content Content string
 * @returns {string}
 * @example
 * converter.entityToHTML('&lt;div&gt;'); // '<div>'
 */
export function entityToHTML(content: string): string;
/**
 * @description Debounce function. The returned function exposes a `cancel()` method that clears any
 * pending invocation (useful when an event — e.g. ESC — should abort a scheduled callback).
 * @param {(...args: *) => void} func function
 * @param {number} wait delay ms
 * @returns {*} executedFunction — the debounced function, with a `cancel()` method attached
 * @example
 * const debouncedSave = converter.debounce(() => save(), 300);
 * input.addEventListener('input', debouncedSave);
 * // later: debouncedSave.cancel();
 */
export function debounce(func: (...args: any) => void, wait: number): any;
/**
 * @description Synchronizes two Map objects by updating the first Map with the values from the second,
 * - and deleting any keys in the first Map that are not present in the second.
 * @param {Map<*, *>} targetMap The Map to update (target).
 * @param {Map<*, *>} referenceMap The Map providing the reference values (source).
 */
export function syncMaps(targetMap: Map<any, any>, referenceMap: Map<any, any>): void;
/**
 * @description Merges multiple Map objects into a new Map using spread syntax.
 * - Entries from later maps in the arguments list will overwrite entries from earlier maps if keys conflict.
 * - The original maps are not modified.
 * @param {...Map<*, *>} mapsToMerge - An arbitrary number of Map objects to merge.
 * @returns {Map<*, *>} A new Map containing all entries from the input maps.
 */
export function mergeMaps(...mapsToMerge: Map<any, any>[]): Map<any, any>;
/**
 * @description Object.values
 * @param {Object<*, *>} obj Object parameter.
 * @returns {Array<*>}
 */
export function getValues(obj: any): Array<any>;
/**
 * @description Convert the `CamelCase` To the `KebabCase`.
 * @param {string|Array<string>} param [Camel string]
 * @example
 * converter.camelToKebabCase('fontSize'); // 'font-size'
 * converter.camelToKebabCase(['fontSize', 'fontFamily']); // ['font-size', 'font-family']
 */
export function camelToKebabCase(param: string | Array<string>): any;
/**
 * @overload
 * @param {string} param - `Kebab-case` string.
 * @returns {string} `CamelCase` string.
 */
export function kebabToCamelCase(param: string): string;
/**
 * @overload
 * @param {Array<string>} param - Array of `Kebab-case` strings.
 * @returns {Array<string>} Array of `CamelCase` strings.
 * @example
 * converter.kebabToCamelCase('font-size'); // 'fontSize'
 */
export function kebabToCamelCase(param: Array<string>): Array<string>;
/**
 * @description Converts a font size string from one CSS unit to another.
 * @example
 * converter.toFontUnit('px', '1rem');   // '16px'
 * converter.toFontUnit('em', '16px');   // '1.00em'
 * converter.toFontUnit('pt', '16px');   // '12pt'
 * converter.toFontUnit('%', '16px');    // '100%'
 * @param {"em"|"rem"|"%"|"pt"|"px"} to Size units to be converted
 * @param {string} size Size to convert with units (ex: `"15rem"`)
 * @returns {string}
 */
export function toFontUnit(to: 'em' | 'rem' | '%' | 'pt' | 'px', size: string): string;
/**
 * @description Splits a font stack into its families, keeping commas inside quoted names and CSS functions (`var(--a, b)`).
 * @example
 * converter.splitFontFamily(`'A, B', serif`); // [`'A, B'`, 'serif']
 * @param {string} value Font family or comma-separated font stack
 * @returns {Array<string>} Trimmed, non-empty families
 */
export function splitFontFamily(value: string): Array<string>;
/**
 * @description Quotes each family of a font stack that needs it, with double quotes.
 * - Generic families, CSS functions (`var(--font)`) and names that need no quotes are kept as they are.
 * - Single-quoted names are re-quoted with double quotes, which serialize as `&quot;` in a `style` attribute.
 * @example
 * converter.quoteFontFamily(`Times New Roman, 'A, B', serif`); // `"Times New Roman", "A, B", serif`
 * @param {string} value Font family or comma-separated font stack
 * @returns {string}
 */
export function quoteFontFamily(value: string): string;
/**
 * @description Strips quotes and unifies comma spacing so font stacks can be compared.
 * @example
 * converter.normalizeFontFamily(`"Times New Roman",serif`); // 'Times New Roman, serif'
 * @param {string} value Font family or font stack
 * @returns {string}
 */
export function normalizeFontFamily(value: string): string;
/**
 * @description Convert the node list to an array. If not, returns an empty array.
 * @param {?SunEditor.NodeCollection} [nodeList]
 * @returns Array
 */
export function nodeListToArray(nodeList?: SunEditor.NodeCollection | null): any;
/**
 * @description Returns a new object with keys and values swapped.
 * @param {Object<*, *>} obj object
 * @returns {Object<*, *>}
 */
export function swapKeyValue(obj: any): any;
/**
 * @description Create whitelist `RegExp` object.
 * @param {string} list Tags list (`"br|p|div|pre..."`)
 * @returns {RegExp} Return RegExp format: new RegExp("<\\/?\\b(?!" + list + ")\\b[^>^<]*+>", "gi")
 */
export function createElementWhitelist(list: string): RegExp;
/**
 * @description Create blacklist `RegExp` object.
 * @param {string} list Tags list (`"br|p|div|pre..."`)
 * @returns {RegExp} Return RegExp format: new RegExp("<\\/?\\b(?:" + list + ")\\b[^>^<]*+>", "gi")
 */
export function createElementBlacklist(list: string): RegExp;
/**
 * @description Function to check hex format color
 * @param {string} str Color value
 */
export function isHexColor(str: string): boolean;
/**
 * @description Function to convert hex format to a `rgb` color
 * @param {string} rgba RGBA color format
 * @returns {string}
 * @example
 * converter.rgb2hex('rgb(255, 0, 0)'); // '#ff0000'
 * converter.rgb2hex('rgba(255, 0, 0, 0.5)'); // '#ff000080'
 */
export function rgb2hex(rgba: string): string;
/**
 * @description Computes the width as a percentage of the parent's width, and returns this value rounded to two decimal places.
 * @param {HTMLElement} target The target element for which to calculate the width percentage.
 * @param {?HTMLElement} [parentTarget] The parent element to use as the reference for the width calculation. If not provided, the target's parent element is used.
 * @returns {number}
 */
export function getWidthInPercentage(target: HTMLElement, parentTarget?: HTMLElement | null): number;
/**
 * @description Convert url pattern text node to anchor node
 * @param {Node} node Text node
 * @returns {boolean} Return `true` if the text node is converted to an anchor node
 */
export function textToAnchor(node: Node): boolean;
/**
 * Converts styles within a `<span>` tag to corresponding HTML tags (e.g., `<strong>`, `<em>`, `<u>`, `<s>`).
 * Maintains the original `<span>` tag and wraps its content with the new tags.
 * @param {{ regex: RegExp, tag: string }} styleToTag An object mapping style properties to HTML tags. ex) {bold: { regex: /font-weight\s*:\s*bold/i, tag: 'strong' },}
 * @param {Node} node Node
 */
export function spanToStyleNode(
	styleToTag: {
		regex: RegExp;
		tag: string;
	},
	node: Node,
): void;
/**
 * Adds a query string to a URL. If the URL already contains a query string, the new query is put before the existing one.
 * - The `#hash` stays at the end (e.g. a Vimeo `#t=30s` start time).
 * @param {string} url The original URL to which the query string will be added.
 * @param {string} query The query string to be added to the URL.
 * @returns {string} The updated URL with the query string appended.
 */
export function addUrlQuery(url: string, query: string): string;
/**
 * @typedef {import('../core/schema/options').OptionStyleResult} OptionStyleResult_converter
 */
/**
 * @description Converts options-related styles and returns them for each frame.
 * @param {SunEditor.FrameOptions} fo `editor.frameOptions`
 * @param {string} cssText Style string
 * @returns {OptionStyleResult_converter}
 */
export function _setDefaultOptionStyle(fo: SunEditor.FrameOptions, cssText: string): OptionStyleResult_converter;
/**
 * @description Set default style tag of the `iframe`
 * @param {Array<string>} linkNames link names array of CSS files or `'*'` for all stylesheets
 * @returns {string} `"<link rel="stylesheet" href=".." />.."`
 */
export function _setIframeStyleLinks(linkNames: Array<string>): string;
/**
 * @description When `iframe` height options is `"auto"` return `"<style>"` tag that required.
 * @param {string|number} frameHeight height
 * @returns {string} `"<style>...</style>"`
 */
export function _setAutoHeightStyle(frameHeight: string | number): string;
export default converter;
export type OptionStyleResult_converter = import('../core/schema/options').OptionStyleResult;
declare namespace converter {
	export { htmlToJson };
	export { jsonToHtml };
	export { htmlToEntity };
	export { entityToHTML };
	export { debounce };
	export { syncMaps };
	export { mergeMaps };
	export { getValues };
	export { camelToKebabCase };
	export { kebabToCamelCase };
	export { toFontUnit };
	export { splitFontFamily };
	export { quoteFontFamily };
	export { normalizeFontFamily };
	export { nodeListToArray };
	export { swapKeyValue };
	export { createElementWhitelist };
	export { createElementBlacklist };
	export { isHexColor };
	export { rgb2hex };
	export { getWidthInPercentage };
	export { textToAnchor };
	export { spanToStyleNode };
	export { addUrlQuery };
	export { _setDefaultOptionStyle };
	export { _setIframeStyleLinks };
	export { _setAutoHeightStyle };
}
