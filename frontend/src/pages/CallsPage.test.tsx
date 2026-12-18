import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CallsPage } from './CallsPage';
import { api } from '@/lib/api';
import { qk } from '@/lib/queryKeys';
import { VoiceCallContext, type VoiceCallContextValue } from '@/providers/voiceCallContext';
import type { PublicUser } from '@/types';

const me: PublicUser = {
  _id: 'user-1',
  fullName: 'Ana User',
  username: 'ana',
  lastSeen: new Date().toISOString(),
};

function renderCallsPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  queryClient.setQueryData(qk.me, me);
  const callContext: VoiceCallContextValue = {
    call: { phase: 'idle' },
    remoteStream: null,
    localStream: null,
    cameraEnabled: true,
    startCall: vi.fn(),
    acceptCall: vi.fn(),
    rejectCall: vi.fn(),
    cancelCall: vi.fn(),
    hangup: vi.fn(),
    toggleMute: vi.fn(),
    toggleVideo: vi.fn(),
  };

  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <VoiceCallContext.Provider value={callContext}>
          <CallsPage />
        </VoiceCallContext.Provider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('<CallsPage>', () => {
  it('shows recent call peers, direction, outcome and duration', async () => {
    vi.spyOn(api, 'callHistory').mockResolvedValue({
      calls: [
        {
          id: 'call-1',
          conversationId: 'conversation-1',
          peer: { _id: 'user-2', fullName: 'Ravi Rao', username: 'ravi', lastSeen: new Date().toISOString() },
          direction: 'outgoing',
          status: 'completed',
          duration: '03:12',
          kind: 'audio',
          createdAt: new Date().toISOString(),
        },
        {
          id: 'call-2',
          conversationId: 'conversation-2',
          peer: { _id: 'user-3', fullName: 'Eve User', username: 'eve', lastSeen: new Date().toISOString() },
          direction: 'incoming',
          status: 'missed',
          kind: 'audio',
          createdAt: new Date().toISOString(),
        },
      ],
      nextCursor: null,
    });

    renderCallsPage();

    expect(await screen.findByRole('link', { name: /Ravi Rao/ })).toBeInTheDocument();
    expect(screen.getByText('Outgoing · 03:12')).toBeInTheDocument();
    expect(screen.getByText('Incoming · Missed')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Call Ravi Rao' })).toBeInTheDocument();
  });
});
