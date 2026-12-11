import { io, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, ServerToClientEvents } from '@/types';

export type RelaySocket = Socket<ServerToClientEvents, ClientToServerEvents>;

let socket: RelaySocket | null = null;

/** Lazily created singleton. Connects to the same origin (proxied by Vite in development). */
export function getSocket(): RelaySocket {
  if (!socket) {
    socket = io({
      path: '/socket.io',
      withCredentials: true,
      autoConnect: false,
      transports: ['websocket', 'polling'],
      reconnectionDelay: 1000,
      reconnectionDelayMax: 10_000,
    });
  }
  return socket;
}

export function disconnectSocket() {
  if (socket) {
    socket.removeAllListeners();
    socket.disconnect();
    socket = null;
  }
}
