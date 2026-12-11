import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'react-hot-toast';
import { App } from './App';
import { ThemeSync } from './providers/ThemeSync';
import { isApiError } from './lib/api';
import './index.css';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: (count, error) => !(isApiError(error) && error.status >= 400 && error.status < 500) && count < 2,
    },
  },
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <ThemeSync />
        <App />
        <Toaster
          position="top-center"
          toastOptions={{
            className: '!bg-surface !text-fg !border !border-border !shadow-pop !rounded-xl !text-sm',
            duration: 3500,
          }}
        />
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
