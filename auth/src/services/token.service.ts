import jwt, { type SignOptions } from 'jsonwebtoken';
import crypto from 'node:crypto';
import { config } from '../config/env';

export type UserRole = 'patient' | 'doctor' | 'admin';

export interface TokenPayload {
  sub: number;
  email: string;
  role: UserRole;
  type: 'access' | 'refresh';
  jti?: string;
}

export interface AccessTokenPayload {
  sub: number;
  email: string;
  role: UserRole;
  type: 'access';
}

export function signAccessToken(payload: Omit<TokenPayload, 'type'>): string {
  const options: SignOptions = {
    expiresIn: config.JWT_ACCESS_TTL as SignOptions['expiresIn'],
    issuer: 'telemedicine-auth',
    audience: 'telemedicine-client',
  };
  return jwt.sign({ ...payload, type: 'access' }, config.JWT_SECRET, options);
}

export function signRefreshToken(payload: Omit<TokenPayload, 'type' | 'jti'>): string {
  const options: SignOptions = {
    expiresIn: config.JWT_REFRESH_TTL as SignOptions['expiresIn'],
    issuer: 'telemedicine-auth',
    audience: 'telemedicine-client',
  };
  // Уникальный идентификатор сессии гарантирует, что два refresh-токена,
  // сформированные в одну секунду, различаются и не конфликтуют в БД.
  return jwt.sign({ ...payload, type: 'refresh', jti: createSessionId() }, config.JWT_SECRET, options);
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  const decoded = jwt.verify(token, config.JWT_SECRET, {
    issuer: 'telemedicine-auth',
    audience: 'telemedicine-client',
  }) as unknown as AccessTokenPayload;

  if (decoded.type !== 'access') {
    throw new Error('Неверный тип токена');
  }
  return decoded;
}

export function verifyRefreshToken(token: string): TokenPayload {
  const decoded = jwt.verify(token, config.JWT_SECRET, {
    issuer: 'telemedicine-auth',
    audience: 'telemedicine-client',
  }) as unknown as TokenPayload;

  if (decoded.type !== 'refresh') {
    throw new Error('Неверный тип токена');
  }
  return decoded;
}

/** Случайный идентификатор сессии для дополнительной привязки токена. */
export function createSessionId(): string {
  return crypto.randomUUID();
}
