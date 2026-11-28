// Bentuk data yang dikirim backend (Tugas 2–3). Disamakan dengan DTO di backend.

export type Role = 'admin' | 'owner' | 'customer';

export interface User {
  id: number;
  name: string;
  email: string;
  role: Role;
}

export interface Stall {
  id: number;
  ownerId: number;
  name: string;
  category: string | null;
  location: string | null;
  description: string | null;
  avgRating: number;
  reviewCount: number;
  isPopular: boolean;
}

export interface MenuItem {
  id: number;
  stallId: number;
  name: string;
  price: number;
  isAvailable: boolean;
}

// Respons sukses: { status: 'success', data }
export interface ApiSuccess<T> {
  status: 'success';
  data: T;
}

// Respons daftar dengan pagination: { status, meta: { page, limit, total }, data }
export interface PageMeta {
  page: number;
  limit: number;
  total: number;
}

export interface ApiList<T> extends ApiSuccess<T[]> {
  meta: PageMeta;
}

// Respons gagal dari errorHandler backend: { status: 'fail', message, errors? }
export interface FieldError {
  field: string;
  message: string;
}

export interface LoginResult {
  token: string;
  tokenType: 'Bearer';
  expiresIn: string;
  user: User;
}

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface StallInput {
  name: string;
  category?: string | null;
  location?: string | null;
  description?: string | null;
}

export interface StallQuery {
  search?: string;
  category?: string;
  location?: string;
  page?: number;
  limit?: number;
}


// ------------------------------------------------------------ Audit log (Tugas 5)
export interface AuditLog {
  id: number;
  userId: number;
  userName: string | null;
  userEmail: string | null;
  action: string;
  targetTable: string;
  targetId: number;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

export interface AuditPagination {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface AuditLogPage {
  items: AuditLog[];
  pagination: AuditPagination;
}

export interface AuditLogQuery {
  page?: number;
  pageSize?: number;
  action?: string;
  targetTable?: string;
  targetId?: string;
  userId?: string;
  from?: string;
  to?: string;
}