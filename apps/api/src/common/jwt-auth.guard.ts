import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import * as jwt from 'jsonwebtoken';
import { AuthenticatedUser, RequestWithUser, UserRole } from './auth.types';

interface AccessTokenPayload {
  sub: string;
  tenantId: string;
  role: UserRole;
  email: string;
  type: 'access';
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<RequestWithUser>();
    const authHeader = req.headers['authorization'];
    const headerValue = Array.isArray(authHeader) ? authHeader[0] : authHeader;

    if (!headerValue || !headerValue.startsWith('Bearer ')) {
      throw new UnauthorizedException('Missing or invalid Bearer token');
    }

    const token = headerValue.slice('Bearer '.length).trim();
    const secret =
      process.env.JWT_ACCESS_SECRET ?? 'dev-access-secret-change-in-prod';

    try {
      const payload = jwt.verify(token, secret) as AccessTokenPayload;
      if (payload.type !== 'access') {
        throw new UnauthorizedException('Invalid token type');
      }

      const user: AuthenticatedUser = {
        userId: payload.sub,
        tenantId: payload.tenantId,
        role: payload.role,
        email: payload.email,
      };
      req.user = user;
      return true;
    } catch {
      throw new UnauthorizedException('Invalid or expired access token');
    }
  }
}
