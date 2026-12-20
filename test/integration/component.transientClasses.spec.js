/**
 * @fileoverview Selection classes are UI state, not content.
 * A figure left with `se-figure-selected` turns its hover cover off (`pointer-events: none`), so an
 * iframe (e.g. a YouTube video) took the mouse and the component could not be hover-selected.
 * It leaked through history snapshots (undo/redo), getContents, onChange data and content saved with it.
 */

import { createTestEditor, waitForEditorReady, destroyTestEditor } from '../__mocks__/editorIntegration';
import { image } from '../../src/plugins';

const IMG = '<img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" style="width:100px;height:100px">';
const CONTENT = `<p>a</p><div class="se-component se-image-container __se__float-none"><figure>${IMG}</figure></div><p>b</p>`;
const SELECTION_CLASS = /se-figure-selected|se-component-selected|se-figure-over-selected|se-selected-table-cell|se-selected-cell-focus/;
const tick = () => new Promise((r) => setTimeout(r, 0));

describe('Selection classes are left out of the content', () => {
	let editor;
	let onChange;
	const wysiwyg = () => editor.$.frameContext.get('wysiwyg');
	const figure = () => wysiwyg().querySelector('figure');

	beforeEach(async () => {
		onChange = jest.fn();
		editor = createTestEditor({ plugins: { image }, buttonList: [['image']], events: { onChange } });
		await waitForEditorReady(editor);
		editor.$.html.set(CONTENT);
	});

	afterEach(() => destroyTestEditor(editor));

	const select = async () => {
		editor.$.component.select(figure().querySelector('img'), 'image');
		await tick();
		expect(figure().classList.contains('se-figure-selected')).toBe(true);
	};

	it('does not restore se-figure-selected on undo of a step pushed while the figure was selected', async () => {
		await select();
		editor.$.history.push(false);
		editor.$.component.deselect();
		await tick();
		const p = wysiwyg().lastElementChild;
		p.textContent = 'bb';
		editor.$.history.push(false);

		editor.$.history.undo();
		await tick();

		expect(editor.$.component.isSelected).toBe(false);
		expect(figure().className).not.toMatch(SELECTION_CLASS);
	});

	it('leaves se-figure-selected out of getContents and onChange data while selected', async () => {
		await select();
		expect(editor.$.html.get()).not.toMatch(SELECTION_CLASS);

		onChange.mockClear();
		editor.$.history.push(false);
		await tick();
		const data = onChange.mock.calls.map((c) => c[0].data).join('');
		expect(onChange).toHaveBeenCalled();
		expect(data).not.toMatch(SELECTION_CLASS);
	});

	it('drops selection classes from content saved with them, keeping the other classes', () => {
		editor.$.html.set(
			`<p>a</p><div class="se-component se-image-container __se__float-none se-component-selected"><figure class="se-figure-selected se-figure-over-selected">${IMG}</figure></div>` +
				'<table><tbody><tr><td class="se-selected-table-cell se-selected-cell-focus se-selected-cell-focus-t"><div>c</div></td></tr></tbody></table>',
		);

		expect(wysiwyg().innerHTML).not.toMatch(SELECTION_CLASS);
		expect(figure().hasAttribute('class')).toBe(false);
		expect(wysiwyg().querySelector('.se-component').className).toBe('se-component se-image-container __se__float-none');
	});
});
