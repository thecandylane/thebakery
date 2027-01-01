import { LocaleType, mergeLocales, Univer, UniverInstanceType, DOCS_NORMAL_EDITOR_UNIT_ID_KEY, FOCUSING_FX_BAR_EDITOR, ICommandService, IContextService, IUndoRedoService, CanceledError, IConfirmService } from '@univerjs/core';
import { FUniver } from '@univerjs/core/facade';
import { UniverRenderEnginePlugin } from '@univerjs/engine-render';
import { ALL_IMPLEMENTED_FUNCTIONS_SET, FUNCTION_LIST, UniverFormulaEnginePlugin } from '@univerjs/engine-formula';
import { DISABLE_AUTO_FOCUS_KEY, IClipboardInterfaceService, IDialogService, ILayoutService, IMessageService, INotificationService, UniverUIPlugin } from '@univerjs/ui';
import { of } from 'rxjs';
import { UniverDocsPlugin } from '@univerjs/docs';
import { DocSelectionRenderService, IEditorService, UniverDocsUIPlugin } from '@univerjs/docs-ui';
import { AutoFillService, UniverSheetsPlugin } from '@univerjs/sheets';
import { CellAlertManagerService, IEditorBridgeService, UniverSheetsUIPlugin } from '@univerjs/sheets-ui';
import { UniverSheetsFormulaPlugin } from '@univerjs/sheets-formula';
import { UniverSheetsFormulaUIPlugin } from '@univerjs/sheets-formula-ui';
import { UniverSheetsNumfmtPlugin } from '@univerjs/sheets-numfmt';
import { UniverSheetsNumfmtUIPlugin } from '@univerjs/sheets-numfmt-ui';
import { UniverSheetsSortPlugin } from '@univerjs/sheets-sort';
import { UniverSheetsFilterPlugin } from '@univerjs/sheets-filter';
import { UniverSheetsFilterUIPlugin } from '@univerjs/sheets-filter-ui';
import '@univerjs/engine-formula/facade'; import '@univerjs/ui/facade'; import '@univerjs/sheets/facade'; import '@univerjs/sheets-ui/facade'; import '@univerjs/sheets-formula/facade'; import '@univerjs/sheets-numfmt/facade'; import '@univerjs/sheets-sort/facade'; import '@univerjs/sheets-filter/facade';
import D from '@univerjs/design/locale/en-US'; import U from '@univerjs/ui/locale/en-US'; import DU from '@univerjs/docs-ui/locale/en-US'; import S from '@univerjs/sheets/locale/en-US'; import SU from '@univerjs/sheets-ui/locale/en-US'; import SF from '@univerjs/sheets-formula-ui/locale/en-US'; import SN from '@univerjs/sheets-numfmt-ui/locale/en-US'; import FI from '@univerjs/sheets-filter-ui/locale/en-US'; import FL from '@univerjs/sheets-filter/locale/en-US';
// What it wants to say goes to the page, in the page's words. None of its own boxes is ever made: the services that make them are replaced here.
// words: ours, by the name its own text has in the locale. What has no word of ours says nothing that helps, and is left out.
export interface Says { words: Record<string, string>; say(text: string): void; cell(text: string): void; ask(text: string): Promise<boolean>; copyRefused(): void }   // cell: about the one cell that is chosen, '' when there is nothing more to say
// Who has the keyboard. A cell that opens asks for it again and again over the next moments, and on a slow one that is long after the owner has pressed a field of the page: what they type there would go into the cell.
// away: the words come from a field of ours. field: a field outside the sheet has it, and keeps it until the owner presses the sheet or the page gives it back (layout.focus).
let away = false, field = false, home: HTMLElement | null = null; const takes = DocSelectionRenderService.prototype.focus; DocSelectionRenderService.prototype.focus = function () { if (!away && !field) takes.call(this); };
document.addEventListener('focusin', (e) => { const t = e.target as HTMLElement; field = !home?.contains(t) && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)); }, true); document.addEventListener('focusout', () => { field = false; }, true);
AutoFillService.prototype.setShowMenu = () => {};   // the button by cells that were filled, with a menu of its own
const TEXT = 'text/plain', HTML = 'text/html', nothing = { dispose() {} };
// The way of old: the page is told to copy, and puts the words into the event itself. It works where the newer way is refused.
const byEvent = (text: string, html: string): boolean => {
  let done = false; const put = (e: ClipboardEvent) => { if (!e.clipboardData) return; e.preventDefault(); e.stopImmediatePropagation(); e.clipboardData.setData(TEXT, text); if (html) e.clipboardData.setData(HTML, html); done = true; };
  const go = () => { try { return document.execCommand('copy') && done; } catch { return false; } };
  addEventListener('copy', put, true);
  try {
    if (go()) return true; const was = document.activeElement, t = document.createElement('textarea'); t.value = text || ' '; t.style.cssText = 'position:fixed;left:-9999px;top:0'; document.body.append(t);   // some copy only when words are chosen
    try { t.select(); done = false; return go(); } finally { t.remove(); if (was instanceof HTMLElement) was.focus({ preventScroll: true }); }
  } finally { removeEventListener('copy', put, true); }
};
const board = (o: Says) => {
  const item = (x: Record<string, string>) => new ClipboardItem(Object.fromEntries(Object.entries(x).map(([t, v]) => [t, new Blob([v], { type: t })])));
  const write = async (text: string, html: string, more: Record<string, string> = {}): Promise<void> => {
    const plain = { [TEXT]: text, ...(html ? { [HTML]: html } : {}) }; for (const x of Object.keys(more).length ? [{ ...plain, ...more }, plain] : [plain]) try { await navigator.clipboard.write([item(x)]); return; } catch { /* the next way */ }
    if (!byEvent(text, html)) o.copyRefused();
  };
  // It is read at each paste, only to look for formulas of another window; the words come with the paste itself. So a refusal is no news, and where nobody can be asked first (Safari) it is not read: a box of the browser would come up.
  const read = async (): Promise<ClipboardItem[]> => { try { return (await navigator.permissions.query({ name: 'clipboard-read' as PermissionName })).state === 'denied' ? [] : await navigator.clipboard.read(); } catch { return []; } };
  return { get supportClipboard() { return !!navigator.clipboard?.read; }, write, writeText: (text: string) => write(text, ''), read, readText: async () => { for (const x of await read()) if (x.types.includes(TEXT)) return (await x.getType(TEXT)).text(); return ''; } };
};
export function start(container: HTMLElement, o: Says) {
  home = container; container.addEventListener('pointerdown', () => { field = false; }, true);
  const locale = mergeLocales(D, U, DU, S, SU, SF, SN, FI, FL), ours = new Map<string, string>(); for (const [k, w] of Object.entries(o.words)) { const v = k.split('.').reduce((a: any, x) => a?.[x], locale); if (typeof v !== 'string') console.error(`The editor has no text ${k}`); else ours.set(v, w); }
  const word = (x: any) => ours.get(typeof x === 'string' ? x : x?.title ?? x?.label ?? '') ?? '', say = (x: any) => { const w = word(x?.content); if (w) o.say(w); return nothing; }, use = (useValue: object) => ({ useValue });
  const alerts = new Map<string, any>(), quietly = [
    [INotificationService, use({ show: say })], [IMessageService, use({ show: say, remove() {}, removeAll() {} })], [IDialogService, use({ open: () => nothing, close() {}, closeAll() {}, getDialogs$: () => of([]) })],
    [IConfirmService, use({ confirmOptions$: of([]), open: () => nothing, close() {}, confirm: async (x: any) => { const w = word(x?.children); return !!w && o.ask(w); } })], [IClipboardInterfaceService, use(board(o))],
  ], cells = [[CellAlertManagerService, use({ currentAlert: alerts, currentAlert$: of([]), showAlert(alert: any) { alerts.set(alert.key, { alert, dispose: nothing }); o.cell(word(alert.message)); }, removeAlert(k: string) { if (alerts.delete(k)) o.cell(''); }, clearAlert() { if (alerts.size) { alerts.clear(); o.cell(''); } } })]];
  const univer = new Univer({ locale: LocaleType.EN_US, locales: { [LocaleType.EN_US]: locale } });
  univer.registerPlugin(UniverRenderEnginePlugin); univer.registerPlugin(UniverFormulaEnginePlugin);
  univer.registerPlugin(UniverUIPlugin, { container, header: false, toolbar: false, footer: false, contextMenu: false, override: quietly } as any);
  univer.registerPlugin(UniverDocsPlugin); univer.registerPlugin(UniverDocsUIPlugin);
  univer.registerPlugin(UniverSheetsPlugin); univer.registerPlugin(UniverSheetsUIPlugin, { formulaBar: false, footer: false, clipboardConfig: { hidePasteOptions: true }, disableForceStringAlert: true, disableForceStringMark: true, override: cells } as any);
  univer.registerPlugin(UniverSheetsFormulaPlugin); univer.registerPlugin(UniverSheetsFormulaUIPlugin, { functionScreenTips: false } as any); univer.registerPlugin(UniverSheetsNumfmtPlugin, { disableTextFormatAlert: true, disableTextFormatMark: true } as any); univer.registerPlugin(UniverSheetsNumfmtUIPlugin);
  univer.registerPlugin(UniverSheetsSortPlugin); univer.registerPlugin(UniverSheetsFilterPlugin); univer.registerPlugin(UniverSheetsFilterUIPlugin);
  const get = (x: any): any => univer.__getInjector().get(x);
  // The cell that is open for typing: what stands in it, where the caret is, and the way to put other words in it.
  const open = () => get(IEditorService).getEditor(DOCS_NORMAL_EDITOR_UNIT_ID_KEY), cell = {
    text: (): string => open()?.getDocumentDataModel()?.getPlainText().replace(/\r/g, '\n') ?? '', caret: (): number => open()?.getSelectionRanges()[0]?.endOffset ?? -1, box: (): DOMRect | undefined => open()?.getBoundingClientRect(),
    write: (t: string, at: number): void => { open()?.replaceText(t, [{ startOffset: at, endOffset: at, collapsed: true }]); get(IEditorBridgeService).changeEditorDirty(true); },
    elsewhere: (on: boolean): void => { get(IContextService).setContextValue(FOCUSING_FX_BAR_EDITOR, on); away = on; },
  };
  const functions = (FUNCTION_LIST as any[]).filter((f) => ALL_IMPLEMENTED_FUNCTIONS_SET.has(f.functionName)).map((f) => [f.functionName, f.functionParameter.map((p: any) => p.name.split('.').at(-2) + (p.require ? '' : '?') + (p.repeat ? '*' : ''))]);   // what they take, by the names in its keys: its words for them (340 KB) stay out
  return { univer, cell, functions, api: FUniver.newAPI(univer) as any, sheet: UniverInstanceType.UNIVER_SHEET, commands: get(ICommandService), undo: get(IUndoRedoService), Stop: CanceledError, layout: { focus: (): void => { field = false; get(ILayoutService).focus(); } }, quiet: (on: boolean) => { get(IContextService).setContextValue(DISABLE_AUTO_FOCUS_KEY, on); } };   // quiet: it takes the keyboard by itself no more
}
