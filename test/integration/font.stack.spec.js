/**
 * @fileoverview Font stacks (`'Courier New,Courier'`) applied by the font plugin must survive content cleaning.
 */

import { createTestEditor, waitForEditorReady, destroyTestEditor } from '../__mocks__/editorIntegration';
import { font } from '../../src/plugins';

describe('Font plugin - font stacks', () => {
	let editor;

	afterEach(() => {
		if (editor) destroyTestEditor(editor);
		editor = null;
	});

	it.each([
		['no space after the comma', 'Courier New,Courier'],
		['space after the comma', 'Courier New, Courier'],
		['single family', 'Courier New'],
		// "5" is not a CSS identifier: unquoted, the browser drops the whole declaration
		['name with a number token', 'Font Awesome 5 Free'],
	])('keeps the applied font-family on clean (%s)', async (_, item) => {
		editor = createTestEditor({ plugins: { font }, buttonList: [['font']], font: { items: [item] } });
		await waitForEditorReady(editor);

		const wysiwyg = editor.$.frameContext.get('wysiwyg');
		editor.$.html.set('<p>hello</p>');
		const text = wysiwyg.querySelector('p').firstChild;
		editor.$.selection.setRange(text, 0, text, 5);

		const button = [...editor.$.plugins.font.fontList].find((b) => b.getAttribute('data-command') === item);
		await editor.$.plugins.font.action(button);

		const applied = wysiwyg.querySelector('span').style.fontFamily;
		expect(applied).toContain(item.split(',')[0]);

		// re-set the produced HTML: html.clean strips the quotes and must put them back per family
		editor.$.html.set(editor.$.html.get());
		expect(wysiwyg.querySelector('span')?.style.fontFamily).toBe(applied);
	});

	it.each([
		['double-quoted name with a comma', '"Example, Serif", serif', 'Example, Serif'],
		['single-quoted name with a comma', "'Example, Serif', serif", 'Example, Serif'],
	])('renders a quoted item as one menu button labeled without quotes (%s)', async (_, item, label) => {
		editor = createTestEditor({ plugins: { font }, buttonList: [['font']], font: { items: [item] } });
		await waitForEditorReady(editor);

		const buttons = [...editor.$.plugins.font.fontList].filter((b) => b.getAttribute('data-command'));
		expect(buttons).toHaveLength(1);
		expect(buttons[0].getAttribute('data-command')).toBe(item);
		expect(buttons[0].textContent.trim()).toBe(label);
		expect(buttons[0].getAttribute('title')).toBe(label);

		const wysiwyg = editor.$.frameContext.get('wysiwyg');
		editor.$.html.set('<p>hello</p>');
		const text = wysiwyg.querySelector('p').firstChild;
		editor.$.selection.setRange(text, 0, text, 5);
		await editor.$.plugins.font.action(buttons[0]);

		expect(wysiwyg.querySelector('span').style.fontFamily).toBe('"Example, Serif", serif');

		// round trip: the applied value must survive html.clean (a raw single quote used to cut the declaration)
		editor.$.html.set(editor.$.html.get());
		expect(wysiwyg.querySelector('span')?.style.fontFamily).toBe('"Example, Serif", serif');
	});

	it.each([
		['item without a space, style with one', ['Arial,sans-serif'], 'font-family: Arial, sans-serif', 'Arial, sans-serif'],
		['item and style without a space', ['Arial,sans-serif'], 'font-family:Arial,sans-serif', 'Arial, sans-serif'],
		['item with a space, style without one', ['Arial, sans-serif'], 'font-family:Arial,sans-serif', 'Arial, sans-serif'],
		['quoted item, unquoted style', ['"Times New Roman", serif'], 'font-family: Times New Roman, serif', '"Times New Roman", serif'],
		['unquoted item, unquoted style', ['Times New Roman, serif'], 'font-family: Times New Roman, serif', '"Times New Roman", serif'],
		['unquoted item with a number token', ['Font Awesome 5 Free'], 'font-family: &quot;Font Awesome 5 Free&quot;', '"Font Awesome 5 Free"'],
		// browsers serialize quoted names as &quot;, which html.clean strips: the item's quoting must come back, or the name splits at its comma
		['double-quoted item, serialized style', ['"Example, Serif", serif'], 'font-family: &quot;Example, Serif&quot;, serif', '"Example, Serif", serif'],
		['single-quoted item, serialized style', ["'Example, Serif', serif"], 'font-family: &quot;Example, Serif&quot;, serif', '"Example, Serif", serif'],
		// an exact match wins: the unquoted stack is two families, the quoted one a single name
		['an exact item over a differently quoted one', ['"Alpha, Beta"', 'Alpha, Beta'], 'font-family: Alpha, Beta', 'Alpha, Beta'],
		// the quotes are restored in the value only, never inside the property name
		['a quoted name that is part of the property name', ['"fa"'], 'font-family: fa', '"fa"'],
		['no matching item', ['Arial'], 'font-family: Georgia', ''],
		// CSS functions are kept unquoted: quoted, var() would become a literal family name
		['a CSS variable item', ['var(--brand)'], 'font-family: var(--brand)', 'var(--brand)'],
		['a CSS variable item with a fallback', ['var(--brand, serif)'], 'font-family: var(--brand, serif)', 'var(--brand, serif)'],
	])('keeps only a font-family that matches an item (%s)', async (_, items, style, expected) => {
		editor = createTestEditor({ plugins: { font }, buttonList: [['font']], font: { items } });
		await waitForEditorReady(editor);

		const html = `<p><span style="${style}">hi</span></p>`;
		const cleaned = editor.$.html.clean(html);
		expect(editor.$.html.clean(cleaned)).toBe(cleaned);

		const wysiwyg = editor.$.frameContext.get('wysiwyg');
		editor.$.html.set(html);
		expect((wysiwyg.querySelector('span')?.style.fontFamily || '').replace(/'/g, '"')).toBe(expected);
		expect(wysiwyg.textContent).toBe('hi');
	});
});
