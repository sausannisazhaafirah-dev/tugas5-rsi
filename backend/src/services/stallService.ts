import { StallRepository, type FindAllParams } from '../repositories/stallRepository.ts';
import { MenuItemRepository } from '../repositories/menuItemRepository.ts';
import type { MenuItemDto, StallResponseDto } from '../dtos/stallDto.ts';
import { NotFoundError } from '../errors/NotFoundError.ts';
import { ForbiddenError } from '../errors/ForbiddenError.ts';
import type { AuthUser } from './tokenService.ts';
import type { CreateStallInput, UpdateStallInput } from '../schemas/stallSchema.ts';
import { withTransaction } from '../db/transaction.ts';
import { AuditLogService } from './auditLogService.ts';

type StallRow = NonNullable<Awaited<ReturnType<StallRepository['findById']>>>;

// Kolom bisnis warung yang dicatat ke metadata audit.
function snapshot(row: StallRow) {
  return {
    ownerId: row.ownerId,
    name: row.name,
    category: row.category,
    location: row.location,
    description: row.description,
  };
}

export class StallService {
  private stallRepository: StallRepository;
  private menuItemRepository: MenuItemRepository;
  private auditLogService: AuditLogService;

  constructor(
    stallRepository: StallRepository = new StallRepository(),
    menuItemRepository: MenuItemRepository = new MenuItemRepository(),
    auditLogService: AuditLogService = new AuditLogService(),
  ) {
    this.stallRepository = stallRepository;
    this.menuItemRepository = menuItemRepository;
    this.auditLogService = auditLogService;
  }

  // Mapping row DB -> DTO API (sekaligus logika bisnis isPopular).
  private toDto(row: StallRow): StallResponseDto {
    const avgRating = Number(row.avgRating);
    return {
      id: row.id,
      ownerId: row.ownerId,
      name: row.name,
      category: row.category,
      location: row.location,
      description: row.description,
      avgRating,
      reviewCount: row.reviewCount,
      isPopular: avgRating >= 4.7,
    };
  }

  async getAllStalls(params: FindAllParams) {
    const { rows, total } = await this.stallRepository.findAll(params);
    return { data: rows.map((row) => this.toDto(row)), total };
  }

  async getStallById(id: number): Promise<StallResponseDto> {
    const row = await this.stallRepository.findById(id);
    if (!row) throw new NotFoundError('Warung tidak ditemukan');
    return this.toDto(row);
  }

  async getStallMenus(id: number): Promise<MenuItemDto[]> {
    const row = await this.stallRepository.findById(id);
    if (!row) throw new NotFoundError('Warung tidak ditemukan');
    return this.menuItemRepository.findByStallId(id);
  }

  // ownerId datang dari token (diteruskan controller), bukan dari body.
  // Mutasi + audit dalam SATU transaksi.
  async createStall(input: CreateStallInput, ownerId: number): Promise<StallResponseDto> {
    const row = await withTransaction(async (tx) => {
      const created = await this.stallRepository.create({ ...input, ownerId }, tx);
      if (!created) throw new NotFoundError('Warung gagal dibuat');

      await this.auditLogService.record(
        {
          userId: ownerId,
          action: 'CREATE_STALL',
          targetTable: 'STALLS',
          targetId: created.id,
          metadata: { after: snapshot(created) },
        },
        tx,
      );
      return created;
    });
    return this.toDto(row);
  }

  async updateStall(id: number, input: UpdateStallInput, user: AuthUser): Promise<StallResponseDto> {
    const row = await withTransaction(async (tx) => {
      const current = await this.stallRepository.findById(id, tx);
      if (!current) throw new NotFoundError('Warung tidak ditemukan');

      // Otorisasi tingkat objek: role "owner" saja belum cukup,
      // warung yang diubah juga harus miliknya. Admin boleh mengubah semua warung.
      if (user.role !== 'admin' && current.ownerId !== user.id) {
        throw new ForbiddenError('Kamu hanya bisa mengubah warung milikmu sendiri');
      }

      const updated = await this.stallRepository.update(id, input, tx);
      if (!updated) throw new NotFoundError('Warung tidak ditemukan');

      const before = snapshot(current);
      const after = snapshot(updated);
      const changed = (Object.keys(after) as (keyof typeof after)[]).filter(
        (key) => after[key] !== before[key],
      );

      await this.auditLogService.record(
        {
          userId: user.id,
          action: 'UPDATE_STALL',
          targetTable: 'STALLS',
          targetId: id,
          metadata: { before, after, changed },
        },
        tx,
      );
      return updated;
    });
    return this.toDto(row);
  }

  async deleteStall(id: number, user: AuthUser): Promise<StallResponseDto> {
    const row = await withTransaction(async (tx) => {
      const removed = await this.stallRepository.remove(id, tx);
      if (!removed) throw new NotFoundError('Warung tidak ditemukan');

      await this.auditLogService.record(
        {
          userId: user.id,
          action: 'DELETE_STALL',
          targetTable: 'STALLS',
          targetId: id,
          metadata: { before: snapshot(removed) },
        },
        tx,
      );
      return removed;
    });
    return this.toDto(row);
  }
}