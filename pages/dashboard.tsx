import Head from 'next/head';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useRouter } from 'next/router';

import Navbar from '@/components/Navbar';
import { useAuth } from '@/hooks/useAuth';
import {
  CancelFlowConfig,
  completeStripeConnect,
  completeTask,
  fetchIntegrationStatus,
  fetchMe,
  fetchTasks,
  MeResponse,
  saveCancelFlow,
  startStripeConnect,
  Task,
} from '@/lib/api';

export default function DashboardPage() {
  const { token, loading: authLoading } = useAuth();
  const router = useRouter();
  const [user, setUser] = useState<MeResponse | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [isLoadingData, setIsLoadingData] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isStripeModalOpen, setStripeModalOpen] = useState(false);
  const [isStartingStripe, setIsStartingStripe] = useState(false);
  const [isCompletingStripe, setIsCompletingStripe] = useState(false);
  const [cancelFlowConfig, setCancelFlowConfig] = useState<CancelFlowConfig>({
    headline: 'Keep your customers engaged',
    description: 'Offer a tailored downgrade and win back loyalty on your cancel flow.',
    offer: 'Stay and get 2 months free',
    actions: [{ label: 'Primary Offer', value: '2 months free' }],
  });
  const [hasInitializedCancelFlow, setHasInitializedCancelFlow] = useState(false);
  const [isSavingCancelFlow, setIsSavingCancelFlow] = useState(false);

  const fetchDashboardData = useCallback(async () => {
    if (!token) {
      return;
    }

    setIsLoadingData(true);
    setError(null);

    try {
      const meResponse = await fetchMe();
      setUser(meResponse);

      const tasksResponse = await fetchTasks();
      setTasks(tasksResponse.tasks || []);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to load your dashboard right now.';
      setError(message);
    } finally {
      setIsLoadingData(false);
    }
  }, [token]);

  useEffect(() => {
    if (!authLoading && token) {
      fetchDashboardData();
    }
  }, [authLoading, fetchDashboardData, token]);

  const connectStripeTask = useMemo(
    () => tasks.find((task) => task.id === 'connect_stripe'),
    [tasks],
  );

  const installTask = useMemo(
    () => tasks.find((task) => task.id === 'install_cancel_page'),
    [tasks],
  );

  const customizeTask = useMemo(
    () => tasks.find((task) => task.id === 'customize_cancel_flow'),
    [tasks],
  );

  const coreTasks = useMemo(
    () => [connectStripeTask, installTask, customizeTask].filter((task): task is Task => Boolean(task)),
    [connectStripeTask, installTask, customizeTask],
  );

  const extraTasks = useMemo(
    () => tasks.filter((task) => !['connect_stripe', 'install_cancel_page', 'customize_cancel_flow'].includes(task.id)),
    [tasks],
  );

  const completion = useMemo(() => {
    if (!coreTasks.length) {
      return 0;
    }
    const completedCount = coreTasks.filter((task) => task.done).length;
    return Math.round((completedCount / coreTasks.length) * 100);
  }, [coreTasks]);

  const completedCoreTasks = useMemo(() => coreTasks.filter((task) => task.done).length, [coreTasks]);
  const totalCoreTasks = coreTasks.length || 3;

  useEffect(() => {
    const needsStripe = Boolean(connectStripeTask && !connectStripeTask.done);
    if (needsStripe) {
      setStripeModalOpen(true);
    } else {
      setStripeModalOpen(false);
    }
  }, [connectStripeTask]);

  useEffect(() => {
    const meta = customizeTask?.meta;
    if (meta && !hasInitializedCancelFlow) {
      const metaConfig = meta['config'] as Partial<CancelFlowConfig> | undefined;
      if (metaConfig) {
        setCancelFlowConfig((previous) => ({
          headline: metaConfig.headline ?? previous.headline,
          description: metaConfig.description ?? previous.description,
          offer: metaConfig.offer ?? previous.offer,
          actions: metaConfig.actions ?? previous.actions,
        }));
        setHasInitializedCancelFlow(true);
      }
    }
  }, [customizeTask?.meta, hasInitializedCancelFlow]);

  useEffect(() => {
    if (customizeTask?.done) {
      setHasInitializedCancelFlow(true);
    }
  }, [customizeTask?.done]);

  useEffect(() => {
    if (!installTask || installTask.done) {
      return undefined;
    }

    let cancelled = false;

    const pollIntegration = async () => {
      try {
        const status = await fetchIntegrationStatus();
        if (!cancelled && status.installed) {
          await completeTask(installTask.id);
          await fetchDashboardData();
        }
      } catch (pollError) {
        console.error('Integration status polling failed', pollError);
      }
    };

    pollIntegration();
    const interval = window.setInterval(pollIntegration, 3000);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [fetchDashboardData, installTask]);

  const handleStripeConnectStart = useCallback(async () => {
    setIsStartingStripe(true);
    setError(null);

    try {
      const response = await startStripeConnect();
      if (!response?.url) {
        throw new Error('Stripe onboarding URL was not provided.');
      }
      window.location.href = response.url;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to start the Stripe connection.';
      setError(message);
      setIsStartingStripe(false);
    }
  }, []);

  const handleStripeConnectComplete = useCallback(async () => {
    setIsCompletingStripe(true);
    setError(null);

    try {
      await completeStripeConnect();
      await fetchDashboardData();
      setStripeModalOpen(false);
      window.history.replaceState(null, '', router.pathname);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to finalize the Stripe connection.';
      setError(message);
    } finally {
      setIsCompletingStripe(false);
    }
  }, [fetchDashboardData, router.pathname]);

  useEffect(() => {
    if (!router.isReady) {
      return;
    }

    const stripeStatus = router.query.stripe;
    const hasStripeCompleted = Array.isArray(stripeStatus)
      ? stripeStatus.includes('completed')
      : stripeStatus === 'completed';

    if (hasStripeCompleted && !isCompletingStripe) {
      handleStripeConnectComplete();
    }
  }, [handleStripeConnectComplete, isCompletingStripe, router.isReady, router.query]);

  const handleTaskToggle = useCallback(
    async (taskId: string) => {
      if (['connect_stripe', 'install_cancel_page', 'customize_cancel_flow'].includes(taskId)) {
        return;
      }
      if (!token) {
        return;
      }

      try {
        await completeTask(taskId);
        await fetchDashboardData();
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unable to update the task. Please try again.';
        setError(message);
      }
    },
    [fetchDashboardData, token]
  );

  const installScriptSnippet = useMemo(() => {
    const metaSnippet = installTask?.meta?.['scriptSnippet'];
    if (typeof metaSnippet === 'string') {
      return metaSnippet;
    }

    const identifier =
      (typeof installTask?.meta?.['scriptId'] === 'string' ? (installTask.meta['scriptId'] as string) : undefined) ||
      (user?.email ? user.email.replace(/@.+/, '') : 'your-loyalio-id');

    return `<script src="https://cdn.loyalio.co/loyalio.js" data-loyalio-id="${identifier}"></script>`;
  }, [installTask?.meta, user?.email]);

  const handleCopySnippet = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(installScriptSnippet);
    } catch (copyError) {
      console.error('Unable to copy integration snippet', copyError);
    }
  }, [installScriptSnippet]);

  const handleCancelFlowFieldChange = useCallback(
    (field: keyof CancelFlowConfig, value: string) => {
      setCancelFlowConfig((previous) => ({
        ...previous,
        [field]: value,
      }));
    },
    []
  );

  const handleCancelFlowSave = useCallback(async () => {
    if (!customizeTask) {
      return;
    }
    setIsSavingCancelFlow(true);
    setError(null);

    try {
      await saveCancelFlow({
        headline: cancelFlowConfig.headline,
        description: cancelFlowConfig.description,
        offer: cancelFlowConfig.offer,
        actions: cancelFlowConfig.actions,
      });

      if (!customizeTask.done) {
        await completeTask(customizeTask.id);
      }

      await fetchDashboardData();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to save your cancel flow updates.';
      setError(message);
    } finally {
      setIsSavingCancelFlow(false);
    }
  }, [cancelFlowConfig, customizeTask, fetchDashboardData]);

  return (
    <>
      <Head>
        <title>Loyalio | Dashboard</title>
      </Head>
      <div className="min-h-screen bg-loyalio-slate pb-16">
        <Navbar />
        <main className="mx-auto w-full max-w-6xl px-6 pt-10">
          <section className="mb-10">
            <h1 className="text-3xl font-semibold text-slate-900">
              {user ? `Welcome back, ${user.email}` : 'Welcome to Loyalio'}
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-slate-500">
              Track your onboarding progress and complete your Loyalio setup checklist.
            </p>
          </section>

          <section className="grid gap-6 lg:grid-cols-3">
            <div className="lg:col-span-2 rounded-3xl bg-white p-6 shadow-card">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-xl font-semibold text-slate-900">Setup checklist</h2>
                  <p className="text-sm text-slate-500">Stay on top of your tasks and unlock the full Loyalio experience.</p>
                </div>
                <span className="rounded-full bg-loyalio-blue/10 px-3 py-1 text-sm font-medium text-loyalio-blue">
                  {completion}% complete
                </span>
              </div>

              <div className="mt-6 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                <div className="h-full rounded-full bg-loyalio-blue transition-all" style={{ width: `${completion}%` }} />
              </div>

              <div className="mt-6 space-y-4">
                {isLoadingData && (
                  <div className="space-y-3">
                    {Array.from({ length: 3 }).map((_, index) => (
                      <div key={index} className="h-32 animate-pulse rounded-2xl bg-slate-100" />
                    ))}
                  </div>
                )}

                {!isLoadingData && (
                  <>
                    <TaskCard title="Connect Stripe" done={Boolean(connectStripeTask?.done)}>
                      <p>
                        To continue setting up Loyalio, connect your Stripe account so we can power rewards and payouts.
                      </p>
                      <div className="mt-4 flex items-center justify-between gap-3">
                        <span
                          className={`text-xs font-semibold uppercase tracking-wide ${
                            connectStripeTask?.done ? 'text-emerald-500' : 'text-rose-500'
                          }`}
                        >
                          {connectStripeTask?.done ? 'Stripe connected' : 'Required'}
                        </span>
                        {!connectStripeTask?.done && (
                          <button
                            type="button"
                            onClick={handleStripeConnectStart}
                            disabled={isStartingStripe || isCompletingStripe}
                            className="rounded-xl bg-loyalio-blue px-4 py-2 text-sm font-semibold text-white shadow-card transition hover:bg-loyalio-blueDark disabled:cursor-wait disabled:opacity-80"
                          >
                            {isStartingStripe ? 'Redirecting…' : 'Connect Stripe'}
                          </button>
                        )}
                      </div>
                    </TaskCard>

                    <TaskCard title="Install Loyalio on your cancel page" done={Boolean(installTask?.done)}>
                      <p>Paste this snippet on your cancel confirmation page to activate Loyalio tracking.</p>
                      <div className="mt-4 rounded-2xl bg-slate-50 p-4">
                        <pre className="whitespace-pre-wrap break-all text-xs text-slate-700">{installScriptSnippet}</pre>
                        <button
                          type="button"
                          onClick={handleCopySnippet}
                          className="mt-3 inline-flex items-center gap-2 text-xs font-medium text-loyalio-blue"
                        >
                          Copy snippet
                        </button>
                      </div>
                      <p className="mt-3 text-xs text-slate-400">
                        {installTask?.done
                          ? 'We detected the Loyalio script on your cancel page.'
                          : 'Waiting for the snippet to appear on your live cancel page…'}
                      </p>
                    </TaskCard>

                    <TaskCard title="Customize your cancel flow" done={Boolean(customizeTask?.done)}>
                      <p>Tailor the messaging and offer that appear when a customer tries to cancel.</p>
                      <div className="mt-4 space-y-4">
                        <div>
                          <label className="text-xs font-semibold uppercase tracking-wide text-slate-400">Headline</label>
                          <input
                            type="text"
                            value={cancelFlowConfig.headline}
                            disabled={Boolean(customizeTask?.done)}
                            onChange={(event) => handleCancelFlowFieldChange('headline', event.target.value)}
                            className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-800 focus:border-loyalio-blue focus:outline-none focus:ring-2 focus:ring-loyalio-blue/40 disabled:bg-slate-50"
                          />
                        </div>
                        <div>
                          <label className="text-xs font-semibold uppercase tracking-wide text-slate-400">Description</label>
                          <textarea
                            value={cancelFlowConfig.description}
                            disabled={Boolean(customizeTask?.done)}
                            onChange={(event) => handleCancelFlowFieldChange('description', event.target.value)}
                            className="mt-1 h-24 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-800 focus:border-loyalio-blue focus:outline-none focus:ring-2 focus:ring-loyalio-blue/40 disabled:bg-slate-50"
                          />
                        </div>
                        <div>
                          <label className="text-xs font-semibold uppercase tracking-wide text-slate-400">Offer</label>
                          <input
                            type="text"
                            value={cancelFlowConfig.offer}
                            disabled={Boolean(customizeTask?.done)}
                            onChange={(event) => handleCancelFlowFieldChange('offer', event.target.value)}
                            className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-800 focus:border-loyalio-blue focus:outline-none focus:ring-2 focus:ring-loyalio-blue/40 disabled:bg-slate-50"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={handleCancelFlowSave}
                          disabled={Boolean(customizeTask?.done) || isSavingCancelFlow}
                          className="w-full rounded-xl bg-loyalio-blue px-4 py-2 text-sm font-semibold text-white shadow-card transition hover:bg-loyalio-blueDark disabled:cursor-not-allowed disabled:opacity-70"
                        >
                          {customizeTask?.done ? 'Saved' : isSavingCancelFlow ? 'Saving…' : 'Save cancel flow'}
                        </button>
                      </div>
                    </TaskCard>

                    {extraTasks.length > 0 && (
                      <div className="space-y-3">
                        {extraTasks.map((task) => (
                          <button
                            key={task.id}
                            type="button"
                            onClick={() => handleTaskToggle(task.id)}
                            className="flex w-full items-center justify-between rounded-2xl border border-slate-200 bg-white px-4 py-3 text-left transition hover:border-loyalio-blue hover:shadow-card"
                          >
                            <div className="flex items-center gap-3">
                              <span
                                className={`flex h-5 w-5 items-center justify-center rounded-full border ${
                                  task.done ? 'border-loyalio-blue bg-loyalio-blue text-white' : 'border-slate-300'
                                }`}
                              >
                                {task.done ? '✓' : ''}
                              </span>
                              <span className="text-sm font-medium text-slate-800">{task.title}</span>
                            </div>
                            <span className="text-xs font-medium uppercase tracking-wide text-slate-400">
                              {task.done ? 'Completed' : 'Tap to mark done'}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>

            <div className="rounded-3xl bg-white p-6 shadow-card">
              <h2 className="text-xl font-semibold text-slate-900">Account insights</h2>
              <p className="mt-2 text-sm text-slate-500">
                Keep an eye on your onboarding status and complete tasks to unlock feature previews.
              </p>
              <div className="mt-6 space-y-4">
                <InsightRow label="Email" value={user?.email ?? 'Loading…'} />
                <InsightRow label="Plan" value={user?.plan ?? 'Loading…'} />
                <InsightRow label="Tasks" value={`${completedCoreTasks}/${totalCoreTasks}`} />
                <InsightRow label="Progress" value={`${completion}%`} />
              </div>
            </div>
          </section>

          {error && (
            <div className="mt-8 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
              {error}
            </div>
          )}
        </main>
      </div>

      {isStripeModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur">
          <div className="w-full max-w-lg rounded-3xl bg-white p-8 shadow-card">
            <h2 className="text-2xl font-semibold text-slate-900">Connect Stripe to continue</h2>
            <p className="mt-2 text-sm text-slate-500">
              Loyalio needs to connect to your Stripe account to enable payouts and track your loyalty program revenue.
              Complete the Stripe setup to unlock the rest of your onboarding tasks.
            </p>
            <div className="mt-6">
              <button
                type="button"
                onClick={handleStripeConnectStart}
                disabled={isStartingStripe}
                className="w-full rounded-xl bg-loyalio-blue px-4 py-3 text-sm font-semibold text-white shadow-card transition hover:bg-loyalio-blueDark disabled:cursor-wait disabled:opacity-80"
              >
                {isStartingStripe ? 'Redirecting to Stripe…' : 'Connect Stripe'}
              </button>
            </div>
            {isCompletingStripe && (
              <p className="mt-4 text-center text-sm text-slate-500">Finalizing your Stripe connection…</p>
            )}
          </div>
        </div>
      )}
    </>
  );
}

function InsightRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between rounded-2xl border border-slate-100 bg-slate-50 px-4 py-3">
      <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</span>
      <span className="text-sm font-medium text-slate-800">{value}</span>
    </div>
  );
}

function TaskCard({ title, done, children }: { title: string; done: boolean; children: ReactNode }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1">
          <h3 className="text-base font-semibold text-slate-900">{title}</h3>
          <div className="mt-3 space-y-3 text-sm text-slate-500">{children}</div>
        </div>
        <span
          className={`mt-1 inline-flex h-6 w-6 items-center justify-center rounded-full border text-xs font-semibold ${
            done ? 'border-emerald-400 bg-emerald-400/10 text-emerald-600' : 'border-slate-200 bg-slate-50 text-slate-400'
          }`}
        >
          {done ? '✓' : ''}
        </span>
      </div>
    </div>
  );
}
