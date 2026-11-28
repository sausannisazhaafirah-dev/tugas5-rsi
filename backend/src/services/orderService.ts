import { randomInt } from 'node:crypto';
import { withTransaction } from '../db/transaction.ts';
import { AppError } from '../errors/AppError.ts';
import { NotFoundError } from '../errors/NotFoundError.ts';
import { OrderRepository, type OrderLine } from '../repositories/orderRepository.ts';
import type { CreateOrderInput, UpdateOrderStatusInput } from '../schemas/orderSchema.ts';
import { AuditLogService } from './auditLogService.ts';
import type { AuthUser } from './tokenService.ts';

function generateOrderCode(): string {
  return `ORD-${Date.now()}-${randomInt(1000, 9999)}`;
}

export class OrderService {
  private orderRepository: OrderRepository;
  private auditLogService: AuditLogService;

  constructor(
    orderRepository: OrderRepository = new OrderRepository(),
    auditLogService: AuditLogService = new AuditLogService(),
  ) {
    this.orderRepository = orderRepository;
    this.auditLogService = auditLogService;
  }

  async createOrder(input: CreateOrderInput, user: AuthUser) {
    const menus = await this.orderRepository.findMenusByIds(input.items.map((i) => i.menuId));
    const menuById = new Map(menus.map((m) => [m.id, m]));

    const missing = input.items.filter((i) => !menuById.has(i.menuId));
    if (missing.length > 0) {
      throw new NotFoundError(`Menu tidak ditemukan: ${missing.map((i) => i.menuId).join(', ')}`);
    }

    const unavailable = menus.filter((m) => !m.isAvailable);
    if (unavailable.length > 0) {
      throw new AppError(409, `Menu sedang habis: ${unavailable.map((m) => m.name).join(', ')}`);
    }

    // Harga, subtotal, dan total dihitung server dari data MENU_ITEMS.
    const lines: OrderLine[] = input.items.map((item) => {
      const menu = menuById.get(item.menuId)!;
      return {
        menuId: menu.id,
        menuName: menu.name,
        stallId: menu.stallId,
        stallName: menu.stallName,
        unitPrice: menu.price,
        quantity: item.quantity,
        subtotal: menu.price * item.quantity,
      };
    });
    const total = lines.reduce((sum, line) => sum + line.subtotal, 0);

    // Order + item + audit dalam SATU transaksi.
    const orderId = await withTransaction(async (tx) => {
      const order = await this.orderRepository.create(
        {
          orderCode: generateOrderCode(),
          customerId: user.id,
          customerName: input.customerName,
          phone: input.phone,
          paymentMethod: input.paymentMethod,
          note: input.note ?? null,
          total,
        },
        lines,
        tx,
      );

      await this.auditLogService.record(
        {
          userId: user.id,
          action: 'CREATE_ORDER',
          targetTable: 'ORDERS',
          targetId: order.id,
          metadata: {
            orderCode: order.orderCode,
            total: order.total,
            itemCount: lines.length,
            status: order.status,
            items: lines.map((l) => ({ menuName: l.menuName, quantity: l.quantity, subtotal: l.subtotal })),
          },
        },
        tx,
      );
      return order.id;
    });

    return this.getOrderById(orderId);
  }

  async getAllOrders() {
    return this.orderRepository.findAll();
  }

  async getOrderById(id: number) {
    const order = await this.orderRepository.findById(id);
    if (!order) throw new NotFoundError('Pesanan tidak ditemukan');
    return order;
  }

  async updateOrderStatus(id: number, input: UpdateOrderStatusInput, user: AuthUser) {
    await withTransaction(async (tx) => {
      const before = await this.orderRepository.findById(id, tx);
      if (!before) throw new NotFoundError('Pesanan tidak ditemukan');
      if (before.status !== 'confirmed') {
        throw new AppError(409, 'Status pesanan sudah final dan tidak dapat diubah lagi');
      }

      await this.orderRepository.updateStatus(id, input.status, tx);

      await this.auditLogService.record(
        {
          userId: user.id,
          action: 'UPDATE_ORDER_STATUS',
          targetTable: 'ORDERS',
          targetId: id,
          metadata: { orderCode: before.orderCode, before: before.status, after: input.status },
        },
        tx,
      );
    });

    return this.getOrderById(id);
  }
}