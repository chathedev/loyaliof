import Head from 'next/head';
import Link from 'next/link';
import { FormEvent, useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import { createUserWithEmailAndPassword } from 'firebase/auth';

import { auth } from '@/firebase';
import { signup as signupRequest } from '@/lib/api';
import { tokenStorage } from '@/hooks/useAuth';

export default function SignupPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const existingToken = tokenStorage.get();
    if (existingToken) {
      router.replace('/dashboard');
    }
  }, [router]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSubmitting(true);
    setError(null);

    try {
      const credential = await createUserWithEmailAndPassword(auth, email, password);
      const { user } = credential;

      const token = await user.getIdToken();
      const emailAddress = user.email ?? email;
      tokenStorage.set(token);

      await signupRequest({
        uid: user.uid,
        email: emailAddress
      });

      router.push('/dashboard');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to create your account. Please try again.';
      setError(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <Head>
        <title>Loyalio | Create Account</title>
      </Head>
      <div className="flex min-h-screen items-center justify-center bg-loyalio-slate px-4 py-16">
        <div className="w-full max-w-md rounded-3xl bg-white p-8 shadow-card">
          <div className="mb-8 text-center">
            <h1 className="text-3xl font-bold text-slate-900">Get started with Loyalio</h1>
            <p className="mt-2 text-sm text-slate-500">Create your account to access the dashboard.</p>
          </div>
          <form className="space-y-6" onSubmit={handleSubmit}>
            <div>
              <label htmlFor="email" className="block text-sm font-medium text-slate-700">
                Email
              </label>
              <input
                id="email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 shadow-sm focus:border-loyalio-blue focus:outline-none focus:ring-2 focus:ring-loyalio-blue/40"
              />
            </div>
            <div>
              <label htmlFor="password" className="block text-sm font-medium text-slate-700">
                Password
              </label>
              <input
                id="password"
                type="password"
                required
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 shadow-sm focus:border-loyalio-blue focus:outline-none focus:ring-2 focus:ring-loyalio-blue/40"
              />
            </div>
            {error && <p className="text-sm text-red-500">{error}</p>}
            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full rounded-xl bg-loyalio-blue px-4 py-3 text-sm font-semibold text-white shadow-card transition hover:bg-loyalio-blueDark disabled:cursor-not-allowed disabled:opacity-70"
            >
              {isSubmitting ? 'Creating account…' : 'Create account'}
            </button>
          </form>
          <p className="mt-6 text-center text-sm text-slate-500">
            Already have an account?{' '}
            <Link href="/login" className="font-medium text-loyalio-blue">
              Log in
            </Link>
          </p>
        </div>
      </div>
    </>
  );
}
