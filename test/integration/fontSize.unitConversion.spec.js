/**
 * @fileoverview A font-size in a unit outside `fontSizeUnits` is converted to the first allowed unit on clean.
 */

import { createTestEditor, waitForEditorReady, destroyTestEditor } from '../__mocks__/editorIntegration';
import { fontSize } from '../../src/plugins';

describe('FontSize plugin - unit conversion on clean', () => {
	let editor;

	afterEach(() => {
		if (editor) destroyTestEditor(editor);
		editor = null;
	});

	it.each([
		['120%', '19px'],
		['80%', '13px'],
		['1.5em', '1.5em'], // allowed unit: kept as is
	])('cleans font-size: %s to %s', async (size, expected) => {
		editor = createTestEditor({ plugins: { fontSize }, buttonList: [['fontSize']] });
		await waitForEditorReady(editor);

		const cleaned = editor.$.html.clean(`<p><span style="font-size: ${size};">text</span></p>`);
		expect(cleaned).toContain(`font-size: ${expected}`);
	});
});
