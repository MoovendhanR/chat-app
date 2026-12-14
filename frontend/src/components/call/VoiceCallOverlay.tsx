import { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Phone, PhoneOff } from 'lucide-react';
import { Avatar, Button, Modal } from '@/components/ui';
import { useVoiceCall } from '@/providers/voiceCallContext';

function formatDuration(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`;
}

export function VoiceCallOverlay() {
  const { call, remoteStream, acceptCall, rejectCall, cancelCall, hangup, toggleMute } = useVoiceCall();
  const audioRef = useRef<HTMLAudioElement>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const startedAt = call.phase === 'active' ? call.startedAt : 0;

  useEffect(() => {
    if (audioRef.current) audioRef.current.srcObject = remoteStream;
  }, [remoteStream]);

  useEffect(() => {
    if (call.phase !== 'active') {
      setElapsedSeconds(0);
      return;
    }

    const updateDuration = () => setElapsedSeconds(Math.floor((Date.now() - startedAt) / 1000));
    updateDuration();
    const timer = window.setInterval(updateDuration, 1000);
    return () => window.clearInterval(timer);
  }, [call.phase, startedAt]);

  return (
    <>
      <audio ref={audioRef} autoPlay className="hidden" aria-hidden="true" />
      {call.phase === 'incoming' && (
        <Modal
          open
          onClose={rejectCall}
          title="Incoming audio call"
          description={`${call.peer.fullName} is calling you`}
          size="sm"
          footer={
            <>
              <Button variant="danger" leftIcon={<PhoneOff className="h-4 w-4" aria-hidden="true" />} onClick={rejectCall}>
                Decline
              </Button>
              <Button leftIcon={<Phone className="h-4 w-4" aria-hidden="true" />} onClick={() => void acceptCall()}>
                Accept
              </Button>
            </>
          }
        >
          <div className="flex items-center gap-3">
            <Avatar name={call.peer.fullName} src={call.peer.avatarUrl} />
            <div className="min-w-0">
              <p className="truncate font-semibold text-fg">{call.peer.fullName}</p>
              <p className="text-sm text-muted">@{call.peer.username}</p>
            </div>
          </div>
        </Modal>
      )}
      {call.phase !== 'idle' && call.phase !== 'incoming' && (
        <section
          role="region"
          aria-label="Audio call"
          aria-live="polite"
          className="fixed bottom-4 right-4 z-40 w-[min(22rem,calc(100vw-2rem))] rounded-2xl border border-border bg-surface p-4 shadow-pop"
        >
          <div className="flex items-center gap-3">
            <Avatar name={call.peer.fullName} src={call.peer.avatarUrl} />
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold text-fg">{call.peer.fullName}</p>
              <p className="text-sm text-muted">
                {call.phase === 'outgoing' && 'Calling…'}
                {call.phase === 'connecting' && 'Connecting…'}
                {call.phase === 'active' && `In call · ${formatDuration(elapsedSeconds)}`}
              </p>
            </div>
          </div>
          <div className="mt-4 flex justify-end gap-2">
            {call.phase === 'active' && (
              <Button
                variant="secondary"
                size="icon"
                onClick={toggleMute}
                aria-label={call.muted ? 'Unmute microphone' : 'Mute microphone'}
                title={call.muted ? 'Unmute microphone' : 'Mute microphone'}
              >
                {call.muted ? <MicOff className="h-4 w-4" aria-hidden="true" /> : <Mic className="h-4 w-4" aria-hidden="true" />}
              </Button>
            )}
            <Button
              variant="danger"
              leftIcon={<PhoneOff className="h-4 w-4" aria-hidden="true" />}
              onClick={call.phase === 'outgoing' ? cancelCall : hangup}
            >
              {call.phase === 'outgoing' ? 'Cancel' : 'End call'}
            </Button>
          </div>
        </section>
      )}
    </>
  );
}
