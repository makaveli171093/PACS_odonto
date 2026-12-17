import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { UserRole } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateTechnicianDto, LoginDto, UpdateTechnicianDto } from './dto/auth.dto';
import { hashPassword, verifyPassword } from './password.util';
import { signAuthToken, verifyAuthToken } from './token.util';

export interface AuthenticatedTechnician {
  id: string;
  username: string;
  nombreCompleto: string;
  role: UserRole;
}

@Injectable()
export class AuthService implements OnModuleInit {
  private readonly logger = new Logger(AuthService.name);
  private readonly secret: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {
    this.secret = this.config.getOrThrow<string>('AUTH_SECRET');
  }

  async onModuleInit(): Promise<void> {
    const count = await this.prisma.technician.count();
    if (count === 0) {
      const username = this.config.getOrThrow<string>('INITIAL_ADMIN_USER').toLowerCase();
      const password = this.config.getOrThrow<string>('INITIAL_ADMIN_PASSWORD');
      const nombreCompleto = this.config.getOrThrow<string>('INITIAL_ADMIN_NAME');

      await this.prisma.technician.create({
        data: {
          username,
          nombreCompleto,
          passwordHash: hashPassword(password),
          role: UserRole.ADMIN,
          activo: true,
        },
      });
      this.logger.log(`Usuario inicial creado: "${username}" (ADMIN)`);
    }
  }

  async login(dto: LoginDto) {
    const username = dto.username.trim().toLowerCase();
    const user = await this.prisma.technician.findUnique({ where: { username } });

    if (!user || !verifyPassword(dto.password, user.passwordHash)) {
      throw new UnauthorizedException('Usuario o contraseña incorrectos');
    }
    if (!user.activo) {
      throw new UnauthorizedException('La cuenta de técnico está desactivada');
    }

    const accessToken = signAuthToken(
      { sub: user.id, username: user.username, role: user.role },
      this.secret,
    );

    return {
      accessToken,
      user: {
        id: user.id,
        username: user.username,
        nombreCompleto: user.nombreCompleto,
        role: user.role,
      },
    };
  }

  async validateBearerToken(token: string): Promise<AuthenticatedTechnician> {
    const payload = verifyAuthToken(token, this.secret);
    if (!payload) {
      throw new UnauthorizedException('Sesión inválida o expirada');
    }

    const user = await this.prisma.technician.findUnique({
      where: { id: payload.sub },
      select: { id: true, username: true, nombreCompleto: true, role: true, activo: true },
    });

    if (!user || !user.activo) {
      throw new UnauthorizedException('Cuenta de técnico inactiva o inexistente');
    }

    return {
      id: user.id,
      username: user.username,
      nombreCompleto: user.nombreCompleto,
      role: user.role,
    };
  }

  async listOptions() {
    return this.prisma.technician.findMany({
      select: { id: true, username: true, nombreCompleto: true, activo: true },
      orderBy: { nombreCompleto: 'asc' },
    });
  }

  async listAll() {
    return this.prisma.technician.findMany({
      select: {
        id: true,
        username: true,
        nombreCompleto: true,
        role: true,
        activo: true,
        createdAt: true,
        _count: { select: { studies: true } },
      },
      orderBy: { createdAt: 'asc' },
    });
  }

  async createTechnician(dto: CreateTechnicianDto) {
    const username = dto.username.trim().toLowerCase();
    if (!/^[a-z0-9._-]+$/.test(username)) {
      throw new BadRequestException(
        'El usuario solo puede contener letras, números, punto, guion y guion bajo',
      );
    }

    const exists = await this.prisma.technician.findUnique({ where: { username } });
    if (exists) {
      throw new ConflictException(`El usuario "${username}" ya existe`);
    }

    return this.prisma.technician.create({
      data: {
        username,
        nombreCompleto: dto.nombreCompleto.trim().toUpperCase(),
        passwordHash: hashPassword(dto.password),
        role: dto.role ?? UserRole.TECNICO,
        activo: true,
      },
      select: {
        id: true,
        username: true,
        nombreCompleto: true,
        role: true,
        activo: true,
        createdAt: true,
      },
    });
  }

  async updateTechnician(id: string, dto: UpdateTechnicianDto, currentAdminId: string) {
    const target = await this.prisma.technician.findUnique({ where: { id } });
    if (!target) {
      throw new NotFoundException('Técnico no encontrado');
    }

    if (id === currentAdminId && dto.activo === false) {
      throw new BadRequestException('No puedes desactivar tu propia cuenta en sesión');
    }

    return this.prisma.technician.update({
      where: { id },
      data: {
        ...(dto.nombreCompleto ? { nombreCompleto: dto.nombreCompleto.trim().toUpperCase() } : {}),
        ...(dto.password ? { passwordHash: hashPassword(dto.password) } : {}),
        ...(dto.role ? { role: dto.role } : {}),
        ...(dto.activo !== undefined ? { activo: dto.activo } : {}),
      },
      select: {
        id: true,
        username: true,
        nombreCompleto: true,
        role: true,
        activo: true,
        createdAt: true,
      },
    });
  }
}
