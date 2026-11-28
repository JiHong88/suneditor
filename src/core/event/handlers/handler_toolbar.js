import { dom, env, keyCodeMap } from '../../../helper';

const { isMobile } = env;

/**
 * @typedef {import('../eventOrchestrator').default} EventManagerThis_handler_toolbar
 */

/**
 * @this {EventManagerThis_handler_toolbar}
 * @param {MouseEvent|FocusEvent} e - Event object
 */
export function ButtonsHandler(e) {
	const eventTarget = dom.query.getEventTarget(e);
	let target = eventTarget;

	const isInput = dom.check.isInputElement(target);
	if (e.type === 'focusin' && !isInput) return;

	if (this.$.store.mode.isBalloon && !this.$.context.get('toolbar_sub_main')?.contains(target)) {
		this._hideToolbar_sub();
	}

	if (isInput) {
		this.$.store.set('_preventBlur', false);
	} else if (!this.$.frameContext.get('wysiwyg').contains(this.$.selection.getNode())) {
		this.$.focusManager.focus();
	}

	if (dom.query.getParentElement(target, '.se-dropdown')) {
		e.stopPropagation();
		this.$.ui.preventToolbarHide(true);
	} else {
		let command = target.getAttribute('data-command');
		let className = target.className;

		while (target && !command && !/(se-menu-list|sun-editor-common|se-menu-tray)/.test(className)) {
			target = target.parentElement;
			command = target.getAttribute('data-command');
			className = target.className;
		}

		// toolbar input button
		if (isInput && /^INPUT$/i.test(target?.getAttribute('data-type'))) {
			if (!dom.check.isInputElement(eventTarget) || eventTarget.disabled) return;

			const plugin = this.$.plugins[command];
			if (!plugin) return;

			if (this.__inputPlugin && this.__inputPlugin.target !== eventTarget) {
				if (e.type !== 'focusin') return;
				EndInput.call(this, e);
			}

			const sameInput = this.__inputPlugin?.target === eventTarget;
			if (!sameInput) this.__removeInput();

			try {
				this.$.store.set('_preventBlur', true);
				this._inputFocus = true;

				if (sameInput) return;

				if (!this.$.store.get('hasFocus')) {
					this.applyTagEffect(this.$.store.get('_range')?.commonAncestorContainer);
				}

				this.__inputPlugin = {
					obj: plugin,
					target: eventTarget,
					value: eventTarget.value,
					active: false,
					composing: false,
				};
			} catch (error) {
				this.__removeInput();
				this.$.store.set('_lastSelectionNode', null);
				console.warn('[SunEditor.toolbar.inputInit]', error);
				return;
			}
		} else if (this.__inputPlugin) {
			EndInput.call(this, e);
			return;
		} else if (!this.$.frameContext.get('isCodeView')) {
			if (isMobile) {
				this.$.store.set('_preventBlur', true);
			} else {
				e.preventDefault();
				if (env.isGecko && command) {
					this.$.eventManager._injectActiveEvent(target);
				}
			}
		}

		if (command === this.$.menu.currentDropdownName || command === this.$.menu.currentContainerName) {
			e.stopPropagation();
		}
	}
}

/**
 * @this {EventManagerThis_handler_toolbar}
 * @param {CompositionEvent} e
 */
export function OnComposition_toolbar(e) {
	const input = this.__inputPlugin;
	if (input?.target !== dom.query.getEventTarget(e)) return;
	input.composing = e.type === 'compositionstart';
}

/**
 * @this {EventManagerThis_handler_toolbar}
 * @param {InputEvent} e
 */
export function OnInput_toolbar(e) {
	if (e.isComposing || this.__inputPlugin?.target !== dom.query.getEventTarget(e)) return;
	this.__runInputPlugin('toolbarInput', e, true);
}

/**
 * @this {EventManagerThis_handler_toolbar}
 * @param {KeyboardEvent} e
 */
export function OnKeyDown_toolbar(e) {
	const input = this.__inputPlugin;
	if (keyCodeMap.isComposing(e) || input?.target !== dom.query.getEventTarget(e) || input.composing) return;

	const enter = keyCodeMap.isEnter(e.code);
	this.__runInputPlugin('toolbarInputKeyDown', e, !enter);

	if (enter) {
		if (!e.defaultPrevented && input.target.value.trim() !== input.value) {
			this.__runInputPlugin('toolbarInputChange', e, false);
		}
		e.preventDefault();
		input.active = true;

		try {
			const range = this.$.store.get('_range');
			this.$.focusManager.focus();
			// Firefox: native focus from a toolbar input does not move the caret into an iframe editor
			if (range && this.$.frameOptions.get('iframe')) this.$.selection.setRange(range);
		} finally {
			input.active = false;
			this.__removeInput();
			this.applyTagEffect(this.$.store.get('_range')?.commonAncestorContainer);
		}
	}
}

/**
 * @this {EventManagerThis_handler_toolbar}
 * @param {FocusEvent} e
 */
export function OnBlur_toolbar(e) {
	const input = this.__inputPlugin;
	if (!input || input.active || input.target !== dom.query.getEventTarget(e)) return;

	const nextFocus = /** @type {HTMLElement} */ (e.relatedTarget);

	try {
		EndInput.call(this, e);
	} finally {
		if (typeof nextFocus?.focus === 'function' && !nextFocus.matches(':focus')) nextFocus.focus();
	}
}

/**
 * @this {EventManagerThis_handler_toolbar}
 * @description Commits a changed input value, ends the session and syncs the input with the editor selection.
 * @param {MouseEvent|FocusEvent} e
 */
function EndInput(e) {
	const input = this.__inputPlugin;

	try {
		if (input.target.value.trim() !== input.value) this.__runInputPlugin('toolbarInputChange', e, false);
	} finally {
		this.__removeInput();
		this.applyTagEffect(this.$.store.get('_range')?.commonAncestorContainer);
	}
}

/**
 * @this {EventManagerThis_handler_toolbar}
 * @param {MouseEvent} e - Event object
 */
export function OnClick_menuTray(e) {
	const eventTarget = dom.query.getEventTarget(e);
	const target = dom.query.getCommandTarget(eventTarget);
	if (!target) return;

	let t = target;
	let k = '';
	while (t && !/se-menu-tray/.test(t.className) && !k) {
		t = t.parentElement;
		k = t?.getAttribute('data-key');
	}
	if (!k) return;

	const plugin = this.$.plugins[k];
	if (!plugin || typeof plugin.action !== 'function') return;

	e.stopPropagation();
	plugin.action(target);
}

/**
 * @this {EventManagerThis_handler_toolbar}
 * @param {MouseEvent} e - Event object
 */
export function OnClick_toolbar(e) {
	const eventTarget = dom.query.getEventTarget(e);
	this.$.commandDispatcher.runFromTarget(eventTarget);
}
