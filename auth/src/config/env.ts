import { config as loadEnv } from 'dotenv';
import { z } from 'zod';

loadEnv();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  DB_HOST: z.string().default('database'),
  DB_PORT: z.coerce.number().int().positive().default(3306),
  DB_USER: z.string().default('telemed'),
  DB_PASSWORD: z.string().default('telemed'),
  DB_NAME: z.string().default('telemedicine'),
  JWT_SECRET: z.string().min(16).default('change-me-in-production-secret-key'),
  JWT_ACCESS_TTL: z.string().default('15m'),
  JWT_REFRESH_TTL: z.string().default('30d'),
  VIDEO_SERVICE_URL: z.string().default('http://video:4001'),
  CORS_ORIGIN: z.string().default('*'),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Ошибка конфигурации окружения:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const config = parsed.data;

export type AppConfig = typeof config;
