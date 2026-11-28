import type { Request } from 'express';
import { AuditLogRepository, type AuditEntry } from '../repositories/auditLogRepository.ts';
import type { Executor } from '../db/transaction.ts';
import type { AuditLogQuery } from '../schemas/auditLogSchema.ts';
import { NotFoundError } from '../errors/NotFoundError.ts';
import type { AuthUser } from './tokenService.ts';

/** Data request yang boleh dicatat: hanya IP dan user agent (tanpa token/cookie). */
export interface RequestMeta {
  ip_address: string | null;
  user_agent: string | null;
}

export function getRequestMeta(req: Request): RequestMeta {
  return {
    ip_address: req.ip ?? null,
    user_agent: req.get('user-agent')?.slice(0, 500) ?? null,
  };
}

export class AuditLogService {
  private auditLogRepository: AuditLogRepository;

  constructor(auditLogRepository: AuditLogRepository = new AuditLogRepository()) {
    this.auditLogRepository = auditLogRepository;
  }

  /** Dipanggil DI DALAM transaksi mutasi (kirim tx) supaya audit ikut atomik. */
  async record(entry: AuditEntry, executor?: Executor): Promise<void> {
    await this.auditLogRepository.insert(entry, executor);
  }

  /**
   * LOGIN / LOGOUT bersifat best-effort: kalau audit gagal ditulis,
   * error hanya dicatat di terminal dan autentikasi tetap berhasil.
   */
  async recordAuth(
    action: 'LOGIN' | 'LOGOUT',
    user: Pick<AuthUser, 'id' | 'role'>,
    meta: RequestMeta,
    result: 'success' | 'failed' = 'success',
  ): Promise<void> {
    try {
      await this.record({
        userId: user.id,
        action,
        targetTable: 'USERS',
        targetId: user.id,
        metadata: { role: user.role, ...meta, result },
      });
    } catch (error) {
      console.error(`Audit ${action} gagal dicatat:`, error);
    }
  }

  async list(query: AuditLogQuery) {
    const { items, total } = await this.auditLogRepository.findPage(query);
    return {
      items,
      pagination: {
        page: query.page,
        pageSize: query.pageSize,
        total,
        totalPages: Math.ceil(total / query.pageSize),
      },
    };
  }

  async getById(id: number) {
    const row = await this.auditLogRepository.findById(id);
    if (!row) throw new NotFoundError('Audit log tidak ditemukan');
    return row;
  }
}