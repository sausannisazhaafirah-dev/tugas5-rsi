import { Router } from 'express';
import { OrderController } from '../controllers/orderController.ts';
import { authenticate } from '../middlewares/auth.ts';
import { authorize } from '../middlewares/authorize.ts';
import { validate } from '../middlewares/validate.ts';
import { idParamSchema } from '../schemas/stallSchema.ts';
import { createOrderSchema, updateOrderStatusSchema } from '../schemas/orderSchema.ts';

const orderRouter = Router();
const orderController = new OrderController();

orderRouter.post(
  '/',
  authenticate,
  authorize('customer'),
  validate(createOrderSchema, 'body'),
  (req, res) => {
    // #swagger.tags = ['Orders']
    // #swagger.summary = 'Buat pesanan - customer (pemesan dari token, total dihitung server)'
    // #swagger.security = [{ "bearerAuth": [] }]
    // #swagger.parameters['body'] = { in: 'body', required: true, schema: { $ref: '#/definitions/OrderInput' } }
    // #swagger.responses[201] = { description: 'Pesanan dibuat + audit CREATE_ORDER' }
    // #swagger.responses[400] = { description: 'Validasi gagal' }
    // #swagger.responses[401] = { description: 'Token tidak ada atau tidak valid' }
    // #swagger.responses[403] = { description: 'Hanya customer' }
    // #swagger.responses[404] = { description: 'Menu tidak ditemukan' }
    // #swagger.responses[409] = { description: 'Menu sedang habis' }
    return orderController.createOrder(req, res);
  },
);

orderRouter.get('/', authenticate, authorize('admin'), (req, res) => {
  // #swagger.tags = ['Orders']
  // #swagger.summary = 'Daftar semua pesanan - admin'
  // #swagger.security = [{ "bearerAuth": [] }]
  // #swagger.responses[200] = { description: 'Daftar pesanan' }
  // #swagger.responses[401] = { description: 'Token tidak ada atau tidak valid' }
  // #swagger.responses[403] = { description: 'Hanya admin' }
  return orderController.getOrders(req, res);
});

orderRouter.get('/:id', authenticate, authorize('admin'), validate(idParamSchema, 'params'), (req, res) => {
  // #swagger.tags = ['Orders']
  // #swagger.summary = 'Detail pesanan + item - admin'
  // #swagger.security = [{ "bearerAuth": [] }]
  // #swagger.responses[200] = { description: 'Detail pesanan' }
  // #swagger.responses[404] = { description: 'Pesanan tidak ditemukan' }
  return orderController.getOrderById(req, res);
});

orderRouter.patch(
  '/:id/status',
  authenticate,
  authorize('admin'),
  validate(idParamSchema, 'params'),
  validate(updateOrderStatusSchema, 'body'),
  (req, res) => {
    // #swagger.tags = ['Orders']
    // #swagger.summary = 'Ubah status pesanan (confirmed -> completed/cancelled) - admin'
    // #swagger.security = [{ "bearerAuth": [] }]
    // #swagger.parameters['body'] = { in: 'body', required: true, schema: { $ref: '#/definitions/OrderStatusUpdate' } }
    // #swagger.responses[200] = { description: 'Status diubah + audit UPDATE_ORDER_STATUS' }
    // #swagger.responses[400] = { description: 'Validasi gagal' }
    // #swagger.responses[404] = { description: 'Pesanan tidak ditemukan' }
    // #swagger.responses[409] = { description: 'Status sudah final' }
    return orderController.updateOrderStatus(req, res);
  },
);

export { orderRouter };