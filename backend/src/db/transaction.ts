import { getDb } from './index.ts';

/** Koneksi Drizzle biasa (di luar transaksi). */
export type Db = Awaited<ReturnType<typeof getDb>>;

/** Objek transaksi Drizzle (tx) yang diterima callback db.transaction(). */
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

/** Repository boleh menerima db biasa ATAU tx supaya query bisa ikut transaksi. */
export type Executor = Db | Tx;

/**
 * Menjalankan beberapa query dalam SATU transaksi.
 * Kalau callback melempar error, semua perubahan di-rollback, sehingga
 * mutasi data dan catatan audit tidak pernah terpisah (sama-sama tersimpan
 * atau sama-sama batal).
 */
export async function withTransaction<T>(work: (tx: Tx) => Promise<T>): Promise<T> {
  const db = await getDb();
  return db.transaction(work);
}