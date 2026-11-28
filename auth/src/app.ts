import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { config } from './config/env';
import { errorHandler } from './utils/http';
import authRoutes from './routes/auth.routes';
import subscriptionRoutes from './routes/subscriptions.routes';
import doctorRoutes from './routes/doctors.routes';
import appointmentRoutes from './routes/appointments.routes';
import medicalRecordRoutes from './routes/medical-records.routes';
import catalogRoutes from './routes/catalog.routes';

export function createApp(): express.Express {
  const app = express();

  // Приложение работает за обратным прокси (nginx), который передает
  // заголовок X-Forwarded-For. Без доверия прокси механизм ограничения
  // частоты запросов не может определить адрес клиента.
  app.set('trust proxy', 1);

  app.use(helmet());
  app.use(cors({ origin: config.CORS_ORIGIN === '*' ? true : config.CORS_ORIGIN.split(',') }));
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true }));

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', service: 'auth', timestamp: new Date().toISOString() });
  });

  app.use(
    '/api/auth',
    rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: 100,
      standardHeaders: 'draft-7',
      legacyHeaders: false,
      message: { error: 'Превышено количество попыток, повторите позднее' },
    }),
    authRoutes,
  );

  app.use('/api/subscriptions', subscriptionRoutes);
  app.use('/api/doctors', doctorRoutes);
  app.use('/api/appointments', appointmentRoutes);
  app.use('/api/medical-records', medicalRecordRoutes);
  app.use('/api/specialties', catalogRoutes);

  app.use((_req, res) => {
    res.status(404).json({ error: 'Маршрут не найден' });
  });

  app.use(errorHandler);

  return app;
}
