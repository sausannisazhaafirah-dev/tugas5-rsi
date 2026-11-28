import { z } from 'zod';

const positiveInt = (field: string) =>
  z.coerce
    .number({ invalid_type_error: `${field} harus berupa angka` })
    .int(`${field} harus bilangan bulat`)
    .positive(`${field} harus lebih dari 0`);

/** Format YYYY-MM-DD dan harus tanggal yang benar-benar ada di kalender. */
const dateOnly = (field: string) =>
  z
    .string({ invalid_type_error: `${field} harus berupa teks` })
    .regex(/^\d{4}-\d{2}-\d{2}$/, `${field} harus berformat YYYY-MM-DD`)
    .refine((value) => {
      const [y, m, d] = value.split('-').map(Number);
      const date = new Date(Date.UTC(y, m - 1, d));
      return (
        date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d
      );
    }, `${field} bukan tanggal yang valid`);

const exactText = (field: string) =>
  z
    .string({ invalid_type_error: `${field} harus berupa teks` })
    .trim()
    .min(1, `${field} tidak boleh kosong`)
    .max(50, `${field} maksimal 50 karakter`);

// GET /api/v1/audit-logs
export const auditLogQuerySchema = z
  .object({
    page: positiveInt('page').default(1),
    pageSize: positiveInt('pageSize').max(100, 'pageSize maksimal 100').default(20),
    action: exactText('action').optional(),
    targetTable: exactText('targetTable').optional(),
    targetId: positiveInt('targetId').optional(),
    userId: positiveInt('userId').optional(),
    from: dateOnly('from').optional(),
    to: dateOnly('to').optional(),
  })
  // Parameter yang tidak dikenal -> 400.
  .strict({
    message:
      'Parameter yang diizinkan hanya page, pageSize, action, targetTable, targetId, userId, from, to',
  })
  .refine((q) => !q.from || !q.to || q.from <= q.to, {
    message: 'from tidak boleh lebih besar dari to',
    path: ['from'],
  });

// GET /api/v1/audit-logs/:id
export const auditLogIdParamSchema = z.object({
  id: positiveInt('id'),
});

export type AuditLogQuery = z.infer<typeof auditLogQuerySchema>;
export type AuditLogIdParam = z.infer<typeof auditLogIdParamSchema>;