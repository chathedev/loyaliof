import { onAuthStateChanged, User } from 'firebase/auth';
import { auth } from '@/firebase';
import { tokenStorage } from '@/hooks/useAuth';

export const API_BASE = 'https://api.loyalio.co';

type ApiError = Error & { status?: number };

type RequestOptions = RequestInit & { requiresAuth?: boolean };

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { headers, requiresAuth = true, ...rest } = options;
  const resolvedPath = path.startsWith('/') ? path : `/${path}`;
  const url = `${API_BASE}${resolvedPath}`;

  const buildHeaders = async (forceRefresh = false) => {
    const finalHeaders = new Headers(headers ?? {});
    if (!finalHeaders.has('Content-Type')) {
      finalHeaders.set('Content-Type', 'application/json');
    }

    if (requiresAuth) {
      const token = await getValidIdToken(forceRefresh);
      finalHeaders.set('Authorization', `Bearer ${token}`);
    }

    return finalHeaders;
  };

  let requestHeaders = await buildHeaders();
  let response = await fetch(url, { headers: requestHeaders, ...rest });

  if (requiresAuth && response.status === 401) {
    // Retry once with a fresh token
    requestHeaders = await buildHeaders(true);
    response = await fetch(url, { headers: requestHeaders, ...rest });
  }

  if (!response.ok) {
    const message = await parseError(response);
    const error = new Error(message || 'Request failed') as ApiError;
    error.status = response.status;
    throw error;
  }

  if (response.status === 204) {
    return {} as T;
  }

  return (await response.json()) as T;
}

async function parseError(response: Response) {
  try {
    const data = await response.json();
    if (typeof data === 'object' && data !== null) {
      return (data as any).message || JSON.stringify(data);
    }
    return String(data);
  } catch {
    return response.statusText;
  }
}

export type Task = {
  id: string;
  title: string;
  done: boolean;
  meta?: Record<string, unknown>;
};

export type MeResponse = {
  email: string;
  plan: string;
  tasks?: {
    connect_stripe?: boolean;
  };
};

export type TasksResponse = {
  tasks: Task[];
};

type SignupPayload = {
  uid: string;
  email: string;
};

export async function signup(payload: SignupPayload) {
  await apiRequest('/auth/signup', {
    method: 'POST',
    requiresAuth: false,
    body: JSON.stringify(payload),
  });
}

export async function startStripeConnect() {
  return apiRequest<{ url: string }>('/stripe/connect', {
    method: 'POST',
  });
}

export async function completeStripeConnect() {
  return apiRequest('/stripe/complete', {
    method: 'POST',
  });
}

export async function fetchIntegrationStatus() {
  return apiRequest<{ installed: boolean }>('/integration/status');
}

export type StripeStatusResponse = {
  connected: boolean;
};

export async function fetchStripeStatus() {
  return apiRequest<StripeStatusResponse>('/stripe/status');
}

export type CancelFlowConfig = {
  headline: string;
  description: string;
  offer: string;
  actions?: Array<{ label: string; value: string }>;
};

export async function saveCancelFlow(config: CancelFlowConfig) {
  return apiRequest('/cancel-flow/save', {
    method: 'POST',
    body: JSON.stringify(config),
  });
}

export async function fetchMe() {
  try {
    return await apiRequest<MeResponse>('/me');
  } catch (error) {
    if (isUserNotFoundError(error)) {
      const user = await getCurrentUser();
      if (user) {
        await ensureUserRegistration(user, { force: true });
        return apiRequest<MeResponse>('/me');
      }
    }
    throw error;
  }
}

export async function fetchTasks() {
  try {
    return await apiRequest<TasksResponse>('/tasks');
  } catch (error) {
    if (isUserNotFoundError(error)) {
      const user = await getCurrentUser();
      if (user) {
        await ensureUserRegistration(user, { force: true });
        return apiRequest<TasksResponse>('/tasks');
      }
    }
    throw error;
  }
}

export async function completeTask(id: string) {
  await apiRequest('/tasks/complete', {
    method: 'POST',
    body: JSON.stringify({ id }),
  });
}

let authUserPromise: Promise<User | null> | null = null;
let registrationPromise: Promise<void> | null = null;
let registeredUid: string | null = null;

async function getValidIdToken(forceRefresh = false): Promise<string> {
  if (typeof window === 'undefined') {
    throw new Error('Authentication only works in the browser.');
  }

  const user = await getCurrentUser();
  if (!user) throw new Error('No authenticated user found.');

  await ensureUserRegistration(user);

  const token = await user.getIdToken(forceRefresh);
  tokenStorage.set(token);
  return token;
}

async function getCurrentUser(): Promise<User | null> {
  if (auth.currentUser) return auth.currentUser;

  if (!authUserPromise) {
    authUserPromise = new Promise<User | null>((resolve, reject) => {
      const unsubscribe = onAuthStateChanged(
        auth,
        (firebaseUser) => {
          unsubscribe();
          resolve(firebaseUser ?? null);
        },
        (error) => {
          unsubscribe();
          reject(error);
        }
      );
    }).finally(() => {
      authUserPromise = null;
    });
  }

  return authUserPromise;
}

async function ensureUserRegistration(user: User, options: { force?: boolean } = {}) {
  const { force = false } = options;
  const email = user.email ?? user.providerData.find((profile) => profile.email)?.email;

  if (!email) {
    return;
  }

  if (!force && registeredUid === user.uid) {
    return;
  }

  if (registrationPromise) {
    return registrationPromise;
  }

  registrationPromise = signup({
    uid: user.uid,
    email
  })
    .then(() => {
      registeredUid = user.uid;
    })
    .catch((error) => {
      registeredUid = null;
      throw error;
    })
    .finally(() => {
      registrationPromise = null;
    });

  return registrationPromise;
}

function isUserNotFoundError(error: unknown): error is ApiError {
  if (!error || typeof error !== 'object') {
    return false;
  }

  const err = error as ApiError;
  if (typeof err.status === 'number' && err.status === 404) {
    return true;
  }

  const message = typeof err.message === 'string' ? err.message : '';
  return message.toLowerCase().includes('user not found');
}
