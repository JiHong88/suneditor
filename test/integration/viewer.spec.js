/**
 * @fileoverview Integration tests for Viewer (codeView, fullScreen, showBlocks)
 * Tests src/core/logic/panel/viewer.js through real editor instance
 */

import { markdown } from '../../src/helper';
import { image } from '../../src/plugins';

import { createTestEditor, waitForEditorReady, destroyTestEditor } from '../__mocks__/editorIntegration';

describe('Viewer Integration Tests', () => {
	let editor;

	beforeEach(async () => {
		editor = createTestEditor({
			buttonList: [['codeView', 'markdownView', 'fullScreen', 'showBlocks']],
		});
		await waitForEditorReady(editor);
	});

	afterEach(() => {
		destroyTestEditor(editor);
	});

	describe('markdownView', () => {
		it.each([
			'Read the **Rules**. Then set `title` (max 100).\n\n- Set `title` (max 100).\n- Use **bold** here.\n\n5. Fifth step.\n6. Sixth step.\n',
			'0. Zero\n1. One\n\nParagraph.\n\n3. Three\n4. Four\n',
			'```\n{\n  "a": 1\n}\n```\n',
			'```js\nconst a = 1;\n\nif (a) {\n  b();\n}\n```\n',
		])('preserves text and list starts across three view toggles: %s', (md) => {
			editor.$.html.set(markdown.markdownToHtml(md));
			for (let i = 0; i < 3; i++) {
				editor.$.viewer.markdownView(true);
				expect(editor.$.frameContext.get('markdown').value).toBe(md);
				editor.$.viewer.markdownView(false);
			}
		});

		it.each([
			'<ol start="-2"><li>First</li><li>Next</li></ol>',
			'<ul><li>Parent<ol start="-2"><li>Nested</li></ol></li></ul>',
		])('preserves negative list starts across view toggles: %s', (html) => {
			editor.$.html.set(html);
			const expected = editor.$.frameContext.get('wysiwyg').innerHTML;
			for (let i = 0; i < 3; i++) {
				editor.$.viewer.markdownView(true);
				editor.$.viewer.markdownView(false);
				expect(editor.$.frameContext.get('wysiwyg').innerHTML).toBe(expected);
			}
		});

		it('turns a soft line break into a space instead of joining the words', () => {
			editor.$.html.set(markdown.markdownToHtml('LINE ONE\nLine two'));
			expect(editor.$.html.get()).toBe('<p>LINE ONE Line two</p>');
		});

		it('still honors an explicit start attribute blacklist', async () => {
			const filteredEditor = createTestEditor({ attributeBlacklist: { ol: 'start' } });
			try {
				await waitForEditorReady(filteredEditor);
				filteredEditor.$.html.set('<ol start="5"><li>Item</li></ol>');
				expect(filteredEditor.$.frameContext.get('wysiwyg').querySelector('ol').hasAttribute('start')).toBe(false);
			} finally {
				destroyTestEditor(filteredEditor);
			}
		});
	});

	describe('codeView', () => {
		it.each([
			'<pre>a<br>b<br>  c</pre>',
			'<pre><strong>a</strong><br>b <em>c<br></em>d<br><br></pre>',
			'<blockquote><pre>a<br><br></pre></blockquote><p>a<br>b</p>',
		])('keeps the rows of a PRE across code view toggles: %s', (html) => {
			editor.$.html.set(html);
			const expected = editor.$.html.get();
			for (let i = 0; i < 3; i++) {
				editor.$.viewer.codeView(true);
				editor.$.viewer.codeView(false);
				expect(editor.$.html.get()).toBe(expected);
			}
		});

		it('should toggle code view on', () => {
			editor.$.viewer.codeView(true);
			expect(editor.$.frameContext.get('isCodeView')).toBe(true);
		});

		it('should toggle code view off', () => {
			editor.$.viewer.codeView(true);
			editor.$.viewer.codeView(false);
			expect(editor.$.frameContext.get('isCodeView')).toBe(false);
		});

		it('should toggle code view with undefined (toggle)', () => {
			editor.$.viewer.codeView();
			expect(editor.$.frameContext.get('isCodeView')).toBe(true);
			editor.$.viewer.codeView();
			expect(editor.$.frameContext.get('isCodeView')).toBe(false);
		});

		it('should not re-toggle when same value is passed', () => {
			editor.$.viewer.codeView(true);
			// Calling again with true should be no-op
			editor.$.viewer.codeView(true);
			expect(editor.$.frameContext.get('isCodeView')).toBe(true);
		});

		it('should hide wysiwyg frame when code view is on', () => {
			editor.$.viewer.codeView(true);
			const wysiwygFrame = editor.$.frameContext.get('wysiwygFrame');
			expect(wysiwygFrame.style.display).toBe('none');
		});

		it('should show code wrapper when code view is on', () => {
			editor.$.viewer.codeView(true);
			const codeWrapper = editor.$.frameContext.get('codeWrapper');
			expect(codeWrapper.style.display).not.toBe('none');
		});

		it('should add se-source-view-status class to wrapper when on', () => {
			editor.$.viewer.codeView(true);
			const wrapper = editor.$.frameContext.get('wrapper');
			expect(wrapper.classList.contains('se-source-view-status')).toBe(true);
		});

		it('should remove se-source-view-status class from wrapper when off', () => {
			editor.$.viewer.codeView(true);
			editor.$.viewer.codeView(false);
			const wrapper = editor.$.frameContext.get('wrapper');
			expect(wrapper.classList.contains('se-source-view-status')).toBe(false);
		});

		it('should show wysiwyg and hide code when code view turns off', () => {
			editor.$.viewer.codeView(true);
			editor.$.viewer.codeView(false);
			const wysiwygFrame = editor.$.frameContext.get('wysiwygFrame');
			expect(wysiwygFrame.style.display).toBe('block');
		});

		describe('a selected component', () => {
			let compEditor;
			const IMG = '<img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" style="width:100px;height:100px">';

			beforeEach(async () => {
				compEditor = createTestEditor({ plugins: { image }, buttonList: [['image', 'codeView']] });
				await waitForEditorReady(compEditor);
				compEditor.$.html.set(`<p>a</p><div class="se-component se-image-container __se__float-none"><figure>${IMG}</figure></div><p>b</p>`);
				compEditor.$.component.select(compEditor.$.frameContext.get('wysiwyg').querySelector('img'), 'image');
				await new Promise((r) => setTimeout(r, 0));
			});

			afterEach(() => destroyTestEditor(compEditor));

			const container = () => compEditor.$.frameContext.get('wysiwyg').querySelector('.se-component');

			it('leaves its selection class out of the code and the content after a code view round trip', async () => {
				expect(container().classList.contains('se-component-selected')).toBe(true);

				compEditor.$.viewer.codeView(true);
				expect(compEditor.$.viewer._getCodeView()).not.toMatch(/se-component-selected/);
				compEditor.$.viewer.codeView(false);
				await new Promise((r) => setTimeout(r, 0));

				expect(container().classList.contains('se-component-selected')).toBe(false);
				// the stale class made hover selection skip the component
				compEditor.$.component.hoverSelect(compEditor.$.frameContext.get('wysiwyg').querySelector('img'));
				expect(compEditor.$.component.isSelected).toBe(true);
			});

			it('leaves its selection class out of getContents while it stays selected', () => {
				expect(compEditor.$.html.get()).not.toMatch(/se-component-selected/);
				expect(compEditor.$.html.get()).toMatch(/class="se-component se-image-container __se__float-none"/);
				expect(container().classList.contains('se-component-selected')).toBe(true);
			});
		});
	});

	describe('fullScreen', () => {
		it('should toggle full screen on', () => {
			editor.$.viewer.fullScreen(true);
			expect(editor.$.frameContext.get('isFullScreen')).toBe(true);
		});

		it('should toggle full screen off', () => {
			editor.$.viewer.fullScreen(true);
			editor.$.viewer.fullScreen(false);
			expect(editor.$.frameContext.get('isFullScreen')).toBe(false);
		});

		it('should toggle with undefined', () => {
			editor.$.viewer.fullScreen();
			expect(editor.$.frameContext.get('isFullScreen')).toBe(true);
			editor.$.viewer.fullScreen();
			expect(editor.$.frameContext.get('isFullScreen')).toBe(false);
		});

		it('should not re-toggle when same value is passed', () => {
			editor.$.viewer.fullScreen(false);
			expect(editor.$.frameContext.get('isFullScreen')).toBe(false);
		});

		it('should set position fixed on topArea when full screen on', () => {
			editor.$.viewer.fullScreen(true);
			const topArea = editor.$.frameContext.get('topArea');
			expect(topArea.style.position).toBe('fixed');
		});

		it('should restore topArea styles when full screen off', () => {
			const topArea = editor.$.frameContext.get('topArea');
			const originalCss = topArea.style.cssText;
			editor.$.viewer.fullScreen(true);
			editor.$.viewer.fullScreen(false);
			expect(topArea.style.position).not.toBe('fixed');
		});

		it('should set body overflow to hidden when full screen', () => {
			editor.$.viewer.fullScreen(true);
			expect(document.body.style.overflow).toBe('hidden');
		});

		it('should restore body overflow when exiting full screen', () => {
			const originalOverflow = document.body.style.overflow;
			editor.$.viewer.fullScreen(true);
			editor.$.viewer.fullScreen(false);
			expect(document.body.style.overflow).toBe(originalOverflow);
		});
	});

	describe('showBlocks', () => {
		it('should toggle show blocks on', () => {
			editor.$.viewer.showBlocks(true);
			expect(editor.$.frameContext.get('isShowBlocks')).toBe(true);
		});

		it('should toggle show blocks off', () => {
			editor.$.viewer.showBlocks(true);
			editor.$.viewer.showBlocks(false);
			expect(editor.$.frameContext.get('isShowBlocks')).toBe(false);
		});

		it('should toggle with undefined', () => {
			editor.$.viewer.showBlocks();
			expect(editor.$.frameContext.get('isShowBlocks')).toBe(true);
			editor.$.viewer.showBlocks();
			expect(editor.$.frameContext.get('isShowBlocks')).toBe(false);
		});

		it('should add se-show-block class to wysiwyg when on', () => {
			editor.$.viewer.showBlocks(true);
			const wysiwyg = editor.$.frameContext.get('wysiwyg');
			expect(wysiwyg.classList.contains('se-show-block')).toBe(true);
		});

		it('should remove se-show-block class from wysiwyg when off', () => {
			editor.$.viewer.showBlocks(true);
			editor.$.viewer.showBlocks(false);
			const wysiwyg = editor.$.frameContext.get('wysiwyg');
			expect(wysiwyg.classList.contains('se-show-block')).toBe(false);
		});
	});

	describe('combined operations', () => {
		it('should handle code view inside full screen', () => {
			editor.$.viewer.fullScreen(true);
			editor.$.viewer.codeView(true);
			expect(editor.$.frameContext.get('isFullScreen')).toBe(true);
			expect(editor.$.frameContext.get('isCodeView')).toBe(true);

			// Code area should have 100% height in full screen
			const codeFrame = editor.$.frameContext.get('code');
			if (codeFrame) {
				expect(codeFrame.style.height).toBe('100%');
			}
		});

		it('should handle exiting code view while in full screen', () => {
			editor.$.viewer.fullScreen(true);
			editor.$.viewer.codeView(true);
			editor.$.viewer.codeView(false);
			expect(editor.$.frameContext.get('isFullScreen')).toBe(true);
			expect(editor.$.frameContext.get('isCodeView')).toBe(false);
		});

		it('should handle show blocks with other modes', () => {
			editor.$.viewer.showBlocks(true);
			editor.$.viewer.fullScreen(true);
			expect(editor.$.frameContext.get('isShowBlocks')).toBe(true);
			expect(editor.$.frameContext.get('isFullScreen')).toBe(true);
		});
	});
});
