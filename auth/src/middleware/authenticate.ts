import type { Request, Response, NextFunction } from 'express';
import { verifyAccessToken, type AccessTokenPayload } from '../services/token.service';

export interface AuthenticatedRequest extends Request {
  user?: AccessTokenPayload;
}

/**
 * Проверка JWT-токена доступа в заголовке Authorization: Bearer <token>.
 */
export function authenticate(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;

  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Требуется авторизация' });
    return;
  }

  try {
    const payload = verifyAccessToken(header.slice(7));
    req.user = payload;
    next();
  } catch {
    res.status(401).json({ error: 'Сессия недействительна или истекла' });
  }
}

/**
 * Ограничение доступа по роли пользователя.
 */
export function requireRole(...roles: Array<AccessTokenPayload['role']>) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Требуется авторизация' });
      return;
    }
    if (!roles.includes(req.user.role)) {
      res.status(403).json({ error: 'Недостаточно прав для выполнения операции' });
      return;
    }
    next();
  };
}
