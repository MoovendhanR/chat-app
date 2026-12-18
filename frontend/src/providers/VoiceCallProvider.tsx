import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import toast from 'react-hot-toast';
import { VoiceCallOverlay } from '@/components/call/VoiceCallOverlay';
import { useSocket } from '@/providers/socketContext';
import type {
  VoiceCallActionResult,
  VoiceCallDescription,
  VoiceCallEndReason,
  VoiceCallErrorCode,
  VoiceCallStartResult,
  VoiceIceCandidate,
  PublicUser,
} from '@/types';
import type { RelaySocket } from '@/lib/socket';
import { VoiceCallContext, type VoiceCallContextValue, type VoiceCallState } from './voiceCallContext';

const IDLE_CALL: VoiceCallState = { phase: 'idle' };
const ACK_TIMEOUT_MS = 6_000;
const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

type CallActionEvent =
  | 'voice:call:accept'
  | 'voice:call:active'
  | 'voice:call:reject'
  | 'voice:call:cancel'
  | 'voice:call:hangup';

function withAck<T>(emit: (ack: (result: T) => void) => void): Promise<T | null> {
  return new Promise((resolve) => {
    const timer = window.setTimeout(() => resolve(null), ACK_TIMEOUT_MS);
    emit((result) => {
      window.clearTimeout(timer);
      resolve(result);
    });
  });
}

function errorText(code: VoiceCallErrorCode): string {
  switch (code) {
    case 'OFFLINE':
      return 'This person is offline and can’t receive a call right now.';
    case 'BUSY':
      return 'You or this person is already in a call.';
    case 'NOT_DIRECT':
      return 'Audio calls are available in direct chats only.';
    case 'FORBIDDEN':
    case 'NOT_FOUND':
      return 'This conversation is no longer available for calling.';
    case 'INVALID_STATE':
      return 'This call has already ended.';
    case 'INVALID_REQUEST':
      return 'The call request was invalid.';
    default:
      return 'Could not connect the call. Please try again.';
  }
}

function microphoneError(error: unknown): string {
  if (error instanceof DOMException && error.name === 'NotAllowedError') {
    return 'Microphone access was denied. Allow microphone access and try again.';
  }
  if (error instanceof DOMException && error.name === 'NotFoundError') {
    return 'No microphone was found on this device.';
  }
  if (error instanceof Error && error.message) return error.message;
  return 'Could not access the microphone.';
}

function emitAction(socket: RelaySocket | null, event: CallActionEvent, callId: string): Promise<VoiceCallActionResult | null> {
  if (!socket?.connected) return Promise.resolve(null);
  return withAck((ack) => socket.emit(event, { callId }, ack));
}

export function VoiceCallProvider({ children }: { children: ReactNode }) {
  const socket = useSocket();
  const [call, setCall] = useState<VoiceCallState>(IDLE_CALL);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [cameraEnabled, setCameraEnabled] = useState(true);
  const callRef = useRef<VoiceCallState>(IDLE_CALL);
  const peerConnectionRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const pendingCandidatesRef = useRef<VoiceIceCandidate[]>([]);

  const updateCall = useCallback((next: VoiceCallState) => {
    callRef.current = next;
    setCall(next);
  }, []);

  const resetCall = useCallback((callId?: string) => {
    const current = callRef.current;
    if (callId && current.phase !== 'idle' && current.callId !== callId) return;

    if (peerConnectionRef.current) {
      peerConnectionRef.current.onicecandidate = null;
      peerConnectionRef.current.ontrack = null;
      peerConnectionRef.current.onconnectionstatechange = null;
      peerConnectionRef.current.close();
      peerConnectionRef.current = null;
    }
    localStreamRef.current?.getTracks().forEach((track) => track.stop());
    localStreamRef.current = null;
    setLocalStream(null);
    setCameraEnabled(true);
    pendingCandidatesRef.current = [];
    setRemoteStream(null);
    updateCall(IDLE_CALL);
  }, [updateCall]);

  const createPeerConnection = useCallback(
    async (callId: string): Promise<RTCPeerConnection> => {
      if (!socket?.connected) throw new Error('Real-time connection is not ready. Please try again.');
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera and microphone access is not available in this browser.');

      const current = callRef.current;
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: current.phase !== 'idle' && current.kind === 'video',
      });
      localStreamRef.current = stream;
      setLocalStream(stream);
      setCameraEnabled(true);
      const peerConnection = new RTCPeerConnection({ iceServers: ICE_SERVERS });
      peerConnectionRef.current = peerConnection;
      stream.getTracks().forEach((track) => peerConnection.addTrack(track, stream));

      peerConnection.onicecandidate = (event) => {
        if (event.candidate && socket.connected) {
          const candidate = event.candidate;
          const iceCandidate: VoiceIceCandidate = {
            candidate: candidate.candidate,
            sdpMid: candidate.sdpMid,
            sdpMLineIndex: candidate.sdpMLineIndex,
            ...(candidate.usernameFragment ? { usernameFragment: candidate.usernameFragment } : {}),
          };
          socket.emit('voice:ice', { callId, candidate: iceCandidate });
        }
      };
      peerConnection.ontrack = (event) => {
        const streamFromPeer = event.streams[0] ?? new MediaStream([event.track]);
        setRemoteStream(streamFromPeer);
      };
      peerConnection.onconnectionstatechange = () => {
        const current = callRef.current;
        if (current.phase === 'idle' || current.callId !== callId) return;
        if (peerConnection.connectionState === 'connected' && current.phase !== 'active') {
          updateCall({ ...current, phase: 'active', startedAt: Date.now() });
          void emitAction(socket, 'voice:call:active', callId).then((result) => {
            if (!result?.ok) {
              console.error('Failed to record active voice call:', result ? errorText(result.code) : 'Acknowledgement timed out');
              toast.error('The call duration could not be recorded.');
            }
          });
        } else if (peerConnection.connectionState === 'failed') {
          toast.error('The call connection failed.');
          if (socket.connected) socket.emit('voice:call:hangup', { callId }, () => {});
          resetCall(callId);
        }
      };

      return peerConnection;
    },
    [resetCall, socket, updateCall],
  );

  const addRemoteCandidate = useCallback(async (callId: string, candidate: VoiceIceCandidate) => {
    const current = callRef.current;
    const peerConnection = peerConnectionRef.current;
    if (current.phase === 'idle' || current.callId !== callId || !peerConnection) return;
    if (!peerConnection.remoteDescription) {
      pendingCandidatesRef.current.push(candidate);
      return;
    }
    await peerConnection.addIceCandidate(candidate);
  }, []);

  const flushRemoteCandidates = useCallback(async (peerConnection: RTCPeerConnection) => {
    for (const candidate of pendingCandidatesRef.current.splice(0)) {
      await peerConnection.addIceCandidate(candidate);
    }
  }, []);

  const handleSignalFailure = useCallback(
    (callId: string, error: unknown) => {
      console.error('Voice call signaling failed:', error);
      toast.error('The audio connection could not be established.');
      if (socket?.connected) socket.emit('voice:call:hangup', { callId }, () => {});
      resetCall(callId);
    },
    [resetCall, socket],
  );

  const startCall = useCallback(
    async (conversationId: string, kind: 'audio' | 'video' = 'audio') => {
      if (!socket?.connected) {
        toast.error('Real-time connection is not ready. Please try again.');
        return;
      }
      if (callRef.current.phase !== 'idle') {
        toast.error('Finish the current call before starting another.');
        return;
      }
      if (!navigator.mediaDevices?.getUserMedia || typeof RTCPeerConnection === 'undefined') {
        toast.error(`${kind === 'video' ? 'Video' : 'Audio'} calls are not supported in this browser.`);
        return;
      }

      const result = await withAck<VoiceCallStartResult>((ack) =>
        socket.emit('voice:call:start', { conversationId, kind }, ack),
      );
      if (!result) {
        toast.error('The call request timed out. Please try again.');
        return;
      }
      if (!result.ok) {
        toast.error(errorText(result.code));
        return;
      }
      updateCall({
        phase: 'outgoing',
        callId: result.callId,
        conversationId,
        peer: result.peer,
        muted: false,
        kind,
      });
    },
    [socket, updateCall],
  );

  const acceptCall = useCallback(async () => {
    const current = callRef.current;
    if (current.phase !== 'incoming' || !socket?.connected) return;
    updateCall({ ...current, phase: 'connecting' });

    try {
      await createPeerConnection(current.callId);
      const result = await emitAction(socket, 'voice:call:accept', current.callId);
      if (!result?.ok) {
        toast.error(result ? errorText(result.code) : 'The call request timed out.');
        resetCall(current.callId);
      }
    } catch (error) {
      toast.error(microphoneError(error));
      await emitAction(socket, 'voice:call:reject', current.callId);
      resetCall(current.callId);
    }
  }, [createPeerConnection, resetCall, socket, updateCall]);

  const rejectCall = useCallback(() => {
    const current = callRef.current;
    if (current.phase !== 'incoming') return;
    void emitAction(socket, 'voice:call:reject', current.callId);
    resetCall(current.callId);
  }, [resetCall, socket]);

  const cancelCall = useCallback(() => {
    const current = callRef.current;
    if (current.phase !== 'outgoing') return;
    void (async () => {
      const result = await emitAction(socket, 'voice:call:cancel', current.callId);
      if (!result?.ok && socket?.connected) {
        await emitAction(socket, 'voice:call:hangup', current.callId);
      }
      resetCall(current.callId);
    })();
  }, [resetCall, socket]);

  const hangup = useCallback(() => {
    const current = callRef.current;
    if (current.phase === 'idle' || current.phase === 'incoming' || current.phase === 'outgoing') return;
    void emitAction(socket, 'voice:call:hangup', current.callId);
    resetCall(current.callId);
  }, [resetCall, socket]);

  const toggleMute = useCallback(() => {
    const current = callRef.current;
    if (current.phase !== 'active') return;
    const muted = !current.muted;
    localStreamRef.current?.getAudioTracks().forEach((track) => {
      track.enabled = !muted;
    });
    updateCall({ ...current, muted });
  }, [updateCall]);

  const toggleVideo = useCallback(() => {
    const current = callRef.current;
    if (current.phase !== 'active' || current.kind !== 'video') return;
    const videoTrack = localStreamRef.current?.getVideoTracks()[0];
    if (!videoTrack) return;
    const enabled = !videoTrack.enabled;
    videoTrack.enabled = enabled;
    setCameraEnabled(enabled);
  }, []);

  const value: VoiceCallContextValue = {
    call,
    remoteStream,
    localStream,
    cameraEnabled,
    startCall,
    acceptCall,
    rejectCall,
    cancelCall,
    hangup,
    toggleMute,
    toggleVideo,
  };

  useEffect(() => {
    if (!socket) return;

    const onIncoming = ({
      callId,
      conversationId,
      caller,
      kind,
    }: {
      callId: string;
      conversationId: string;
      caller: PublicUser;
      kind: 'audio' | 'video';
    }) => {
      if (callRef.current.phase !== 'idle') {
        void emitAction(socket, 'voice:call:reject', callId);
        return;
      }
      updateCall({ phase: 'incoming', callId, conversationId, peer: caller, muted: false, kind });
    };
    const onAccepted = ({ callId }: { callId: string }) => {
      const current = callRef.current;
      if (current.phase !== 'outgoing' || current.callId !== callId) return;
      updateCall({ ...current, phase: 'connecting' });
      void (async () => {
        try {
          const peerConnection = await createPeerConnection(callId);
          const offer = await peerConnection.createOffer();
          await peerConnection.setLocalDescription(offer);
          const sdp = peerConnection.localDescription?.sdp;
          if (!sdp || !socket.connected) throw new Error('Could not create an audio offer.');
          const description: VoiceCallDescription = { type: 'offer', sdp };
          socket.emit('voice:offer', { callId, description });
        } catch (error) {
          handleSignalFailure(callId, error);
        }
      })();
    };
    const onOffer = ({ callId, description }: { callId: string; description: VoiceCallDescription }) => {
      void (async () => {
        try {
          const current = callRef.current;
          const peerConnection = peerConnectionRef.current;
          if (current.phase !== 'connecting' || current.callId !== callId || !peerConnection) return;
          await peerConnection.setRemoteDescription(description);
          await flushRemoteCandidates(peerConnection);
          const answer = await peerConnection.createAnswer();
          await peerConnection.setLocalDescription(answer);
          const sdp = peerConnection.localDescription?.sdp;
          if (!sdp || !socket.connected) throw new Error('Could not create an audio answer.');
          const answerDescription: VoiceCallDescription = { type: 'answer', sdp };
          socket.emit('voice:answer', { callId, description: answerDescription });
        } catch (error) {
          handleSignalFailure(callId, error);
        }
      })();
    };
    const onAnswer = ({ callId, description }: { callId: string; description: VoiceCallDescription }) => {
      void (async () => {
        try {
          const current = callRef.current;
          const peerConnection = peerConnectionRef.current;
          if (current.phase !== 'connecting' || current.callId !== callId || !peerConnection) return;
          await peerConnection.setRemoteDescription(description);
          await flushRemoteCandidates(peerConnection);
        } catch (error) {
          handleSignalFailure(callId, error);
        }
      })();
    };
    const onIce = ({ callId, candidate }: { callId: string; candidate: VoiceIceCandidate }) => {
      void addRemoteCandidate(callId, candidate).catch((error: unknown) => handleSignalFailure(callId, error));
    };
    const onEnded = ({ callId, reason }: { callId: string; reason: VoiceCallEndReason }) => {
      const current = callRef.current;
      if (current.phase === 'idle' || current.callId !== callId) return;
      if (reason === 'rejected') toast('The call was declined.');
      else if (reason === 'no-answer') {
        toast(current.phase === 'incoming' ? 'Missed call.' : 'No answer.');
      } else if (reason === 'disconnected') toast('The other person disconnected.');
      resetCall(callId);
    };
    const onError = ({ code }: { code: VoiceCallErrorCode }) => toast.error(errorText(code));
    const onDisconnect = () => {
      if (callRef.current.phase === 'idle') return;
      resetCall();
      toast.error('The real-time connection was lost. The call ended.');
    };

    socket.on('voice:incoming', onIncoming);
    socket.on('voice:accepted', onAccepted);
    socket.on('voice:offer', onOffer);
    socket.on('voice:answer', onAnswer);
    socket.on('voice:ice', onIce);
    socket.on('voice:ended', onEnded);
    socket.on('voice:error', onError);
    socket.on('disconnect', onDisconnect);
    return () => {
      socket.off('voice:incoming', onIncoming);
      socket.off('voice:accepted', onAccepted);
      socket.off('voice:offer', onOffer);
      socket.off('voice:answer', onAnswer);
      socket.off('voice:ice', onIce);
      socket.off('voice:ended', onEnded);
      socket.off('voice:error', onError);
      socket.off('disconnect', onDisconnect);
    };
  }, [
    addRemoteCandidate,
    createPeerConnection,
    flushRemoteCandidates,
    handleSignalFailure,
    resetCall,
    socket,
    updateCall,
  ]);

  useEffect(
    () => () => {
      const current = callRef.current;
      if (current.phase === 'incoming') void emitAction(socket, 'voice:call:reject', current.callId);
      else if (current.phase === 'outgoing') void emitAction(socket, 'voice:call:cancel', current.callId);
      else if (current.phase !== 'idle') void emitAction(socket, 'voice:call:hangup', current.callId);
      resetCall();
    },
    [resetCall, socket],
  );

  return (
    <VoiceCallContext.Provider value={value}>
      {children}
      <VoiceCallOverlay />
    </VoiceCallContext.Provider>
  );
}
