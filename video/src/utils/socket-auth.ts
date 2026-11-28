import jwt from 'jsonwebtoken';
import { config } from '../config/env';

export interface SocketUser {
  id: number;
  email: string;
  role: 'patient' | 'doctor' | 'admin';
}

/**
 * Проверка JWT-токена доступа, переданного в handshake Socket.IO.
 */
export function verifySocketToken(token: string | undefined): SocketUser | null {
  if (!token) {
    return null;
  }

  try {
    const decoded = jwt.verify(token, config.JWT_SECRET, {
      issuer: 'telemedicine-auth',
      audience: 'telemedicine-client',
    }) as jwt.JwtPayload & { type?: string };

    if (decoded.type !== 'access' || !decoded.sub) {
      return null;
    }

    return {
      id: Number(decoded.sub),
      email: String(decoded.email ?? ''),
      role: (decoded.role as SocketUser['role']) ?? 'patient',
    };
  } catch {
    return null;
  }
}
