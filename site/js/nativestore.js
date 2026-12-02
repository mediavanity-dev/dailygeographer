// The record inside the iPhone app: kept in native files, because iOS can purge a web view's storage.
//
// The store (store.js) reads and writes synchronously, so the files are loaded into memory once at
// launch and every write goes to memory, to web storage (a second copy) and to the native file.
// This module has no native imports, so it is tested in Node with a stand-in plugin.

export const FILES = { 'dg.record': 'record.json' };

const withTimeout = (promise, ms) =>
  new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout')), ms);
    promise.then(
      (v) => (clearTimeout(t), resolve(v)),
      (e) => (clearTimeout(t), reject(e)),
    );
  });

/**
 * @param plugin  { readFile({name}) -> {text|null}, writeFile({name, text}) }
 * @param local   web storage, used as the second copy (may be null)
 * @param onProblem  called with true when a native write fails, false when writing works again
 * @returns { storage, unreadable, settled() }
 *   unreadable: the native files could not be read. The session then runs from web storage alone
 *   and leaves the native files untouched, so a readable record is never overwritten blind.
 */
export async function openNativeStorage(plugin, local, { timeoutMs = 5000, onProblem } = {}) {
  const localGet = (k) => {
    try {
      return local?.getItem(k) ?? null;
    } catch {
      return null;
    }
  };
  const localSet = (k, v) => {
    try {
      local?.setItem(k, v);
    } catch {}
  };

  const fromNative = {};
  let nativeOk = true;
  try {
    await withTimeout(
      Promise.all(
        Object.entries(FILES).map(async ([key, name]) => {
          const r = await plugin.readFile({ name });
          fromNative[key] = typeof r?.text === 'string' ? r.text : null;
        }),
      ),
      timeoutMs,
    );
  } catch {
    nativeOk = false;
  }

  const mem = new Map();
  for (const key of Object.keys(FILES)) {
    const v = (nativeOk ? fromNative[key] : null) ?? localGet(key);
    if (v != null) mem.set(key, v);
  }

  let chain = Promise.resolve();
  let failing = false;
  const write = (key, text) => {
    if (!nativeOk || !FILES[key]) return;
    chain = chain
      .then(() => plugin.writeFile({ name: FILES[key], text }))
      .then(
        () => {
          if (failing) {
            failing = false;
            onProblem?.(false);
          }
        },
        () => {
          failing = true;
          onProblem?.(true);
        },
      );
  };

  // First launch after the record only existed in web storage: copy it across.
  if (nativeOk) for (const key of Object.keys(FILES)) if (fromNative[key] == null && mem.has(key)) write(key, mem.get(key));

  return {
    unreadable: !nativeOk,
    storage: {
      getItem: (k) => mem.get(k) ?? null,
      setItem(k, v) {
        const text = String(v);
        mem.set(k, text);
        localSet(k, text);
        write(k, text);
      },
    },
    /** Resolves when every write so far has been attempted (for tests). */
    settled: () => chain,
  };
}

/** Bytes or text as base64, for handing a file to the native share sheet. */
export function toBase64(content) {
  const bytes = typeof content === 'string' ? new TextEncoder().encode(content) : content;
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
