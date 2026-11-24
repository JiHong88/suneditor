/**
 * @fileoverview Backspace/Delete of the last character of a text style element (#1731):
 * `getEmptiedTextStyle` (decision), `del.textStyle.remove` (effect) and the rule branches.
 */

import { getEmptiedTextStyle } from '../../../../../src/core/event/effects/ruleHelpers';
import effects from '../../../../../src/core/event/effects/keydown.registry';
import { reduceBackspaceDown } from '../../../../../src/core/event/rules/keydown.rule.backspace';
import { reduceDeleteDown } from '../../../../../src/core/event/rules/keydown.rule.delete';

const TEXT_STYLE = /^(strong|span|font|b|var|i|em|u|ins|s|strike|del|sub|sup|mark|a|label|code|summary)$/i;

function setup(html) {
	const line = document.createElement('p');
	line.innerHTML = html;
	document.body.appendChild(line);
	const ports = {
		format: {
			isTextStyleNode: (n) => n?.nodeType === 1 && TEXT_STYLE.test(n.nodeName),
			isLine: (n) => /^(P|LI)$/i.test(n?.nodeName),
			isBlock: (n) => /^(UL|OL)$/i.test(n?.nodeName),
		},
		component: { is: (n) => !!n?.classList?.contains('se-component') },
		selection: { setRange: jest.fn() },
	};
	return { line, ports };
}

function textOf(line, text) {
	const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
	let n;
	while ((n = walker.nextNode())) if (n.data.includes(text)) return n;
	throw new Error(text);
}

function caret(node, offset) {
	const r = document.createRange();
	r.setStart(node, offset);
	r.collapse(true);
	return r;
}

afterEach(() => {
	document.body.innerHTML = '';
});

describe('getEmptiedTextStyle', () => {
	it.each([
		['Backspace inside the element', 'ab<u>h</u>cd', 'h', 1, 'front', 'U'],
		['Backspace from the next text start', 'ab<u>h</u>cd', 'cd', 0, 'front', 'U'],
		['Delete inside the element', 'ab<u>h</u>cd', 'h', 0, 'end', 'U'],
		['Delete from the previous text end', 'ab<u>h</u>cd', 'ab', 2, 'end', 'U'],
		['zero-width padding is ignored', 'ab<u>​h​</u>', 'h', 2, 'front', 'U'],
		['nested elements: the outermost one', 'ab<strong><u>h</u></strong>', 'h', 1, 'front', 'STRONG'],
		['nested, the outer one holds more: the inner one', 'ab<strong>x<u>h</u></strong>', 'h', 1, 'front', 'U'],
		['a colored span', 'ab<span style="color:red">h</span>', 'h', 1, 'front', 'SPAN'],
		['one astral code point', 'ab<u>\u{1F600}</u>', '\u{1F600}', 2, 'front', 'U'],
	])('%s', (_, html, text, offset, edge, tag) => {
		const { line, ports } = setup(html);
		const el = getEmptiedTextStyle(ports, caret(textOf(line, text), offset), line, edge);
		expect(el?.nodeName).toBe(tag);
	});

	it.each([
		['more than one character left', 'ab<u>hi</u>', 'hi', 2, 'front'],
		['plain text', 'abc', 'abc', 3, 'front'],
		['the deleted character is outside the element (Backspace at its start)', 'ab<u>h</u>', 'h', 0, 'front'],
		['the deleted character is outside the element (Delete at its end)', '<u>h</u>cd', 'h', 1, 'end'],
		['a <br> in between', 'ab<u>h</u><br>cd', 'cd', 0, 'front'],
		['a component', 'ab<span class="se-component">h</span>', 'h', 1, 'front'],
		['a multi code point character', 'ab<u>é</u>', 'é', 2, 'front'],
		['a long text (rejected by length)', 'ab<u>' + 'x'.repeat(50) + '</u>', 'xxx', 50, 'front'],
	])('null: %s', (_, html, text, offset, edge) => {
		const { line, ports } = setup(html);
		expect(getEmptiedTextStyle(ports, caret(textOf(line, text), offset), line, edge)).toBeNull();
	});

	it('null when the caret is not in a text node', () => {
		const { line, ports } = setup('ab<u>h</u>');
		expect(getEmptiedTextStyle(ports, caret(line, 1), line, 'front')).toBeNull();
	});
});

describe('del.textStyle.remove', () => {
	const run = (ports, el) => effects['del.textStyle.remove']({ ports }, { el });

	it('places the caret at the end of the preceding text', () => {
		const { line, ports } = setup('ab<u>h</u>cd');
		run(ports, line.querySelector('u'));
		expect(line.innerHTML).toBe('abcd');
		const ab = line.firstChild;
		expect(ports.selection.setRange).toHaveBeenCalledWith(ab, 2, ab, 2);
	});

	it('descends into a preceding style element', () => {
		const { line, ports } = setup('<strong>ab</strong><u>h</u>');
		run(ports, line.querySelector('u'));
		const ab = line.querySelector('strong').firstChild;
		expect(ports.selection.setRange).toHaveBeenCalledWith(ab, 2, ab, 2);
	});

	it('at the start of the following text when nothing precedes it', () => {
		const { line, ports } = setup('<u>h</u>cd');
		run(ports, line.querySelector('u'));
		expect(ports.selection.setRange).toHaveBeenCalledWith(line.firstChild, 0, line.firstChild, 0);
	});

	it('an emptied soft-break row keeps a <br>', () => {
		const { line, ports } = setup('ab<br><u>h</u>');
		run(ports, line.querySelector('u'));
		expect(line.innerHTML).toBe('ab<br><br>');
		expect(ports.selection.setRange).toHaveBeenCalledWith(line.lastChild, 0, line.lastChild, 0);
	});

	it('an emptied line keeps a <br>', () => {
		const { line, ports } = setup('<u>h</u>');
		run(ports, line.querySelector('u'));
		expect(line.innerHTML).toBe('<br>');
		expect(ports.selection.setRange).toHaveBeenCalledWith(line.firstChild, 0, line.firstChild, 0);
	});

	it('an emptied row before a <br> uses that <br>', () => {
		const { line, ports } = setup('<u>h</u><br>');
		run(ports, line.querySelector('u'));
		expect(line.innerHTML).toBe('<br>');
		expect(ports.selection.setRange).toHaveBeenCalledWith(line.firstChild, 0, line.firstChild, 0);
	});

	it('a list cell row before a nested list keeps a <br>', () => {
		const ul = document.createElement('ul');
		ul.innerHTML = '<li><u>h</u><ul><li>c</li></ul></li>';
		document.body.appendChild(ul);
		const { ports } = setup('');
		const li = ul.firstChild;
		run(ports, li.querySelector('u'));
		expect(li.innerHTML).toBe('<br><ul><li>c</li></ul>');
		expect(ports.selection.setRange).toHaveBeenCalledWith(li.firstChild, 0, li.firstChild, 0);
	});

	it.each([
		['a link', '<a href="#">link</a><u>h</u>'],
		['a non-editable element', '<span contenteditable="false">tag</span><u>h</u>'],
	])('does not put the caret into %s', (_, html) => {
		const { line, ports } = setup(html);
		run(ports, line.querySelector('u'));
		const zws = line.lastChild;
		expect(zws.nodeType).toBe(3);
		expect(zws.data).toBe('\u200B');
		expect(ports.selection.setRange).toHaveBeenCalledWith(zws, 1, zws, 1);
	});
});

describe('Backspace / Delete rules', () => {
	const ctxOf = (line, range) => ({
		fc: new Map([['wysiwyg', line.parentNode]]),
		options: new Map([['_rtl', false]]),
		range,
		formatEl: line,
		selectionNode: range.startContainer,
		e: { preventDefault: jest.fn(), stopPropagation: jest.fn() },
		ctrl: false,
		alt: false,
	});
	const rulePorts = (ports) => ({
		...ports,
		format: {
			...ports.format,
			isLine: (n) => n?.nodeName === 'P',
			isNormalLine: (n) => n?.nodeName === 'P',
			isBrLine: () => false,
			isClosureBlock: () => false,
			isClosureBrLine: () => false,
			isEdgeLine: () => false,
			getLine: (n) => n?.parentElement?.closest?.('p') || null,
			getBlock: () => null,
		},
		component: { ...ports.component, get: () => null },
	});

	it('Backspace emits the removal, prevented, with history', () => {
		const { line, ports } = setup('ab<u>h</u>');
		const actions = [];
		expect(reduceBackspaceDown(actions, rulePorts(ports), ctxOf(line, caret(textOf(line, 'h'), 1)))).toBe(false);
		const types = actions.map((a) => a.t);
		expect(types).toEqual(expect.arrayContaining(['event.prevent.stop', 'del.textStyle.remove', 'history.push']));
		// delayed: merged with the surrounding keystrokes like a native deletion
		expect(actions.find((a) => a.t === 'history.push').p).toBe(true);
		expect(actions.find((a) => a.t === 'del.textStyle.remove').p.el).toBe(line.querySelector('u'));
	});

	it('Delete emits the removal', () => {
		const { line, ports } = setup('ab<u>h</u>cd');
		const actions = [];
		expect(reduceDeleteDown(actions, rulePorts(ports), ctxOf(line, caret(textOf(line, 'ab'), 2)))).toBe(false);
		expect(actions.find((a) => a.t === 'del.textStyle.remove').p.el).toBe(line.querySelector('u'));
	});

	it.each(['ctrl', 'alt'])('word/line deletion with %s stays native', (key) => {
		const { line, ports } = setup('ab<u>h</u>');
		const actions = [];
		const ctx = { ...ctxOf(line, caret(textOf(line, 'h'), 1)), [key]: true };
		reduceBackspaceDown(actions, rulePorts(ports), ctx);
		expect(actions.some((a) => a.t === 'del.textStyle.remove')).toBe(false);
	});

	it('a <summary> is not removed', () => {
		const { line, ports } = setup('<summary>h</summary>');
		expect(getEmptiedTextStyle(ports, caret(textOf(line, 'h'), 1), line, 'front')).toBeNull();
	});

	it('Backspace in longer styled text stays native', () => {
		const { line, ports } = setup('ab<u>hi</u>');
		const actions = [];
		expect(reduceBackspaceDown(actions, rulePorts(ports), ctxOf(line, caret(textOf(line, 'hi'), 2)))).toBe(true);
		expect(actions.some((a) => a.t === 'del.textStyle.remove')).toBe(false);
	});
});
