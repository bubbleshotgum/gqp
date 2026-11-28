import crypto from 'node:crypto';

const SCRYPT_KEYLEN = 64;
const SALT_BYTES = 32;

/**
 * Генерация индивидуальной соли для пользователя.
 * Соль передается в базу данных в открытом виде (поле users.password_salt).
 */
export function generateSalt(): string {
  return crypto.randomBytes(SALT_BYTES).toString('hex');
}

/**
 * Вычисление хэша пароля алгоритмом scrypt.
 * Используется только штатный модуль crypto, отсутствуют нативные зависимости.
 */
export function hashPassword(password: string, salt: string): string {
  return crypto
    .scryptSync(password.normalize('NFKC'), salt, SCRYPT_KEYLEN, { N: 16384, r: 8, p: 1 })
    .toString('hex');
}

/**
 * Проверка пароля с постоянным временем сравнения.
 */
export function verifyPassword(password: string, salt: string, expectedHash: string): boolean {
  const actual = Buffer.from(hashPassword(password, salt), 'hex');
  const expected = Buffer.from(expectedHash, 'hex');
  if (actual.length !== expected.length) {
    return false;
  }
  return crypto.timingSafeEqual(actual, expected);
}

/**
 * Проверка стойкости пароля согласно требованиям к регистрации.
 */
export function isStrongPassword(password: string): boolean {
  return (
    password.length >= 8 &&
    password.length <= 72 &&
    /[a-zа-я]/.test(password) &&
    /[A-ZА-Я]/.test(password) &&
    /\d/.test(password)
  );
}

/**
 * Хэш токена обновления сессии для хранения в базе данных.
 */
export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}
