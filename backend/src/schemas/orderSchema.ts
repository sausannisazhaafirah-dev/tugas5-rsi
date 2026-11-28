import { z } from 'zod';

const orderItemSchema = z
  .object({
    menuId: z
      .number({ required_error: 'menuId wajib diisi', invalid_type_error: 'menuId harus berupa angka' })
      .int('menuId harus bilangan bulat')
      .positive('menuId harus lebih dari 0'),
    quantity: z
      .number({ required_error: 'quantity wajib diisi', invalid_type_error: 'quantity harus berupa angka' })
      .int('quantity harus bilangan bulat')
      .min(1, 'quantity minimal 1')
      .max(20, 'quantity maksimal 20'),
  })
  .strict({ message: 'item hanya boleh berisi menuId dan quantity' });

// SENGAJA tidak ada customerId, harga, atau total: pemesan diambil dari token,
// harga & total selalu dihitung server supaya tidak bisa dimanipulasi.
export const createOrderSchema = z
  .object({
    customerName: z
      .string({ required_error: 'customerName wajib diisi', invalid_type_error: 'customerName harus berupa teks' })
      .trim()
      .min(2, 'customerName minimal 2 karakter')
      .max(80, 'customerName maksimal 80 karakter'),
    phone: z
      .string({ required_error: 'phone wajib diisi', invalid_type_error: 'phone harus berupa teks' })
      .trim()
      .regex(/^[0-9+\-\s]{9,20}$/, 'phone hanya angka, spasi, + atau -, 9-20 karakter'),
    paymentMethod: z.enum(['cash', 'qris', 'transfer'], {
      required_error: 'paymentMethod wajib diisi',
      invalid_type_error: 'paymentMethod harus cash, qris, atau transfer',
    }),
    note: z
      .string({ invalid_type_error: 'note harus berupa teks' })
      .trim()
      .max(200, 'note maksimal 200 karakter')
      .optional(),
    items: z
      .array(orderItemSchema, { required_error: 'items wajib diisi' })
      .min(1, 'Pesanan minimal berisi satu menu')
      .max(20, 'Maksimal 20 jenis menu per pesanan')
      .refine((items) => new Set(items.map((i) => i.menuId)).size === items.length, {
        message: 'Menu yang sama tidak boleh dikirim dua kali',
      }),
  })
  .strict({ message: 'body hanya boleh berisi customerName, phone, paymentMethod, note, dan items' });

// Admin memproses pesanan: confirmed -> completed / cancelled.
export const updateOrderStatusSchema = z
  .object({
    status: z.enum(['completed', 'cancelled'], {
      required_error: 'status wajib diisi',
      invalid_type_error: 'status harus completed atau cancelled',
    }),
  })
  .strict({ message: 'body hanya boleh berisi status' });

export type CreateOrderInput = z.infer<typeof createOrderSchema>;
export type UpdateOrderStatusInput = z.infer<typeof updateOrderStatusSchema>;