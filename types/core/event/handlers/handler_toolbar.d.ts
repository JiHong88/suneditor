import type {} from '../../../typedef';
/**
 * @typedef {import('../eventOrchestrator').default} EventManagerThis_handler_toolbar
 */
/**
 * @this {EventManagerThis_handler_toolbar}
 * @param {MouseEvent|FocusEvent} e - Event object
 */
export function ButtonsHandler(this: import('../eventOrchestrator').default, e: MouseEvent | FocusEvent): void;
export class ButtonsHandler {
	/**
	 * @typedef {import('../eventOrchestrator').default} EventManagerThis_handler_toolbar
	 */
	/**
	 * @this {EventManagerThis_handler_toolbar}
	 * @param {MouseEvent|FocusEvent} e - Event object
	 */
	constructor(this: import('../eventOrchestrator').default, e: MouseEvent | FocusEvent);
	_inputFocus: boolean;
	__inputPlugin: {
		obj: any;
		target: HTMLInputElement;
		value: string;
		active: boolean;
		composing: boolean;
	};
}
/**
 * @this {EventManagerThis_handler_toolbar}
 * @param {CompositionEvent} e
 */
export function OnComposition_toolbar(this: import('../eventOrchestrator').default, e: CompositionEvent): void;
/**
 * @this {EventManagerThis_handler_toolbar}
 * @param {InputEvent} e
 */
export function OnInput_toolbar(this: import('../eventOrchestrator').default, e: InputEvent): void;
/**
 * @this {EventManagerThis_handler_toolbar}
 * @param {KeyboardEvent} e
 */
export function OnKeyDown_toolbar(this: import('../eventOrchestrator').default, e: KeyboardEvent): void;
/**
 * @this {EventManagerThis_handler_toolbar}
 * @param {FocusEvent} e
 */
export function OnBlur_toolbar(this: import('../eventOrchestrator').default, e: FocusEvent): void;
/**
 * @this {EventManagerThis_handler_toolbar}
 * @param {MouseEvent} e - Event object
 */
export function OnClick_menuTray(this: import('../eventOrchestrator').default, e: MouseEvent): void;
/**
 * @this {EventManagerThis_handler_toolbar}
 * @param {MouseEvent} e - Event object
 */
export function OnClick_toolbar(this: import('../eventOrchestrator').default, e: MouseEvent): void;
export type EventManagerThis_handler_toolbar = import('../eventOrchestrator').default;
