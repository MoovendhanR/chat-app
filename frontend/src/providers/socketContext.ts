import { createContext, useContext } from 'react';
import type { RelaySocket } from '@/lib/socket';

export const SocketContext = createContext<RelaySocket | null>(null);

/** The live socket (null until <SocketProvider> has mounted). */
export const useSocket = () => useContext(SocketContext);
