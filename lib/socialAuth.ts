import * as AppleAuthentication from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';

import { createCodeExchanger } from '@/lib/authCallback';
import { UserError } from '@/lib/errorText';
import { displayNameUpdate } from '@/lib/members';
import { parseAuthCallback } from '@/lib/oauth';
import { supabase } from '@/lib/supabase';

// Web only: closes the sign-in popup and hands the result back to the opening tab.
const popup = WebBrowser.maybeCompleteAuthSession();

/** True in the sign-in popup, where the opening tab (not this one) must use the code. */
export const isAuthPopup = popup.type === 'success';

/** Shared with the auth-callback screen, which can receive the same redirect. */
export const exchangeCodeOnce = createCodeExchanger((code) => supabase.auth.exchangeCodeForSession(code));

const FAILED = 'Sign-in did not complete. Please try again.';

/** The database defaults the name to the email local part; prefer the provider's name. */
async function applyProviderName(providerName: string | null | undefined): Promise<void> {
  const { data } = await supabase.auth.getSession();
  const user = data.session?.user;
  if (!user) return;
  const profile = await supabase.from('profiles').select('display_name').eq('id', user.id).maybeSingle();
  if (!profile.data) return;
  const next = displayNameUpdate(profile.data.display_name, user.email ?? '', providerName);
  if (next) await supabase.from('profiles').update({ display_name: next }).eq('id', user.id);
}

/** Google through the Supabase OAuth redirect. A closed browser sheet resolves quietly. */
export async function signInWithGoogle(): Promise<void> {
  const redirectTo = Linking.createURL('auth-callback');
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo, skipBrowserRedirect: true },
  });
  if (error) throw error;

  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (result.type !== 'success') return;

  const callback = parseAuthCallback(result.url);
  if (callback.kind === 'cancelled') return;
  if (callback.kind === 'error') throw new UserError(FAILED);
  const session =
    callback.kind === 'code'
      ? await exchangeCodeOnce(callback.code)
      : await supabase.auth.setSession(callback);
  if (session.error) throw session.error;

  const meta = session.data.session?.user.user_metadata;
  await applyProviderName(meta?.full_name ?? meta?.name);
}

/** Native Sign in with Apple (iPhone only). */
export async function signInWithApple(): Promise<void> {
  const nonce = Crypto.randomUUID();
  const hashedNonce = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, nonce);

  let credential: AppleAuthentication.AppleAuthenticationCredential;
  try {
    credential = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
      nonce: hashedNonce,
    });
  } catch (e) {
    if ((e as { code?: string }).code === 'ERR_REQUEST_CANCELED') return;
    throw new UserError(FAILED);
  }
  if (!credential.identityToken) throw new UserError(FAILED);

  const { error } = await supabase.auth.signInWithIdToken({ provider: 'apple', token: credential.identityToken, nonce });
  if (error) throw error;

  // Apple sends the name only on the very first authorization.
  const { givenName, familyName } = credential.fullName ?? {};
  await applyProviderName([givenName, familyName].filter(Boolean).join(' '));
}
