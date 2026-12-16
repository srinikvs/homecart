export type AuthCallback =
  | { kind: 'code'; code: string }
  | { kind: 'tokens'; access_token: string; refresh_token: string }
  | { kind: 'cancelled' }
  | { kind: 'error' };

function params(part: string): [string, string][] {
  return part
    .split('&')
    .filter(Boolean)
    .map((pair) => {
      const [k, ...v] = pair.split('=');
      return [k, decodeURIComponent(v.join('=').replace(/\+/g, ' '))];
    });
}

/** Query and fragment parameters of a redirect URL. */
export function callbackParams(url: string): Map<string, string> {
  const [beforeHash, hash = ''] = url.split('#');
  const query = beforeHash.split('?')[1] ?? '';
  return new Map([...params(query), ...params(hash)]);
}

/** Reads the provider redirect (query for PKCE, fragment for implicit flow). */
export function parseAuthCallback(url: string): AuthCallback {
  const all = callbackParams(url);
  const error = all.get('error');
  if (error) return error === 'access_denied' ? { kind: 'cancelled' } : { kind: 'error' };
  const code = all.get('code');
  if (code) return { kind: 'code', code };
  const access_token = all.get('access_token');
  const refresh_token = all.get('refresh_token');
  return access_token && refresh_token ? { kind: 'tokens', access_token, refresh_token } : { kind: 'error' };
}
