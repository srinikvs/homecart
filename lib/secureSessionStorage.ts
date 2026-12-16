/** SecureStore rejects or truncates values over about 2048 bytes; chunks stay well under. */
export const CHUNK_BYTES = 1800;

type KeyValueStorage = {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
  removeItem: (key: string) => Promise<void>;
};

type SecureStoreLike<O> = {
  getItemAsync: (key: string, options?: O) => Promise<string | null>;
  setItemAsync: (key: string, value: string, options?: O) => Promise<void>;
  deleteItemAsync: (key: string, options?: O) => Promise<void>;
};

type Config<O> = {
  platform: string;
  secure: SecureStoreLike<O>;
  /** AsyncStorage: the web store, and where native sessions used to live. */
  fallback: KeyValueStorage;
  /** False during static rendering on web. */
  hasWindow: () => boolean;
  options?: O;
};

type Manifest = { generation: number; count: number };

function utf8Bytes(char: string): number {
  const point = char.codePointAt(0) as number;
  if (point < 0x80) return 1;
  if (point < 0x800) return 2;
  return point < 0x10000 ? 3 : 4;
}

function split(value: string): string[] {
  const chunks: string[] = [];
  let chunk = '';
  let size = 0;
  for (const char of value) {
    const bytes = utf8Bytes(char);
    if (size + bytes > CHUNK_BYTES) {
      chunks.push(chunk);
      chunk = '';
      size = 0;
    }
    chunk += char;
    size += bytes;
  }
  return [...chunks, chunk];
}

/** SecureStore keys allow only letters, digits, ".", "-" and "_". */
const safeKey = (key: string) => key.replace(/[^A-Za-z0-9._-]/g, '_');

function webStorage(fallback: KeyValueStorage, hasWindow: () => boolean): KeyValueStorage {
  return {
    getItem: async (key) => (hasWindow() ? fallback.getItem(key) : null),
    setItem: async (key, value) => {
      if (hasWindow()) await fallback.setItem(key, value);
    },
    removeItem: async (key) => {
      if (hasWindow()) await fallback.removeItem(key);
    },
  };
}

/**
 * Supabase auth storage. Native keeps values in the platform secure store, split into chunks
 * behind a small manifest. A new value is written beside the old one before the manifest
 * switches, so an interrupted write never mixes the two. Store errors read as signed out.
 */
export function createSessionStorage<O>({ platform, secure, fallback, hasWindow, options }: Config<O>): KeyValueStorage {
  if (platform === 'web') return webStorage(fallback, hasWindow);

  const get = (key: string) => secure.getItemAsync(key, options);
  const remove = (key: string) => secure.deleteItemAsync(key, options);
  const chunkKey = (base: string, generation: number, index: number) => `${base}.${generation}.${index}`;

  async function readManifest(base: string): Promise<Manifest | null> {
    const match = /^([01]):(\d+)$/.exec((await get(base)) ?? '');
    return match ? { generation: Number(match[1]), count: Number(match[2]) } : null;
  }

  async function clearChunks(base: string, generation: number, known = 0): Promise<void> {
    for (let i = 0; i < known || (await get(chunkKey(base, generation, i))) !== null; i += 1) {
      await remove(chunkKey(base, generation, i));
    }
  }

  async function erase(base: string): Promise<void> {
    const manifest = await readManifest(base);
    await remove(base);
    for (const generation of [0, 1]) {
      await clearChunks(base, generation, manifest?.generation === generation ? manifest.count : 0);
    }
  }

  async function write(base: string, value: string): Promise<boolean> {
    try {
      const previous = await readManifest(base);
      const generation = previous?.generation === 0 ? 1 : 0;
      await clearChunks(base, generation);
      const chunks = split(value);
      for (const [i, chunk] of chunks.entries()) await secure.setItemAsync(chunkKey(base, generation, i), chunk, options);
      await secure.setItemAsync(base, `${generation}:${chunks.length}`, options);
      if (previous) await clearChunks(base, previous.generation, previous.count);
      return true;
    } catch {
      // A stale session must not outlive a failed write. If this fails too, there is
      // nothing more to do: reads fail the same way and report signed out.
      await erase(base).catch(() => undefined);
      return false;
    }
  }

  async function read(key: string): Promise<string | null> {
    const base = safeKey(key);
    try {
      const manifest = await readManifest(base);
      if (!manifest) {
        // Move a session saved by an earlier build out of unencrypted storage.
        const legacy = await fallback.getItem(key);
        if (legacy === null) return null;
        const moved = await write(base, legacy);
        await fallback.removeItem(key);
        return moved ? legacy : null;
      }
      const chunks: string[] = [];
      for (let i = 0; i < manifest.count; i += 1) {
        const chunk = await get(chunkKey(base, manifest.generation, i));
        if (chunk === null) return null;
        chunks.push(chunk);
      }
      return chunks.join('');
    } catch {
      return null;
    }
  }

  // One operation at a time: overlapping writes would interleave chunks.
  let queue: Promise<unknown> = Promise.resolve();
  function inOrder<T>(operation: () => Promise<T>): Promise<T> {
    const next = queue.then(operation, operation);
    queue = next.catch(() => undefined);
    return next;
  }

  return {
    getItem: (key) => inOrder(() => read(key)),
    setItem: (key, value) =>
      inOrder(async () => {
        await write(safeKey(key), value);
      }),
    removeItem: (key) =>
      inOrder(async () => {
        await erase(safeKey(key)).catch(() => undefined);
        await fallback.removeItem(key).catch(() => undefined);
      }),
  };
}
