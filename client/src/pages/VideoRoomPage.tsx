import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { io, type Socket } from 'socket.io-client';
import { api, tokenStore } from '../api/client';
import { useAuth } from '../hooks/useAuth';
import { MicIcon, MicOffIcon, VideoIcon, VideoOffIcon, PhoneOffIcon, SendIcon } from '../components/Icons';

interface ChatMessage {
  userId: number;
  role: string;
  text: string;
  sentAt: string;
}

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
};

export default function VideoRoomPage() {
  const { roomId = '' } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const socketRef = useRef<Socket | null>(null);
  const peerRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);

  const [status, setStatus] = useState('Подключение...');
  const [peerPresent, setPeerPresent] = useState(false);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');

  const appointmentId = searchParams.get('appointment');

  const createPeerConnection = useCallback((socket: Socket) => {
    const pc = new RTCPeerConnection(RTC_CONFIG);
    peerRef.current = pc;

    localStreamRef.current?.getTracks().forEach((track) => {
      pc.addTrack(track, localStreamRef.current as MediaStream);
    });

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        socket.emit('ice-candidate', { roomId, candidate: event.candidate });
      }
    };

    pc.ontrack = (event) => {
      const [stream] = event.streams;
      if (remoteVideoRef.current && stream) {
        remoteVideoRef.current.srcObject = stream;
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') {
        setStatus('Соединение установлено');
      } else if (pc.connectionState === 'failed') {
        setStatus('Соединение прервано');
      }
    };

    return pc;
  }, [roomId]);

  const sendOffer = useCallback(
    async (socket: Socket) => {
      const pc = peerRef.current ?? createPeerConnection(socket);
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      socket.emit('offer', { roomId, sdp: offer });
    },
    [createPeerConnection, roomId],
  );

  useEffect(() => {
    const token = tokenStore.access;
    if (!token) {
      navigate('/login');
      return;
    }

    let cancelled = false;

    const start = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        localStreamRef.current = stream;
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
        }
      } catch {
        setMediaError('Не удалось получить доступ к камере и микрофону. Разрешите доступ в браузере.');
      }

      const socket = io('/', { auth: { token }, path: '/socket.io' });
      socketRef.current = socket;

      socket.on('connect', () => {
        setStatus('Подключение к комнате');
        socket.emit('join-room', { roomId });
      });

      socket.on('room-joined', (payload: { peerPresent: boolean }) => {
        setPeerPresent(payload.peerPresent);
        setStatus(payload.peerPresent ? 'Собеседник в комнате' : 'Ожидание собеседника');
        if (payload.peerPresent && user?.role === 'doctor') {
          void sendOffer(socket);
        }
      });

      socket.on('peer-joined', () => {
        setPeerPresent(true);
        setStatus('Собеседник подключен');
        if (user?.role === 'doctor') {
          void sendOffer(socket);
        }
      });

      socket.on('peer-left', () => {
        setPeerPresent(false);
        setStatus('Собеседник покинул комнату');
      });

      socket.on('offer', async (payload: { sdp: RTCSessionDescriptionInit }) => {
        const pc = peerRef.current ?? createPeerConnection(socket);
        await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit('answer', { roomId, sdp: answer });
      });

      socket.on('answer', async (payload: { sdp: RTCSessionDescriptionInit }) => {
        const pc = peerRef.current;
        if (pc) {
          await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
        }
      });

      socket.on('ice-candidate', async (payload: { candidate: RTCIceCandidateInit }) => {
        const pc = peerRef.current;
        if (pc) {
          await pc.addIceCandidate(new RTCIceCandidate(payload.candidate));
        }
      });

      socket.on('chat-message', (message: ChatMessage) => {
        setMessages((prev) => [...prev, message]);
      });

      socket.on('consultation-ended', () => {
        setStatus('Консультация завершена');
      });

      socket.on('connect_error', () => {
        setStatus('Ошибка соединения с сервисом видеоконсультаций');
      });
    };

    void start();

    return () => {
      cancelled = true;
      socketRef.current?.emit('leave-room', { roomId });
      socketRef.current?.disconnect();
      socketRef.current = null;
      peerRef.current?.close();
      peerRef.current = null;
      localStreamRef.current?.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
    };
  }, [roomId, user?.role, createPeerConnection, sendOffer, navigate]);

  const toggleMic = () => {
    const track = localStreamRef.current?.getAudioTracks()[0];
    if (!track) {
      return;
    }
    track.enabled = !track.enabled;
    setMicOn(track.enabled);
  };

  const toggleCam = () => {
    const track = localStreamRef.current?.getVideoTracks()[0];
    if (!track) {
      return;
    }
    track.enabled = !track.enabled;
    setCamOn(track.enabled);
  };

  const sendMessage = () => {
    const text = draft.trim();
    if (!text) {
      return;
    }
    socketRef.current?.emit('chat-message', { roomId, text });
    setDraft('');
  };

  const endConsultation = () => {
    socketRef.current?.emit('end-consultation', { roomId });
    if (appointmentId && user?.role === 'doctor') {
      void apiComplete(appointmentId);
    }
    navigate('/appointments');
  };

  const apiComplete = async (id: string) => {
    try {
      await api.setAppointmentStatus(Number(id), 'completed');
    } catch {
      /* статус будет обновлен врачом на странице записей */
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-800">Видеоконсультация</h1>
          <p className="mt-0.5 text-sm text-slate-600">Комната: {roomId.slice(0, 8)}...</p>
        </div>
        <span className="badge bg-brand-100 text-brand-800">{status}</span>
      </div>

      {mediaError && (
        <p className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800">{mediaError}</p>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="card overflow-hidden lg:col-span-2">
          <video
            ref={remoteVideoRef}
            autoPlay
            playsInline
            className="aspect-video w-full bg-slate-900 object-cover"
          />
          <div className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="flex items-center gap-2">
              <button
                type="button"
                className={micOn ? 'btn-secondary' : 'btn-danger'}
                onClick={toggleMic}
                title={micOn ? 'Выключить микрофон' : 'Включить микрофон'}
                aria-label={micOn ? 'Выключить микрофон' : 'Включить микрофон'}
              >
                {micOn ? <MicIcon /> : <MicOffIcon />}
              </button>
              <button
                type="button"
                className={camOn ? 'btn-secondary' : 'btn-danger'}
                onClick={toggleCam}
                title={camOn ? 'Выключить камеру' : 'Включить камеру'}
                aria-label={camOn ? 'Выключить камеру' : 'Включить камеру'}
              >
                {camOn ? <VideoIcon /> : <VideoOffIcon />}
              </button>
            </div>
            <button
              type="button"
              className="btn-danger inline-flex items-center gap-2"
              onClick={endConsultation}
              title="Завершить консультацию"
            >
              <PhoneOffIcon />
              Завершить
            </button>
          </div>
        </div>

        <div className="space-y-4">
          <div className="card p-4">
            <div className="text-sm font-medium text-slate-700">Локальное видео</div>
            <video
              ref={localVideoRef}
              autoPlay
              muted
              playsInline
              className="mt-2 aspect-video w-full rounded-lg bg-slate-800 object-cover"
            />
          </div>

          <div className="card flex h-72 flex-col p-4">
            <div className="text-sm font-medium text-slate-700">Чат консультации</div>
            <div className="mt-2 flex-1 space-y-2 overflow-y-auto text-sm">
              {messages.length === 0 && (
                <p className="text-slate-400">Сообщений пока нет.</p>
              )}
              {messages.map((message, index) => (
                <div
                  key={index}
                  className={`rounded-lg px-3 py-2 ${
                    message.userId === user?.id
                      ? 'bg-brand-50 text-brand-900'
                      : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {message.text}
                </div>
              ))}
            </div>
            <div className="mt-3 flex gap-2">
              <input
                className="input"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    sendMessage();
                  }
                }}
                placeholder="Сообщение"
              />
              <button
                type="button"
                className="btn-primary inline-flex items-center gap-1.5"
                onClick={sendMessage}
                title="Отправить сообщение"
                aria-label="Отправить сообщение"
              >
                <SendIcon />
              </button>
            </div>
          </div>

          <p className="text-xs text-slate-500">
            {peerPresent
              ? 'Собеседник подключен к консультации.'
              : 'Ожидание подключения второй стороны.'}
          </p>
        </div>
      </div>
    </div>
  );
}
