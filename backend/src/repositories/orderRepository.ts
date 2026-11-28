import { desc, eq, inArray } from 'drizzle-orm';
import { getDb } from '../db/index.ts';
import { menuItems, orderItems, orders, stalls } from '../db/schema.ts';
import type { Executor } from '../db/transaction.ts';

export type OrderStatus = 'confirmed' | 'completed' | 'cancelled';

export interface OrderLine {
  menuId: number;
  menuName: string;
  stallId: number;
  stallName: string;
  unitPrice: number;
  quantity: number;
  subtotal: number;
}

export interface NewOrder {
  orderCode: string;
  customerId: number;
  customerName: string;
  phone: string;
  paymentMethod: 'cash' | 'qris' | 'transfer';
  note: string | null;
  total: number;
}

export class OrderRepository {
  // Menu yang dipesan + nama warungnya (untuk snapshot di ORDER_ITEMS).
  async findMenusByIds(ids: number[]) {
    const db = await getDb();
    return db
      .select({
        id: menuItems.id,
        name: menuItems.name,
        price: menuItems.price,
        isAvailable: menuItems.isAvailable,
        stallId: menuItems.stallId,
        stallName: stalls.name,
      })
      .from(menuItems)
      .innerJoin(stalls, eq(menuItems.stallId, stalls.id))
      .where(inArray(menuItems.id, ids));
  }

  async create(order: NewOrder, lines: OrderLine[], executor: Executor) {
    const [created] = await executor
      .insert(orders)
      .output()
      .values({ ...order, status: 'confirmed' });
    if (!created) throw new Error('ORDER_NOT_CREATED');

    await executor.insert(orderItems).values(lines.map((line) => ({ ...line, orderId: created.id })));
    return created;
  }

  async findById(id: number, executor?: Executor) {
    const db = executor ?? (await getDb());
    const [order] = await db.select().from(orders).where(eq(orders.id, id));
    if (!order) return undefined;
    const items = await db.select().from(orderItems).where(eq(orderItems.orderId, id));
    return { ...order, items };
  }

  async findAll() {
    const db = await getDb();
    return db.select().from(orders).orderBy(desc(orders.id));
  }

  async updateStatus(id: number, status: OrderStatus, executor: Executor) {
    await executor.update(orders).set({ status }).where(eq(orders.id, id));
  }
}