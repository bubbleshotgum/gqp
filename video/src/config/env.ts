import { config as loadEnv } from 'dotenv';
import { z } from 'zod';

loadEnv();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4001),
  JWT_SECRET: z.string().min(16).default('change-me-in-production-secret-key'),
  AUTH_SERVICE_URL: z.string().default('http://auth:4000'),
  CORS_ORIGIN: z.string().default('*'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Ошибка конфигурации окружения:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const config = parsed.data;
