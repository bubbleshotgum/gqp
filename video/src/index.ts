import http from 'node:http';
import { Server as SocketIOServer } from 'socket.io';
import { createApp } from './app';
import { config } from './config/env';
import { registerSocketHandlers, socketCorsOrigin } from './services/socket.service';

const app = createApp();
const server = http.createServer(app);

const io = new SocketIOServer(server, {
  cors: {
    origin: socketCorsOrigin === '*' ? true : socketCorsOrigin.split(','),
    methods: ['GET', 'POST'],
  },
  transports: ['websocket', 'polling'],
});

registerSocketHandlers(io);

server.listen(config.PORT, () => {
  console.log(`[video] Сервис видеоконсультаций запущен на порту ${config.PORT}`);
});

const shutdown = (signal: string) => {
  console.log(`[video] Получен сигнал ${signal}, остановка сервиса`);
  io.close();
  server.close(() => process.exit(0));
};

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
