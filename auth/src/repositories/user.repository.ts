import type { RowDataPacket, ResultSetHeader } from 'mysql2';
import { pool } from '../config/database';
import type { UserRole } from '../services/token.service';

export interface UserRow extends RowDataPacket {
  id: number;
  first_name: string;
  last_name: string;
  email: string;
  password_salt: string;
  password_hash: string;
  subscription_expires_at: Date | null;
  role: UserRole;
  created_at: Date;
}

export interface PublicUser {
  id: number;
  firstName: string;
  lastName: string;
  email: string;
  role: UserRole;
  subscriptionExpiresAt: string | null;
  hasActiveSubscription: boolean;
}

export function toPublicUser(row: UserRow): PublicUser {
  const expiresAt = row.subscription_expires_at;
  const hasActiveSubscription = expiresAt !== null && new Date(expiresAt).getTime() > Date.now();
  return {
    id: row.id,
    firstName: row.first_name,
    lastName: row.last_name,
    email: row.email,
    role: row.role,
    subscriptionExpiresAt: expiresAt ? new Date(expiresAt).toISOString() : null,
    hasActiveSubscription,
  };
}

export async function findUserByEmail(email: string): Promise<UserRow | null> {
  const [rows] = await pool.query<UserRow[]>(
    'SELECT * FROM users WHERE email = ? LIMIT 1',
    [email.toLowerCase()],
  );
  return rows[0] ?? null;
}

export async function findUserById(id: number): Promise<UserRow | null> {
  const [rows] = await pool.query<UserRow[]>(
    'SELECT * FROM users WHERE id = ? LIMIT 1',
    [id],
  );
  return rows[0] ?? null;
}

export async function insertUser(input: {
  firstName: string;
  lastName: string;
  email: string;
  passwordSalt: string;
  passwordHash: string;
  role?: UserRole;
}): Promise<ResultSetHeader> {
  const [result] = await pool.execute<ResultSetHeader>(
    `INSERT INTO users (first_name, last_name, email, password_salt, password_hash, role)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      input.firstName,
      input.lastName,
      input.email.toLowerCase(),
      input.passwordSalt,
      input.passwordHash,
      input.role ?? 'patient',
    ],
  );
  return result;
}

export async function extendSubscription(
  userId: number,
  expiresAt: Date,
): Promise<void> {
  await pool.execute(
    'UPDATE users SET subscription_expires_at = ? WHERE id = ?',
    [expiresAt, userId],
  );
}

export async function countUsers(): Promise<number> {
  const [rows] = await pool.query<RowDataPacket[]>('SELECT COUNT(*) AS c FROM users');
  return Number(rows[0].c);
}
