// Keep verified model/runtime bytes between sessions. Only the selected WASM build is fetched.
import {FilesetResolver, HandLandmarker} from './vendor/vision_bundle.mjs';

const vendor = new URL('./vendor/', import.meta.url);
const digests = {
  'hand_landmarker.task': 'fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1',
  'vision_wasm_internal.wasm': 'f82a8e6c05e08a44cc9f9e7ec5f845935bcbb1b1500ebe8c2f4812fb4e2917dc',
  'vision_wasm_nosimd_internal.wasm': '38b61feab2fd7934e05cbe9f68baa308978a5e3b7f85c1913bb8ae89b8ef8b97',
};
async function verified(bytes, expected) {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(hash, b => b.toString(16).padStart(2, '0')).join('') === expected;
}
async function download(url, signal, progress, retry) {
  const timeout = new AbortController();
  const cancel = () => timeout.abort();
  signal.addEventListener('abort', cancel, {once: true});
  let timer;
  const reset = () => { clearTimeout(timer); timer = setTimeout(cancel, 35000); };
  try {
    if (signal.aborted) throw new DOMException('Stopped', 'AbortError');
    reset();
    const response = await fetch(url, {signal: timeout.signal, cache: retry ? 'reload' : 'default'});
    if (!response.ok) throw Error('Asset HTTP ' + response.status);
    if (!response.body) return await response.blob();
    const reader = response.body.getReader();
    const chunks = [];
    for (;;) {
      const {value, done} = await reader.read();
      if (done) break;
      chunks.push(value);
      progress(value.byteLength);
      reset();
    }
    return new Blob(chunks);
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', cancel);
  }
}
async function readAsset(url, cache, signal, progress) {
  const expected = digests[url.pathname.split('/').pop()];
  const key = new URL(url);
  key.searchParams.set('sha256', expected);
  try {
    const hit = await cache?.match(key);
    if (hit) {
      const bytes = await hit.arrayBuffer();
      if (await verified(bytes, expected)) return bytes;
      await cache.delete(key);
    }
  } catch { /* Storage can be unavailable or full. */ }

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const packed = attempt === 0 && typeof DecompressionStream === 'function';
      const source = new URL(key);
      if (packed) source.pathname += '.gz';
      const blob = await download(source, signal, progress, attempt > 0);
      const magic = new Uint8Array(await blob.slice(0, 2).arrayBuffer());
      const bytes = packed && magic[0] === 31 && magic[1] === 139
        ? await new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
        : await blob.arrayBuffer();
      if (!await verified(bytes, expected)) throw Error('Asset checksum mismatch');
      if (cache) {
        try {
          await cache.put(key, new Response(bytes));
          for (const old of await cache.keys()) {
            if (new URL(old.url).pathname === key.pathname && old.url !== key.href) await cache.delete(old);
          }
        } catch { /* Verified bytes are still usable in this session. */ }
      }
      return bytes;
    } catch (error) {
      if (signal.aborted || attempt) throw error;
    }
  }
}
export async function prepareTracker(signal, progress) {
  const files = await FilesetResolver.forVisionTasks(new URL('wasm', vendor).href);
  let cache;
  try { cache = await caches.open('wenweb-stardust-verified'); } catch { /* Private mode. */ }
  const [model, wasm] = await Promise.all([
    readAsset(new URL('hand_landmarker.task', vendor), cache, signal, progress),
    readAsset(new URL(files.wasmBinaryPath), cache, signal, progress),
  ]);
  // Blobs share immutable backing storage when sent to the recognition worker.
  return {files, model: new Blob([model]), wasm: new Blob([wasm], {type: 'application/wasm'})};
}
export async function createTracker({files, model, wasm}) {
  const binary = URL.createObjectURL(wasm);
  try {
    return await HandLandmarker.createFromOptions({...files, wasmBinaryPath: binary}, {
      baseOptions: {modelAssetBuffer: new Uint8Array(await model.arrayBuffer()), delegate: 'CPU'}, runningMode: 'VIDEO', numHands: 2,
      minHandDetectionConfidence: .5, minHandPresenceConfidence: .5, minTrackingConfidence: .55,
    });
  } finally { URL.revokeObjectURL(binary); }
}
