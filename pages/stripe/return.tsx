import { useEffect, useRef, useState } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';

import { useAuth } from '@/hooks/useAuth';
import { fetchStripeStatus, fetchTasks } from '@/lib/api';

export default function StripeReturnPage() {
  const { token, loading } = useAuth();
  const router = useRouter();

  const [statusMessage, setStatusMessage] = useState('Checking your Stripe connection…');
  const [error, setError] = useState<string | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [retryCount, setRetryCount] = useState(0);

  const pollRef = useRef<number | null>(null);
  const redirectRef = useRef<number | null>(null);

  useEffect(() => {
    let isMounted = true;

    const clearTimers = () => {
      if (pollRef.current) {
        window.clearInterval(pollRef.current);
        pollRef.current = null;
      }
      if (redirectRef.current) {
        window.clearTimeout(redirectRef.current);
        redirectRef.current = null;
      }
    };

    const refreshTasks = async () => {
      try {
        await fetchTasks();
      } catch (fetchError) {
        console.error('Unable to refresh tasks after Stripe connect', fetchError);
      }
    };

    const handleConnected = async () => {
      clearTimers();
      if (!isMounted) {
        return;
      }
      setIsConnected(true);
      setStatusMessage('✅ Stripe connected successfully');
      await refreshTasks();
      redirectRef.current = window.setTimeout(() => {
        router.replace('/dashboard');
      }, 2000) as unknown as number;
    };

    const checkStatus = async () => {
      if (!token || !isMounted) {
        return;
      }
      try {
        const result = await fetchStripeStatus();
        if (!isMounted) {
          return;
        }
        if (result.connected) {
          await handleConnected();
        } else {
          setStatusMessage('Checking your Stripe connection…');
        }
      } catch (statusError) {
        console.error('Stripe status check failed', statusError);
        if (isMounted) {
          clearTimers();
          setError(statusError instanceof Error ? statusError.message : 'Unable to verify Stripe status.');
          setStatusMessage('We hit a snag verifying your Stripe connection.');
        }
      }
    };

    if (!loading && token) {
      checkStatus();
      pollRef.current = window.setInterval(checkStatus, 3000) as unknown as number;
    }

    return () => {
      isMounted = false;
      clearTimers();
    };
  }, [loading, router, token, retryCount]);

  return (
    <>
      <Head>
        <title>Loyalio | Stripe Status</title>
      </Head>
      <main className="flex min-h-screen items-center justify-center bg-loyalio-slate px-6">
        <div className="w-full max-w-md rounded-3xl bg-white p-8 text-center shadow-card">
          <h1 className="text-2xl font-semibold text-slate-900">Loyalio × Stripe</h1>
          <p className="mt-3 text-sm text-slate-500">{statusMessage}</p>

          {!isConnected && !error && (
            <div className="mt-6 flex items-center justify-center gap-2 text-sm text-slate-400">
              <span className="h-2 w-2 animate-ping rounded-full bg-loyalio-blue" />
              <span>Checking…</span>
            </div>
          )}

          {error && (
            <div className="mt-6 space-y-3">
              <p className="text-sm text-rose-500">{error}</p>
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setIsConnected(false);
                  setStatusMessage('Checking your Stripe connection…');
                  setRetryCount((count) => count + 1);
                }}
                className="w-full rounded-xl bg-loyalio-blue px-4 py-2 text-sm font-semibold text-white shadow-card transition hover:bg-loyalio-blueDark"
              >
                Try again
              </button>
            </div>
          )}
        </div>
      </main>
    </>
  );
}
