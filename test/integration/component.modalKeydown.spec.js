/**
 * @fileoverview A selected component must not handle keys typed into its open edit modal
 * (Backspace/Delete removed the component, Enter inserted a line instead of submitting).
 */

import { createTestEditor, waitForEditorReady, destroyTestEditor } from '../__mocks__/editorIntegration';
import { image } from '../../src/plugins';

describe('Component keydown while a modal is open', () => {
	let editor;
	let wysiwyg;

	const press = (target, code) =>
		target.dispatchEvent(new KeyboardEvent('keydown', { code, key: code, bubbles: true, cancelable: true }));

	beforeEach(async () => {
		editor = createTestEditor({ plugins: { image }, buttonList: [['image']] });
		await waitForEditorReady(editor);
		wysiwyg = editor.$.frameContext.get('wysiwyg');
		editor.$.html.set('<p>a</p><figure><img src="https://example.com/a.png"></figure><p>b</p>');
		editor.$.component.select(wysiwyg.querySelector('img'), 'image');
		// select() binds its global key listener on the next tick
		await new Promise((r) => setTimeout(r, 0));
	});

	afterEach(() => {
		destroyTestEditor(editor);
	});

	it('still removes the selected component on Backspace when no modal is open', async () => {
		press(document.body, 'Backspace');
		await new Promise((r) => setTimeout(r, 0));
		expect(wysiwyg.querySelector('img')).toBeNull();
	});

	it.each(['Backspace', 'Delete', 'Enter'])('ignores %s typed into the edit modal', async (code) => {
		const plugin = editor.$.plugins.image;
		plugin.open();
		expect(plugin.modal.isUpdate).toBe(true);

		const before = wysiwyg.innerHTML;
		const event = new KeyboardEvent('keydown', { code, key: code, bubbles: true, cancelable: true });
		plugin.modal.form.querySelector('._se_size_x').dispatchEvent(event);
		await new Promise((r) => setTimeout(r, 0));

		expect(wysiwyg.querySelector('img')).not.toBeNull();
		expect(wysiwyg.innerHTML).toBe(before);
		if (code !== 'Enter') expect(event.defaultPrevented).toBe(false);
	});
});
