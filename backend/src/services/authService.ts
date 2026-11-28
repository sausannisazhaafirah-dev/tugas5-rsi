import bcrypt from 'bcryptjs';
import { UserRepository } from '../repositories/userRepository.ts';
import { signToken } from './tokenService.ts';
import { AppError } from '../errors/AppError.ts';
import { UnauthorizedError } from '../errors/UnauthorizedError.ts';
import type { LoginInput, RegisterInput } from '../schemas/authSchema.ts';
import type { AuthUserDto, LoginResponseDto } from '../dtos/authDto.ts';
import { AuditLogService, type RequestMeta } from './auditLogService.ts';
import type { AuthUser } from './tokenService.ts';

type UserRow = NonNullable<Awaited<ReturnType<UserRepository['findAuthByEmail']>>>;

function getSaltRounds(): number {
  return Number(process.env.BCRYPT_SALT_ROUNDS ?? 10);
}

export class AuthService {
  private userRepository: UserRepository;
  private auditLogService: AuditLogService;

  constructor(
    userRepository: UserRepository = new UserRepository(),
    auditLogService: AuditLogService = new AuditLogService(),
  ) {
    this.userRepository = userRepository;
    this.auditLogService = auditLogService;
  }

  // passwordHash sengaja tidak ikut: bentuk respons API berbeda dari bentuk tabel.
  private toDto(row: UserRow): AuthUserDto {
    return { id: row.id, name: row.name, email: row.email, role: row.role };
  }

  async register(input: RegisterInput): Promise<AuthUserDto> {
    const existing = await this.userRepository.findByEmail(input.email);
    if (existing) throw new AppError(409, 'Email sudah terdaftar');

    // Password di-hash dulu, baru disimpan. Password asli tidak pernah masuk database.
    const passwordHash = await bcrypt.hash(input.password, getSaltRounds());

    const row = await this.userRepository.create({
      name: input.name,
      email: input.email,
      passwordHash,
      role: 'customer', // ditentukan server, bukan client
    });
    if (!row) throw new AppError(500, 'User gagal dibuat');

    return this.toDto(row);
  }

  async login(input: LoginInput, meta: RequestMeta): Promise<LoginResponseDto> {
    const row = await this.userRepository.findAuthByEmail(input.email);

    // Pesan sengaja sama untuk "email tidak terdaftar" dan "password salah",
    // supaya endpoint login tidak bisa dipakai menebak email yang terdaftar.
    if (!row) throw new UnauthorizedError('Email atau password salah');

    const passwordValid = await bcrypt.compare(input.password, row.passwordHash);
    if (!passwordValid) {
      // Password salah untuk akun yang ada -> dicatat sebagai LOGIN gagal (best-effort).
      await this.auditLogService.recordAuth('LOGIN', row, meta, 'failed');
      throw new UnauthorizedError('Email atau password salah');
    }

    const user = this.toDto(row);
    await this.auditLogService.recordAuth('LOGIN', user, meta); // best-effort
    return {
      token: signToken(user),
      tokenType: 'Bearer',
      expiresIn: process.env.JWT_EXPIRES_IN ?? '2h',
      user,
    };
  }

  // JWT bersifat stateless: logout di server cukup mencatat audit (best-effort),
  // lalu frontend menghapus token. Gagal audit tidak menggagalkan logout.
  async logout(user: AuthUser, meta: RequestMeta): Promise<void> {
    await this.auditLogService.recordAuth('LOGOUT', user, meta);
  }
}