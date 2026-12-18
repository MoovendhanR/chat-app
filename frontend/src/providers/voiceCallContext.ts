import { createContext, useContext } from 'react';
import type { PublicUser } from '@/types';

type VoiceCallIdentity = {
  callId: string;
  conversationId: string;
  peer: PublicUser;
  muted: boolean;
  kind: 'audio' | 'video';
};

export type VoiceCallState =
  | { phase: 'idle' }
  | (VoiceCallIdentity & { phase: 'incoming' | 'outgoing' | 'connecting' })
  | (VoiceCallIdentity & { phase: 'active'; startedAt: number });

export type VoiceCallContextValue = {
  call: VoiceCallState;
  remoteStream: MediaStream | null;
  localStream: MediaStream | null;
  cameraEnabled: boolean;
  startCall: (conversationId: string, kind?: 'audio' | 'video') => Promise<void>;
  acceptCall: () => Promise<void>;
  rejectCall: () => void;
  cancelCall: () => void;
  hangup: () => void;
  toggleMute: () => void;
  toggleVideo: () => void;
};

export const VoiceCallContext = createContext<VoiceCallContextValue | null>(null);

export function useVoiceCall(): VoiceCallContextValue {
  const context = useContext(VoiceCallContext);
  if (!context) throw new Error('useVoiceCall must be used within VoiceCallProvider');
  return context;
}
