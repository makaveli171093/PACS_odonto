import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { Request } from 'express';
import { AuthenticatedTechnician, AuthService } from './auth.service';

export interface RequestWithTechnician extends Request {
  user: AuthenticatedTechnician;
}

@Injectable()
export class TechAuthGuard implements CanActivate {
  constructor(private readonly authService: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request>();
    const header = req.headers.authorization;
    const queryToken = typeof req.query.token === 'string' ? req.query.token : undefined;

    let token: string | undefined;
    if (header && header.startsWith('Bearer ')) {
      token = header.slice('Bearer '.length).trim();
    } else if (queryToken) {
      token = queryToken.trim();
    }

    if (!token) {
      throw new UnauthorizedException('Se requiere iniciar sesión de técnico RX');
    }

    (req as RequestWithTechnician).user = await this.authService.validateBearerToken(token);
    return true;
  }
}

@Injectable()
export class AdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<RequestWithTechnician>();
    if (!req.user || req.user.role !== UserRole.ADMIN) {
      throw new ForbiddenException('Esta acción requiere rol ADMIN');
    }
    return true;
  }
}
