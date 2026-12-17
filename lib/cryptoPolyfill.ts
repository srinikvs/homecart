import * as Crypto from 'expo-crypto';

// Hermes has no WebCrypto. Without these two functions supabase-js falls back to the
// "plain" PKCE challenge for Google sign-in; with them it uses SHA-256. Web already has both.
const scope = globalThis as unknown as { crypto?: { subtle?: unknown; getRandomValues?: unknown } };

if (!scope.crypto?.subtle) {
  const existing = scope.crypto ?? {};
  Object.defineProperty(globalThis, 'crypto', {
    configurable: true,
    value: {
      ...existing,
      getRandomValues: Crypto.getRandomValues,
      subtle: { digest: (_algorithm: string, data: BufferSource) => Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, data) },
    },
  });
}
