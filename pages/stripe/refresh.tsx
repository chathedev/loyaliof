import { useState } from 'react';
import Head from 'next/head';

import { startStripeConnect } from '@/lib/api';

export default function StripeRefreshPage() {
  const [isRestarting, setIsRestarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleRestart = async () => {
    setIsRestarting(true);
    setError(null);

    try {
      const response = await startStripeConnect();
      if (!response?.url) {
        throw new Error('Stripe onboarding link was not provided.');
      }
      window.location.href = response.url;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to restart Stripe onboarding.';
      setError(message);
      setIsRestarting(false);
    }
  };

  return (
    <>
      <Head>
        <title>Loyalio | Stripe Onboarding</title>
      </Head>
      <main className="flex min-h-screen items-center justify-center bg-loyalio-slate px-6">
        <div className="w-full max-w-md rounded-3xl bg-white p-8 text-center shadow-card">
          <h1 className="text-2xl font-semibold text-slate-900">Stripe onboarding paused</h1>
          <p className="mt-3 text-sm text-slate-500">
            Stripe onboarding was interrupted. Restart the flow to continue setting up Loyalio.
          </p>
          {error && <p className="mt-4 text-sm text-rose-500">{error}</p>}
          <button
            type="button"
            onClick={handleRestart}
            disabled={isRestarting}
            className="mt-6 w-full rounded-xl bg-loyalio-blue px-4 py-2 text-sm font-semibold text-white shadow-card transition hover:bg-loyalio-blueDark disabled:cursor-not-allowed disabled:opacity-70"
          >
            {isRestarting ? 'Re-launching Stripe…' : 'Restart Stripe onboarding'}
          </button>
        </div>
      </main>
    </>
  );
}
