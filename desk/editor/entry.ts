// The editor of the desk: CodeMirror 6, bundled once into client/vendor/codemirror.js (bun build). Colours come from the desk's own 16.
import { basicSetup } from 'codemirror';
import { EditorState } from '@codemirror/state';
import type { Extension } from '@codemirror/state';
import { EditorView, keymap } from '@codemirror/view';
import { indentWithTab } from '@codemirror/commands';
import { HighlightStyle, StreamLanguage, syntaxHighlighting } from '@codemirror/language';
import { highlightCode, tagHighlighter, tags as t } from '@lezer/highlight';
import { javascript } from '@codemirror/lang-javascript';
import { python } from '@codemirror/lang-python';
import { rust } from '@codemirror/lang-rust';
import { json } from '@codemirror/lang-json';
import { markdown } from '@codemirror/lang-markdown';
import { html } from '@codemirror/lang-html';
import { css } from '@codemirror/lang-css';
import { yaml } from '@codemirror/lang-yaml';
import { sql } from '@codemirror/lang-sql';
import { go } from '@codemirror/lang-go';
import { cpp } from '@codemirror/lang-cpp';
import { java } from '@codemirror/lang-java';
import { dart, kotlin, csharp, scala } from '@codemirror/legacy-modes/mode/clike';
import { shell } from '@codemirror/legacy-modes/mode/shell';
import { toml } from '@codemirror/legacy-modes/mode/toml';
import { swift } from '@codemirror/legacy-modes/mode/swift';
import { ruby } from '@codemirror/legacy-modes/mode/ruby';
import { dockerFile } from '@codemirror/legacy-modes/mode/dockerfile';

const old = (m: Parameters<typeof StreamLanguage.define>[0]) => () => StreamLanguage.define(m);
const LANG: Record<string, () => Extension> = {
  ts: () => javascript({ typescript: true }), tsx: () => javascript({ typescript: true, jsx: true }), js: () => javascript(), jsx: () => javascript({ jsx: true }), py: python, rs: rust, json, md: markdown, mdx: markdown, html, vue: html, svelte: html, css, scss: css,
  yml: yaml, yaml, sql, go, c: cpp, h: cpp, cc: cpp, cpp, hpp: cpp, java, dart: old(dart), kt: old(kotlin), cs: old(csharp), scala: old(scala), sh: old(shell), zsh: old(shell), bash: old(shell), toml: old(toml), swift: old(swift), rb: old(ruby), dockerfile: old(dockerFile),
};
LANG.mts = LANG.cts = LANG.ts!; LANG.mjs = LANG.cjs = LANG.js!; LANG.jsonc = LANG.json!; LANG.htm = LANG.html!;
const langOf = (file: string): Extension => { const name = file.slice(file.lastIndexOf('/') + 1).toLowerCase(); return LANG[name.includes('.') ? name.slice(name.lastIndexOf('.') + 1) : name]?.() ?? []; };

const colours = HighlightStyle.define([
  { tag: [t.keyword, t.modifier, t.operatorKeyword, t.controlKeyword], color: '#FF8CFF' }, { tag: [t.string, t.special(t.string), t.regexp], color: '#7DFF7D' }, { tag: [t.number, t.bool, t.null, t.atom], color: '#FFD27D' },
  { tag: [t.comment, t.meta], color: '#8FA6C8' }, { tag: [t.typeName, t.className, t.namespace, t.tagName], color: '#7DF0FF' }, { tag: [t.function(t.variableName), t.function(t.propertyName), t.heading], color: '#FFFF7D' },
  { tag: [t.propertyName, t.attributeName], color: '#B4C8FF' }, { tag: t.heading, fontWeight: 'bold' }, { tag: t.strong, fontWeight: 'bold' }, { tag: t.emphasis, fontStyle: 'italic' }, { tag: [t.link, t.url], color: '#7DF0FF' }, { tag: t.invalid, color: '#FF7D7D' },
]);
const look = EditorView.theme({
  '&': { height: '100%', color: '#E8F2FF', backgroundColor: 'transparent', fontSize: '13px' }, '.cm-scroller': { fontFamily: "ui-monospace, 'SF Mono', Menlo, monospace", lineHeight: '1.55' }, '.cm-content': { caretColor: '#FFFF55' },
  '.cm-cursor': { borderLeftColor: '#FFFF55', borderLeftWidth: '2px' }, '&.cm-focused': { outline: 'none' }, '.cm-gutters': { color: '#7C90B4', backgroundColor: 'transparent', border: 'none' }, '.cm-activeLineGutter': { color: '#FFFF55', backgroundColor: 'transparent' },
  '.cm-activeLine': { backgroundColor: 'rgba(85, 255, 255, .06)' }, '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground': { backgroundColor: 'rgba(85, 85, 255, .55)' }, '.cm-selectionMatch': { backgroundColor: 'rgba(255, 255, 85, .22)' },
  '.cm-panels': { color: '#fff', backgroundColor: '#00003a' }, '.cm-panels input, .cm-panels button': { color: '#fff', background: '#000066', border: '1px solid rgba(85, 255, 255, .5)', borderRadius: '0' }, '.cm-foldPlaceholder': { color: '#55FFFF', background: 'transparent', border: 'none' },
  '.cm-tooltip': { color: '#fff', backgroundColor: '#00003a', border: '1px solid rgba(85, 255, 255, .5)' }, '.cm-tooltip-autocomplete ul li[aria-selected]': { color: '#000', backgroundColor: '#55FFFF' }, '.cm-matchingBracket, &.cm-focused .cm-matchingBracket': { color: '#FFFF55', backgroundColor: 'transparent', outline: '1px solid #FFFF55' },
}, { dark: true });

// A piece of code as [text, class] runs, for the chat; null for a language this does not know.
const NAMES: Record<string, string> = { typescript: 'ts', javascript: 'js', python: 'py', rust: 'rs', shell: 'sh', console: 'sh', golang: 'go', 'c++': 'cpp', kotlin: 'kt', ruby: 'rb', docker: 'dockerfile', svg: 'html', xml: 'html' };
const CLASSES = tagHighlighter([
  { tag: [t.keyword, t.modifier, t.operatorKeyword, t.controlKeyword], class: 'hl-k' }, { tag: [t.string, t.special(t.string), t.regexp], class: 'hl-s' }, { tag: [t.number, t.bool, t.null, t.atom], class: 'hl-n' },
  { tag: [t.comment, t.meta], class: 'hl-c' }, { tag: [t.typeName, t.className, t.namespace, t.tagName], class: 'hl-t' }, { tag: [t.function(t.variableName), t.function(t.propertyName), t.heading], class: 'hl-f' }, { tag: [t.propertyName, t.attributeName], class: 'hl-p' },
]);
export function colour(code: string, lang: string): [string, string][] | null {
  const make = LANG[NAMES[lang] ?? lang];
  if (!make) return null;
  const made: any = make(), l = made.language ?? made, out: [string, string][] = [];
  highlightCode(code, l.parser.parse(code), CLASSES, (s, k) => { out.push([s, k]); }, () => { out.push(['\n', '']); });
  return out;
}

export function editor(parent: HTMLElement, o: { doc: string; file: string; change(): void; save(): void }) {
  const view = new EditorView({ parent, state: EditorState.create({ doc: o.doc, extensions: [
    keymap.of([{ key: 'Mod-s', preventDefault: true, run: () => { o.save(); return true; } }, indentWithTab]), basicSetup, langOf(o.file), syntaxHighlighting(colours), look,
    EditorView.updateListener.of((u) => { if (u.docChanged) o.change(); }) ] }) });
  return {
    text: () => view.state.doc.toString(),
    // the file changed on disk: its new text, with the cursor and the scroll where they were
    set(doc: string) { const at = Math.min(view.state.selection.main.head, doc.length), top = view.scrollDOM.scrollTop; view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: doc }, selection: { anchor: at } }); view.scrollDOM.scrollTop = top; },
    focus: () => view.focus(), destroy: () => view.destroy(),
  };
}
