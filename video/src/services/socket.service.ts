import { Server as SocketIOServer, type Socket } from 'socket.io';
import { verifySocketToken, type SocketUser } from '../utils/socket-auth';
import { config } from '../config/env';

interface RoomParticipant {
  socketId: string;
  user: SocketUser;
}

interface Room {
  id: string;
  participants: Map<string, RoomParticipant>;
  startedAt: Date | null;
}

const rooms = new Map<string, Room>();

function getRoom(roomId: string): Room {
  let room = rooms.get(roomId);
  if (!room) {
    room = { id: roomId, participants: new Map(), startedAt: null };
    rooms.set(roomId, room);
  }
  return room;
}

/**
 * Регистрация обработчиков событий Socket.IO для видеоконсультаций.
 *
 * Протокол обмена сигналами WebRTC:
 *   join-room -> room-joined -> offer / answer / ice-candidate
 */
export function registerSocketHandlers(io: SocketIOServer): void {
  io.use((socket, next) => {
    const token =
      (socket.handshake.auth?.token as string | undefined) ??
      (socket.handshake.query?.token as string | undefined);

    const user = verifySocketToken(token);
    if (!user) {
      next(new Error('Требуется авторизация'));
      return;
    }

    socket.data.user = user;
    next();
  });

  io.on('connection', (socket: Socket) => {
    const user = socket.data.user as SocketUser;

    socket.on('join-room', (payload: { roomId?: string }) => {
      const roomId = payload?.roomId;
      if (!roomId) {
        socket.emit('error', { message: 'Идентификатор комнаты не указан' });
        return;
      }

      const room = getRoom(roomId);
      const peerPresent = room.participants.size > 0;

      socket.join(roomId);
      room.participants.set(socket.id, { socketId: socket.id, user });

      socket.emit('room-joined', {
        roomId,
        peerPresent,
        role: user.role,
        startedAt: room.startedAt,
      });

      socket.to(roomId).emit('peer-joined', {
        userId: user.id,
        role: user.role,
      });

      if (!room.startedAt) {
        room.startedAt = new Date();
      }
    });

    socket.on('offer', (payload: { roomId: string; sdp: unknown }) => {
      socket.to(payload.roomId).emit('offer', { sdp: payload.sdp, userId: user.id });
    });

    socket.on('answer', (payload: { roomId: string; sdp: unknown }) => {
      socket.to(payload.roomId).emit('answer', { sdp: payload.sdp, userId: user.id });
    });

    socket.on('ice-candidate', (payload: { roomId: string; candidate: unknown }) => {
      socket.to(payload.roomId).emit('ice-candidate', {
        candidate: payload.candidate,
        userId: user.id,
      });
    });

    socket.on('chat-message', (payload: { roomId: string; text: string }) => {
      const text = String(payload?.text ?? '').slice(0, 2000);
      if (!text.trim()) {
        return;
      }
      io.to(payload.roomId).emit('chat-message', {
        userId: user.id,
        role: user.role,
        text,
        sentAt: new Date().toISOString(),
      });
    });

    socket.on('end-consultation', (payload: { roomId: string }) => {
      io.to(payload.roomId).emit('consultation-ended', {
        roomId: payload.roomId,
        endedAt: new Date().toISOString(),
      });
    });

    socket.on('leave-room', (payload: { roomId: string }) => {
      const room = rooms.get(payload.roomId);
      if (room) {
        room.participants.delete(socket.id);
        socket.to(payload.roomId).emit('peer-left', { userId: user.id });
        if (room.participants.size === 0) {
          rooms.delete(payload.roomId);
        }
      }
      void socket.leave(payload.roomId);
    });

    socket.on('disconnect', () => {
      for (const [roomId, room] of rooms.entries()) {
        if (room.participants.delete(socket.id)) {
          socket.to(roomId).emit('peer-left', { userId: user.id });
          if (room.participants.size === 0) {
            rooms.delete(roomId);
          }
        }
      }
    });
  });
}

export function getRoomStats(): { rooms: number; participants: number } {
  let participants = 0;
  for (const room of rooms.values()) {
    participants += room.participants.size;
  }
  return { rooms: rooms.size, participants };
}

export const socketCorsOrigin = config.CORS_ORIGIN;
