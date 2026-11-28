import { Router } from 'express';
import { AuditLogController } from '../controllers/auditLogController.ts';
import { authenticate } from '../middlewares/auth.ts';
import { authorize } from '../middlewares/authorize.ts';
import { validate } from '../middlewares/validate.ts';
import { auditLogIdParamSchema, auditLogQuerySchema } from '../schemas/auditLogSchema.ts';

const auditLogRouter = Router();
const auditLogController = new AuditLogController();

// Semua endpoint audit: wajib login (401) dan wajib admin (403).
auditLogRouter.use(authenticate, authorize('admin'));

auditLogRouter.get('/', validate(auditLogQuerySchema, 'query'), (req, res) => {
  // #swagger.tags = ['Audit Logs']
  // #swagger.summary = 'Daftar audit log (filter + pagination) - admin saja'
  // #swagger.security = [{ "bearerAuth": [] }]
  // #swagger.parameters['page'] = { in: 'query', type: 'integer', description: 'Halaman (default 1)' }
  // #swagger.parameters['pageSize'] = { in: 'query', type: 'integer', description: '1-100 (default 20)' }
  // #swagger.parameters['action'] = { in: 'query', type: 'string', description: 'Exact, mis. LOGIN / UPDATE_MENU' }
  // #swagger.parameters['targetTable'] = { in: 'query', type: 'string', description: 'Exact, mis. USERS / MENU_ITEMS' }
  // #swagger.parameters['targetId'] = { in: 'query', type: 'integer', description: 'ID data yang terdampak' }
  // #swagger.parameters['userId'] = { in: 'query', type: 'integer', description: 'ID user pelaku' }
  // #swagger.parameters['from'] = { in: 'query', type: 'string', description: 'YYYY-MM-DD (inklusif)' }
  // #swagger.parameters['to'] = { in: 'query', type: 'string', description: 'YYYY-MM-DD (inklusif)' }
  // #swagger.responses[200] = { description: 'items + pagination' }
  // #swagger.responses[400] = { description: 'Query tidak valid' }
  // #swagger.responses[401] = { description: 'Token tidak ada atau tidak valid' }
  // #swagger.responses[403] = { description: 'Hanya admin' }
  return auditLogController.getAuditLogs(req, res);
});

auditLogRouter.get('/:id', validate(auditLogIdParamSchema, 'params'), (req, res) => {
  // #swagger.tags = ['Audit Logs']
  // #swagger.summary = 'Detail satu audit log - admin saja'
  // #swagger.security = [{ "bearerAuth": [] }]
  // #swagger.responses[200] = { description: 'Detail audit log' }
  // #swagger.responses[400] = { description: 'id tidak valid' }
  // #swagger.responses[401] = { description: 'Token tidak ada atau tidak valid' }
  // #swagger.responses[403] = { description: 'Hanya admin' }
  // #swagger.responses[404] = { description: 'Audit log tidak ditemukan' }
  return auditLogController.getAuditLogById(req, res);
});

export { auditLogRouter };