import { useRouter } from 'next/router';
import { useCallback, useEffect, useState } from 'react';

const PRIMARY_TOKEN_KEY = 'token';
const LEGACY_TOKEN_KEY = 'loyalioToken';

export function useAuth({ redirectToLogin = true }: { redirectToLogin?: boolean } = {}) {
  const router = useRouter();
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    const storedToken = window.localStorage.getItem(PRIMARY_TOKEN_KEY) ?? window.localStorage.getItem(LEGACY_TOKEN_KEY);

    if (!storedToken) {
      if (redirectToLogin) {
        router.replace('/login');
      }
      setToken(null);
      setLoading(false);
      return;
    }

    setToken(storedToken);
    setLoading(false);
  }, [redirectToLogin, router]);

  const logout = useCallback(() => {
    if (typeof window === 'undefined') {
      return;
    }
    window.localStorage.removeItem(PRIMARY_TOKEN_KEY);
    window.localStorage.removeItem(LEGACY_TOKEN_KEY);
    setToken(null);
    router.replace('/login');
  }, [router]);

  return {
    token,
    loading,
    logout,
    setToken: (value: string) => {
      if (typeof window === 'undefined') {
        return;
      }
      window.localStorage.setItem(PRIMARY_TOKEN_KEY, value);
      window.localStorage.removeItem(LEGACY_TOKEN_KEY);
      setToken(value);
    }
  };
}

export const tokenStorage = {
  get: () =>
    typeof window === 'undefined'
      ? null
      : window.localStorage.getItem(PRIMARY_TOKEN_KEY) ?? window.localStorage.getItem(LEGACY_TOKEN_KEY),
  set: (value: string) => {
    if (typeof window === 'undefined') {
      return;
    }
    window.localStorage.setItem(PRIMARY_TOKEN_KEY, value);
    window.localStorage.removeItem(LEGACY_TOKEN_KEY);
  },
  clear: () => {
    if (typeof window === 'undefined') {
      return;
    }
    window.localStorage.removeItem(PRIMARY_TOKEN_KEY);
    window.localStorage.removeItem(LEGACY_TOKEN_KEY);
  }
};
