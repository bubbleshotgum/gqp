import { createApp } from './app';
import { config } from './config/env';
import { checkDatabaseConnection, closeDatabase } from './config/database';

async function bootstrap(): Promise<void> {
  let attempts = 0;
  const MAX_ATTEMPTS = 20;

  while (attempts < MAX_ATTEMPTS) {
    try {
      await checkDatabaseConnection();
      console.log('[auth] Соединение с базой данных установлено');
      break;
    } catch (error) {
      attempts += 1;
      console.warn(`[auth] Ожидание базы данных, попытка ${attempts}/${MAX_ATTEMPTS}`);
      await new Promise((resolve) => setTimeout(resolve, 3000));
    }
  }

  const app = createApp();
  const server = app.listen(config.PORT, () => {
    console.log(`[auth] Сервис аутентификации запущен на порту ${config.PORT}`);
  });

  const shutdown = async (signal: string) => {
    console.log(`[auth] Получен сигнал ${signal}, остановка сервиса`);
    server.close();
    await closeDatabase();
    process.exit(0);
  };

  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
}

void bootstrap();
