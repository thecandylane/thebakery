// The working out of formulas without a window, for the desk: bundled once into desk/vendor/univer-calc.js (bun desk/sheets/build.ts).
import { ICommandService, LocaleType, numfmt, Univer, UniverInstanceType } from '@univerjs/core';
import * as formula from '@univerjs/engine-formula';
import { UniverSheetsPlugin } from '@univerjs/sheets';
import { UniverSheetsFormulaPlugin } from '@univerjs/sheets-formula';

const { SetFormulaCalculationResultMutation, SetFormulaCalculationStartMutation, SetFormulaCalculationNotificationMutation, UniverFormulaEnginePlugin } = formula;
export const functions: string[] = Object.keys(formula).filter((k) => /^function[A-Z]/.test(k) && k !== 'functionMeta').flatMap((k) => ((formula as any)[k] as [unknown, string][]).map((x) => x[1]));
export { numfmt };
// What every cell comes to: {tab: {row: {column: {v, t}}}} of the cells that hold a formula, and of those a formula spills into.
export async function calc(grid: any): Promise<Record<string, any>> {
  const univer = new Univer({ locale: LocaleType.EN_US, locales: { [LocaleType.EN_US]: {} } });
  univer.registerPlugin(UniverFormulaEnginePlugin); univer.registerPlugin(UniverSheetsPlugin); univer.registerPlugin(UniverSheetsFormulaPlugin, { initialFormulaComputing: 2 } as any);
  const book: any = univer.createUnit(UniverInstanceType.UNIVER_SHEET, grid), commands = univer.__getInjector().get(ICommandService);
  await new Promise<void>((done) => { let t = setTimeout(done, 0); clearTimeout(t); commands.onCommandExecuted((c: any) => { if (c.id === SetFormulaCalculationNotificationMutation.id && c.params?.functionsExecutedState !== undefined) { clearTimeout(t); t = setTimeout(done, 30); } });
    void commands.executeCommand(SetFormulaCalculationStartMutation.id, { commands: [], forceCalculation: true }, { onlyLocal: true }); });
  const out: Record<string, any> = {}; for (const s of book.getSheets()) { const m = s.getCellMatrix(), of: any = out[s.getSheetId()] = {}; m.forValue((r: number, c: number, x: any) => { if (x && (x.f || x.si)) (of[r] ??= {})[c] = { v: x.v, t: x.t }; }); }
  univer.dispose(); return out;
}
