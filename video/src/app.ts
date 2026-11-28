import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { config } from './config/env';
import { getRoomStats } from './services/socket.service';

export function createApp(): express.Express {
  const app = express();

  // Приложение работает за обратным прокси (nginx), который передает
  // заголовок X-Forwarded-For. Без доверия прокси механизм ограничения
  // частоты запросов не может определить адрес клиента.
  app.set('trust proxy', 1);

  app.use(helmet());
  app.use(cors({ origin: config.CORS_ORIGIN === '*' ? true : config.CORS_ORIGIN.split(',') }));
  app.use(express.json({ limit: '256kb' }));

  app.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'video',
      timestamp: new Date().toISOString(),
      ...getRoomStats(),
    });
  });

  app.use((_req, res) => {
    res.status(404).json({ error: 'Маршрут не найден' });
  });

  return app;
}
