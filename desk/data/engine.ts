// What the worker behind Data takes from others, as one file: DuckDB's own JavaScript around its wasm, and the reader of Parquet files. build.ts puts nothing.cjs in place of the disk, the network and other processes, so none of it can reach them; what it may read is what the worker hands it (desk/data-work.ts).
import { createDuckDB, DEFAULT_RUNTIME, DuckDBAccessMode, VoidLogger } from '@duckdb/duckdb-wasm/dist/duckdb-node-blocking.cjs';
import { parquetMetadataAsync, parquetReadObjects, parquetSchema } from 'hyparquet';
import { compressors } from 'hyparquet-compressors';
import nothing from './nothing.cjs';

export { compressors, parquetMetadataAsync, parquetReadObjects, parquetSchema };
// files: the few calls by which the wasm asks for a file (DuckDBRuntime); those that are left out do nothing.
export async function start(wasm: Uint8Array, files: Record<string, unknown>): Promise<any> {
  nothing.give(wasm); const at = { mainModule: 'here', mainWorker: '' }, db: any = await createDuckDB({ mvp: at, eh: at }, new VoidLogger(), { ...DEFAULT_RUNTIME, ...files } as any);
  await db.instantiate(); db.open({ path: ':memory:', accessMode: DuckDBAccessMode.READ_WRITE, allowUnsignedExtensions: false }); return db;
}
