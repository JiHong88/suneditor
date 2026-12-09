/**
 * @fileoverview Image plugin options that were ignored or partly applied:
 * - `canResize: false` kept a stale block/inline state in the edit modal
 * - `controls` without `align` showed the align radios again
 * - `linkEnableFileUpload` was never read
 * - `canResize: false` edits wiped a mirrored image's transform
 * - `percentageOnlySize` showed `50%` in a number input (empty on edit) and applied heights
 */

import { createTestEditor, waitForEditorReady, destroyTestEditor } from '../__mocks__/editorIntegration';
import { image, link } from '../../src/plugins';

describe('Image plugin options', () => {
	let editor;

	const setup = async (options) => {
		editor = createTestEditor({ plugins: { link, image }, buttonList: [['link', 'image']], ...options });
		await waitForEditorReady(editor);
		return editor.$.frameContext.get('wysiwyg');
	};

	const editSelected = async (img) => {
		const plugin = editor.$.plugins.image;
		editor.$.component.select(img, 'image');
		plugin.componentEdit();
		expect(plugin.modal.isUpdate).toBe(true);
		await plugin.modalAction();
		return plugin;
	};

	afterEach(() => {
		if (editor) destroyTestEditor(editor);
		editor = null;
	});

	describe('canResize: false', () => {
		it('syncs the block/inline state with the selected inline image', async () => {
			const wysiwyg = await setup({ image: { canResize: false } });
			editor.$.html.set('<p>a</p><figure><img src="https://example.com/a.png"></figure><p>b</p>');

			const plugin = editor.$.plugins.image;
			plugin.figure.convertAsFormat(wysiwyg.querySelector('img'), 'inline');
			const img = wysiwyg.querySelector('img');
			expect(editor.$.component.isInline(img.parentElement)).toBe(true);

			editor.$.component.select(img, 'image');
			expect(plugin.as).toBe('inline');

			await editSelected(img);
			const after = wysiwyg.querySelector('img');
			expect(wysiwyg.querySelector('figure')).toBeNull();
			expect(editor.$.component.isInline(after.parentElement)).toBe(true);
		});

		it('keeps the mirror transform when only the alt text is edited', async () => {
			const wysiwyg = await setup({ image: { canResize: false, defaultWidth: '300px', defaultHeight: '200px' } });
			editor.$.html.set(
				'<figure><img src="https://example.com/a.png" style="width: 300px; height: 200px;" data-se-size="300px,200px"></figure>',
			);

			const img = wysiwyg.querySelector('img');
			img.style.transform = 'rotate(0deg) rotateY(180deg)';

			const plugin = editor.$.plugins.image;
			editor.$.component.select(img, 'image');
			plugin.componentEdit();
			plugin.altText.value = 'changed';
			await plugin.modalAction();

			const after = wysiwyg.querySelector('img');
			expect(after.alt).toBe('changed');
			expect(after.style.transform).toContain('rotateY(180deg)');
		});

		it('keeps the mirror transform and size when a caption is added', async () => {
			const wysiwyg = await setup({ image: { canResize: false } });
			editor.$.html.set(
				'<figure><img src="https://example.com/a.png" style="width: 300px; height: 200px;" data-se-size="300px,200px"></figure>',
			);

			const img = wysiwyg.querySelector('img');
			img.style.transform = 'rotate(0deg) rotateY(180deg)';

			const plugin = editor.$.plugins.image;
			editor.$.component.select(img, 'image');
			plugin.componentEdit();
			plugin.captionCheckEl.checked = true;
			await plugin.modalAction();

			const after = wysiwyg.querySelector('img');
			expect(wysiwyg.querySelector('figcaption')).not.toBeNull();
			expect(after.style.transform).toContain('rotateY(180deg)');
			expect(after.style.width).toBe('300px');
			expect(after.style.height).toBe('200px');
		});
	});

	describe('controls without align', () => {
		it('keeps the align radios hidden on open and on block image select', async () => {
			const wysiwyg = await setup({ image: { controls: [['as', 'edit', 'copy', 'remove']] } });
			const plugin = editor.$.plugins.image;
			expect(plugin.alignForm.style.display).toBe('none');

			plugin.open();
			expect(plugin.alignForm.style.display).toBe('none');
			plugin.modal.close();

			editor.$.html.set('<figure><img src="https://example.com/a.png"></figure>');
			editor.$.component.select(wysiwyg.querySelector('img'), 'image');
			expect(plugin.as).toBe('block');
			expect(plugin.alignForm.style.display).toBe('none');
		});

		it('still shows the align radios when align is in the controls', async () => {
			await setup({});
			const plugin = editor.$.plugins.image;
			plugin.open();
			expect(plugin.alignForm.style.display).toBe('');
		});
	});

	describe('percentageOnlySize', () => {
		const PCT_IMG =
			'<div class="se-component se-image-container __se__float-none" style="width: 50%;"><figure style="width: 100%;"><img src="https://example.com/a.png" style="width: 100%;" data-se-size="50%,auto"></figure></div>';

		it('shows the percentage as a number on edit and keeps it on submit', async () => {
			const wysiwyg = await setup({ image: { percentageOnlySize: true } });
			editor.$.html.set(PCT_IMG);

			const plugin = editor.$.plugins.image;
			editor.$.component.select(wysiwyg.querySelector('img'), 'image');
			plugin.componentEdit();
			expect(plugin.sizeService.getInputSize().w).toBe('50');

			await plugin.modalAction();
			const container = wysiwyg.querySelector('img').closest('.se-component');
			expect(container.style.width).toBe('50%');
		});

		it('applies no height, even with a typed (hidden) height or defaultHeight', async () => {
			const wysiwyg = await setup({ image: { percentageOnlySize: true, defaultHeight: '200px' } });
			editor.$.html.set(PCT_IMG);

			const plugin = editor.$.plugins.image;
			editor.$.component.select(wysiwyg.querySelector('img'), 'image');
			plugin.componentEdit();
			plugin.modal.form.querySelector('._se_size_x').value = '30';
			plugin.modal.form.querySelector('._se_size_y').value = '300px';
			await plugin.modalAction();

			const img = wysiwyg.querySelector('img');
			expect(img.closest('.se-component').style.width).toBe('30%');
			expect(img.style.height).not.toMatch(/px$/);
			expect(img.closest('figure').style.height).not.toMatch(/px$/);
		});
	});

	describe('linkEnableFileUpload', () => {
		it('follows the link plugin upload setting by default', async () => {
			await setup({ link: { uploadUrl: '/up' } });
			expect(editor.$.plugins.image.anchor.input).toBeTruthy();
		});

		it('disables the image link tab upload when false', async () => {
			await setup({ link: { uploadUrl: '/up' }, image: { linkEnableFileUpload: false } });
			expect(editor.$.plugins.link.anchor.input).toBeTruthy();
			expect(editor.$.plugins.image.anchor.input).toBeUndefined();
		});

		it('does not enable upload without the link plugin uploadUrl', async () => {
			await setup({ image: { linkEnableFileUpload: true } });
			expect(editor.$.plugins.image.anchor.input).toBeUndefined();
		});
	});
});
