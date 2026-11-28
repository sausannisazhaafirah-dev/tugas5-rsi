import type { Request, Response } from 'express';
import { OrderService } from '../services/orderService.ts';
import { getUser } from '../middlewares/auth.ts';
import { getValidated } from '../middlewares/validate.ts';
import type { IdParam } from '../schemas/stallSchema.ts';
import type { CreateOrderInput, UpdateOrderStatusInput } from '../schemas/orderSchema.ts';

export class OrderController {
  private orderService: OrderService;

  constructor(orderService: OrderService = new OrderService()) {
    this.orderService = orderService;
  }

  createOrder = async (req: Request, res: Response): Promise<void> => {
    const body = getValidated<CreateOrderInput>(res, 'body');
    const data = await this.orderService.createOrder(body, getUser(req)); // pemesan = user dari token
    res.status(201).json({ status: 'success', data });
  };

  getOrders = async (_req: Request, res: Response): Promise<void> => {
    const data = await this.orderService.getAllOrders();
    res.status(200).json({ status: 'success', data });
  };

  getOrderById = async (_req: Request, res: Response): Promise<void> => {
    const { id } = getValidated<IdParam>(res, 'params');
    const data = await this.orderService.getOrderById(id);
    res.status(200).json({ status: 'success', data });
  };

  updateOrderStatus = async (req: Request, res: Response): Promise<void> => {
    const { id } = getValidated<IdParam>(res, 'params');
    const body = getValidated<UpdateOrderStatusInput>(res, 'body');
    const data = await this.orderService.updateOrderStatus(id, body, getUser(req));
    res.status(200).json({ status: 'success', data });
  };
}