import { callbackParams } from './oauth.ts';

export type AuthCallbackRequest =
  | { kind: 'code'; code: string }
  | { kind: 'error'; message: string }
  | { kind: 'none' };

export type AuthOutcome = { kind: 'home' } | { kind: 'recovery' } | { kind: 'error'; message: string };

export const LINK_EXPIRED_MESSAGE = 'This link has expired or was already used. Request a new one.';
export const LINK_FAILED_MESSAGE =
  'We could not sign you in with this link. Open it in the same browser or app where you asked for it. ' +
  'If you were confirming a new account, your email may already be confirmed, so try signing in.';

type RouteParams = { code?: string; error?: string; error_code?: string; error_description?: string };

/** Reads the callback from the opening URL and the router params (which win). */
export function readAuthCallback(url: string | null, params: RouteParams = {}): AuthCallbackRequest {
  let fromUrl = new Map<string, string>();
  if (url?.includes('auth-callback')) {
    try {
      fromUrl = callbackParams(url);
    } catch {
      return { kind: 'error', message: LINK_FAILED_MESSAGE };
    }
  }
  const get = (name: keyof RouteParams) => params[name] || fromUrl.get(name);

  // The provider's own text is never shown: anyone can put text in a link.
  const details = [get('error'), get('error_code'), get('error_description')].filter(Boolean).join(' ');
  if (details) {
    return { kind: 'error', message: /expired|otp|invalid/i.test(details) ? LINK_EXPIRED_MESSAGE : LINK_FAILED_MESSAGE };
  }
  const code = get('code');
  return code ? { kind: 'code', code } : { kind: 'none' };
}

/** Shares one exchange per code: a code is single use and two places can receive it. */
export function createCodeExchanger<T>(exchange: (code: string) => Promise<T>): (code: string) => Promise<T> {
  const started = new Map<string, Promise<T>>();
  return (code) => {
    const existing = started.get(code);
    if (existing) return existing;
    const next = exchange(code);
    started.set(code, next);
    next.catch(() => started.delete(code));
    return next;
  };
}

type Dependencies = {
  exchange: (code: string) => Promise<{ data: object; error: unknown }>;
  hasSession: () => Promise<boolean>;
};

/** Completes an email or OAuth callback and says where to go next. */
export async function completeAuthCallback(request: AuthCallbackRequest, deps: Dependencies): Promise<AuthOutcome> {
  if (request.kind === 'error') return request;
  if (request.kind === 'code') {
    try {
      const { data, error } = await deps.exchange(request.code);
      // supabase-js returns redirectType but leaves it out of its types.
      const { redirectType } = data as { redirectType?: string | null };
      if (!error) return { kind: redirectType === 'recovery' ? 'recovery' : 'home' };
    } catch {
      // Treated like a returned error below.
    }
  }
  // Already signed in (for example a reload of a used link): carry on.
  if (await deps.hasSession()) return { kind: 'home' };
  return { kind: 'error', message: LINK_FAILED_MESSAGE };
}
