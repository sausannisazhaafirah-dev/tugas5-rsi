import { ReviewRepository } from '../repositories/reviewRepository.ts';
import { StallRepository } from '../repositories/stallRepository.ts';
import { AppError } from '../errors/AppError.ts';
import { NotFoundError } from '../errors/NotFoundError.ts';
import { ForbiddenError } from '../errors/ForbiddenError.ts';
import type { AuthUser } from './tokenService.ts';
import type { CreateReviewInput } from '../schemas/reviewSchema.ts';
import { withTransaction } from '../db/transaction.ts';
import { AuditLogService } from './auditLogService.ts';

export class ReviewService {
  private reviewRepository: ReviewRepository;
  private stallRepository: StallRepository;
  private auditLogService: AuditLogService;

  constructor(
    reviewRepository: ReviewRepository = new ReviewRepository(),
    stallRepository: StallRepository = new StallRepository(),
    auditLogService: AuditLogService = new AuditLogService(),
  ) {
    this.reviewRepository = reviewRepository;
    this.stallRepository = stallRepository;
    this.auditLogService = auditLogService;
  }

  // JOIN dengan USERS (userName) dan STALLS (stallName), tetap dari Tugas 2.
  async getAllReviews(stallId?: number) {
    return this.reviewRepository.findAllWithUser(stallId);
  }

  async getReviewById(id: number) {
    const row = await this.reviewRepository.findByIdWithUser(id);
    if (!row) throw new NotFoundError('Review tidak ditemukan');
    return row;
  }

  // userId datang dari token (diteruskan controller), bukan dari body.
  async createReview(stallId: number, userId: number, input: CreateReviewInput) {
    const stall = await this.stallRepository.findById(stallId);
    if (!stall) throw new NotFoundError('Warung tidak ditemukan');

    const existing = await this.reviewRepository.findByUserAndStall(userId, stallId);
    if (existing) throw new AppError(409, 'Kamu sudah pernah memberi review untuk warung ini');

    // Insert review + hitung ulang rating warung + audit dalam SATU transaksi.
    const row = await withTransaction(async (tx) => {
      const created = await this.reviewRepository.create(
        { stallId, userId, rating: input.rating, comment: input.comment ?? null },
        tx,
      );
      if (!created) throw new AppError(500, 'Review gagal disimpan');

      await this.reviewRepository.recalcStallStats(stallId, tx); // rating warung ikut diperbarui
      await this.auditLogService.record(
        {
          userId,
          action: 'CREATE_REVIEW',
          targetTable: 'REVIEWS',
          targetId: created.id,
          metadata: {
            after: { stallId, rating: created.rating, comment: created.comment },
          },
        },
        tx,
      );
      return created;
    });

    return this.getReviewById(row.id);
  }

  // Hanya penulis review atau admin yang boleh menghapus.
  async deleteReview(id: number, user: AuthUser) {
    const existing = await this.getReviewById(id); // 404 bila tidak ada
    if (user.role !== 'admin' && existing.userId !== user.id) {
      throw new ForbiddenError('Kamu hanya bisa menghapus review milikmu sendiri');
    }

    await withTransaction(async (tx) => {
      await this.reviewRepository.remove(id, tx); // LIKES & FLAGS ikut terhapus (cascade)
      await this.reviewRepository.recalcStallStats(existing.stallId, tx);
      await this.auditLogService.record(
        {
          userId: user.id,
          action: 'DELETE_REVIEW',
          targetTable: 'REVIEWS',
          targetId: id,
          metadata: {
            before: {
              stallId: existing.stallId,
              userId: existing.userId,
              rating: existing.rating,
              comment: existing.comment,
            },
          },
        },
        tx,
      );
    });
    return existing;
  }
}