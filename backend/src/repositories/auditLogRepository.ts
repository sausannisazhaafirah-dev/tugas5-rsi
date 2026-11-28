import { and, count, desc, eq, sql, type SQL } from 'drizzle-orm';
import { getDb } from '../db/index.ts';
import { auditLogs, users } from '../db/schema.ts';
import type { Executor } from '../db/transaction.ts';
import type { AuditLogQuery } from '../schemas/auditLogSchema.ts';

/** Data yang ditulis backend ke AUDIT_LOGS. userName/userEmail TIDAK disimpan. */
export interface AuditEntry {
  userId: number;
  action: string;
  targetTable: string;
  targetId: number;
  metadata?: unknown;
}

// Kolom hasil LEFT JOIN AUDIT_LOGS + USERS (nama & email diambil saat dibaca).
const auditColumns = {
  id: auditLogs.id,
  userId: auditLogs.userId,
  userName: users.name,
  userEmail: users.email,
  action: auditLogs.action,
  targetTable: auditLogs.targetTable,
  targetId: auditLogs.targetId,
  metadata: auditLogs.metadata,
  createdAt: auditLogs.createdAt,
};

type AuditRow = {
  id: number;
  userId: number;
  userName: string | null;
  userEmail: string | null;
  action: string;
  targetTable: string;
  targetId: number;
  metadata: string | null;
  createdAt: Date | string | null;
};

function parseMetadata(value: string | null): unknown {
  if (value === null) return null;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return value;
  }
}

function toDto(row: AuditRow) {
  return {
    ...row,
    metadata: parseMetadata(row.metadata),
    createdAt: row.createdAt === null ? null : new Date(row.createdAt).toISOString(),
  };
}

export type AuditLogDto = ReturnType<typeof toDto>;

// created_at disimpan dalam UTC. Batas hari dihitung dari jam lokal server (WIB),
// jadi "from=2026-11-28" berarti mulai 28 Nov 00:00 WIB, sama dengan waktu yang tampil di frontend.
function startOfDay(value: string): Date {
  return new Date(`${value}T00:00:00`);
}

function startOfNextDay(value: string): Date {
  const date = startOfDay(value);
  date.setDate(date.getDate() + 1);
  return date;
}

// Semua filter digabung dengan AND. Nilai selalu dikirim sebagai parameter.
function buildWhere(query: AuditLogQuery): SQL | undefined {
  const conditions: SQL[] = [];
  if (query.action) conditions.push(eq(auditLogs.action, query.action));
  if (query.targetTable) conditions.push(eq(auditLogs.targetTable, query.targetTable));
  if (query.targetId !== undefined) conditions.push(eq(auditLogs.targetId, query.targetId));
  if (query.userId !== undefined) conditions.push(eq(auditLogs.userId, query.userId));
  // from inklusif sejak awal hari, to inklusif sampai akhir hari (< awal hari berikutnya).
  if (query.from) conditions.push(sql`${auditLogs.createdAt} >= ${startOfDay(query.from)}`);
  if (query.to) conditions.push(sql`${auditLogs.createdAt} < ${startOfNextDay(query.to)}`);
  return conditions.length > 0 ? and(...conditions) : undefined;
}

export class AuditLogRepository {
  /**
   * `executor` diisi tx saat audit harus ikut transaksi mutasi bisnis.
   * Tanpa executor, insert memakai koneksi biasa (untuk LOGIN/LOGOUT best-effort).
   */
  async insert(entry: AuditEntry, executor?: Executor): Promise<void> {
    const db = executor ?? (await getDb());
    await db.insert(auditLogs).values({
      userId: entry.userId,
      action: entry.action,
      targetTable: entry.targetTable,
      targetId: entry.targetId,
      metadata: entry.metadata === undefined ? null : JSON.stringify(entry.metadata),
    });
  }

  /** Pagination dikerjakan di database (OFFSET ... FETCH NEXT). */
  async findPage(query: AuditLogQuery) {
    const db = await getDb();
    const where = buildWhere(query);

    const rows = await db
      .select(auditColumns)
      .from(auditLogs)
      .leftJoin(users, eq(auditLogs.userId, users.id))
      .where(where)
      .orderBy(desc(auditLogs.createdAt), desc(auditLogs.id))
      .offset((query.page - 1) * query.pageSize)
      .fetch(query.pageSize);

    const totals = await db.select({ total: count() }).from(auditLogs).where(where);

    return { items: rows.map(toDto), total: Number(totals[0]?.total ?? 0) };
  }

  async findById(id: number) {
    const db = await getDb();
    const rows = await db
      .select(auditColumns)
      .from(auditLogs)
      .leftJoin(users, eq(auditLogs.userId, users.id))
      .where(eq(auditLogs.id, id));
    return rows[0] ? toDto(rows[0]) : undefined;
  }
}