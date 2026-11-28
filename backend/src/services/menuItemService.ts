import {
  MenuItemRepository,
  type CreateMenuItemInput,
} from '../repositories/menuItemRepository.ts';
import { StallRepository } from '../repositories/stallRepository.ts';
import type { MenuItemWithStallDto } from '../dtos/menuItemDto.ts';
import { withTransaction } from '../db/transaction.ts';
import { AuditLogService } from './auditLogService.ts';
import type { AuthUser } from './tokenService.ts';

type MenuRow = NonNullable<Awaited<ReturnType<MenuItemRepository['create']>>>;

// Hanya kolom bisnis yang dicatat ke metadata audit.
function snapshot(row: MenuRow) {
  return {
    stallId: row.stallId,
    name: row.name,
    price: row.price,
    isAvailable: row.isAvailable,
  };
}

export class MenuItemService {
  private menuItemRepository: MenuItemRepository;
  private stallRepository: StallRepository;
  private auditLogService: AuditLogService;

  constructor(
    menuItemRepository: MenuItemRepository = new MenuItemRepository(),
    stallRepository: StallRepository = new StallRepository(),
    auditLogService: AuditLogService = new AuditLogService(),
  ) {
    this.menuItemRepository = menuItemRepository;
    this.stallRepository = stallRepository;
    this.auditLogService = auditLogService;
  }

  private async ensureStallExists(stallId: number) {
    const stall = await this.stallRepository.findById(stallId);
    if (!stall) throw new Error('STALL_NOT_FOUND');
  }

  async getAllMenuItems(stallId?: number): Promise<MenuItemWithStallDto[]> {
    return this.menuItemRepository.findAllWithStall(stallId);
  }

  async getMenuItemById(id: number): Promise<MenuItemWithStallDto> {
    const row = await this.menuItemRepository.findByIdWithStall(id);
    if (!row) throw new Error('MENU_NOT_FOUND');
    return row;
  }

  // Mutasi + audit dalam SATU transaksi: gagal audit -> menu ikut batal.
  async createMenuItem(input: CreateMenuItemInput, user: AuthUser): Promise<MenuItemWithStallDto> {
    await this.ensureStallExists(input.stallId);

    const row = await withTransaction(async (tx) => {
      const created = await this.menuItemRepository.create(input, tx);
      if (!created) throw new Error('MENU_NOT_FOUND');

      await this.auditLogService.record(
        {
          userId: user.id,
          action: 'CREATE_MENU',
          targetTable: 'MENU_ITEMS',
          targetId: created.id,
          metadata: { after: snapshot(created) },
        },
        tx,
      );
      return created;
    });

    return this.getMenuItemById(row.id);
  }

  async updateMenuItem(
    id: number,
    input: Partial<CreateMenuItemInput>,
    user: AuthUser,
  ): Promise<MenuItemWithStallDto> {
    if (input.stallId !== undefined) await this.ensureStallExists(input.stallId);

    await withTransaction(async (tx) => {
      const before = await this.menuItemRepository.findById(id, tx);
      if (!before) throw new Error('MENU_NOT_FOUND');

      const after = await this.menuItemRepository.update(id, input, tx);
      if (!after) throw new Error('MENU_NOT_FOUND');

      const b = snapshot(before);
      const a = snapshot(after);
      const changed = (Object.keys(a) as (keyof typeof a)[]).filter((k) => a[k] !== b[k]);

      await this.auditLogService.record(
        {
          userId: user.id,
          action: 'UPDATE_MENU',
          targetTable: 'MENU_ITEMS',
          targetId: id,
          metadata: { before: b, after: a, changed },
        },
        tx,
      );
    });

    return this.getMenuItemById(id);
  }

  async deleteMenuItem(id: number, user: AuthUser): Promise<MenuItemWithStallDto> {
    const existing = await this.getMenuItemById(id); // 404 bila tidak ada

    await withTransaction(async (tx) => {
      const removed = await this.menuItemRepository.remove(id, tx);
      if (!removed) throw new Error('MENU_NOT_FOUND');

      await this.auditLogService.record(
        {
          userId: user.id,
          action: 'DELETE_MENU',
          targetTable: 'MENU_ITEMS',
          targetId: id,
          metadata: { before: snapshot(removed) },
        },
        tx,
      );
    });

    return existing;
  }
}