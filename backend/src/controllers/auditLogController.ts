import type { Request, Response } from 'express';
import { AuditLogService } from '../services/auditLogService.ts';
import { getValidated } from '../middlewares/validate.ts';
import type { AuditLogIdParam, AuditLogQuery } from '../schemas/auditLogSchema.ts';

/**
 * Hanya ada endpoint baca. Audit ditulis oleh backend sendiri,
 * jadi tidak ada POST/PUT/DELETE untuk audit log.
 */
export class AuditLogController {
  private auditLogService: AuditLogService;

  constructor(auditLogService: AuditLogService = new AuditLogService()) {
    this.auditLogService = auditLogService;
  }

  getAuditLogs = async (_req: Request, res: Response): Promise<void> => {
    const query = getValidated<AuditLogQuery>(res, 'query');
    const data = await this.auditLogService.list(query);
    res.status(200).json({ status: 'success', data });
  };

  getAuditLogById = async (_req: Request, res: Response): Promise<void> => {
    const { id } = getValidated<AuditLogIdParam>(res, 'params');
    const data = await this.auditLogService.getById(id);
    res.status(200).json({ status: 'success', data });
  };
}