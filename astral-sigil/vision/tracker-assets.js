// Keep verified model/runtime bytes between sessions. Only the selected WASM build is fetched.
import { FilesetResolver, HandLandmarker } from "./vendor/vision_bundle.mjs";

const vendor = new URL("./vendor/", import.meta.url);
const digests = {
  "hand_landmarker.task":
    "fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1",
  "vision_wasm_internal.wasm":
    "f82a8e6c05e08a44cc9f9e7ec5f845935bcbb1b1500ebe8c2f4812fb4e2917dc",
  "vision_wasm_nosimd_internal.wasm":
    "38b61feab2fd7934e05cbe9f68baa308978a5e3b7f85c1913bb8ae89b8ef8b97",
};
async function verified(bytes, expected) {
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return (
    Array.from(hash, (b) => b.toString(16).padStart(2, "0")).join("") ===
    expected
  );
}
// GitHub Pages serves byte ranges. Probe with a real first piece, so a
// server that ignores Range transfers only one full response, never N copies.
const packedSizes = {
  "hand_landmarker.task": 5813795,
  "vision_wasm_internal.wasm": 2857519,
  "vision_wasm_nosimd_internal.wasm": 2853913,
};
async function download(url, signal, progress, packed, name) {
  const total = packedSizes[name],
    count = packed ? (name === "hand_landmarker.task" ? 4 : 2) : 1;
  const size = Math.ceil(total / count);
  const group = new AbortController();
  const stop = () => group.abort();
  signal.addEventListener("abort", stop, { once: true });
  async function fetchPart(i, once = true) {
    if (signal.aborted || group.signal.aborted)
      throw new DOMException("Stopped", "AbortError");
    const start = size * i,
      end = Math.min(start + size, total) - 1;
    const control = new AbortController();
    const cancel = () => control.abort();
    group.signal.addEventListener("abort", cancel, { once: true });
    try {
      const headers = packed ? { Range: "bytes=" + start + "-" + end } : {};
      const r = await fetch(url, {
        headers,
        signal: control.signal,
        cache: packed ? "no-store" : "reload",
      });
      if (!r.ok) throw Error("Asset HTTP " + r.status);
      const partial = r.status === 206;
      if (
        partial &&
        r.headers.get("Content-Range") !==
          "bytes " + start + "-" + end + "/" + total
      )
        throw Error("Unexpected range");
      if (i && !partial) {
        cancel();
        throw Error("Missing range");
      }
      // Queue remaining ranges as soon as the first response headers arrive.
      const rest =
        partial && i === 0
          ? Array.from({ length: count - 1 }, (_, j) => fetchPart(j + 1))
          : [];
      const read = async () => {
        const chunks = [];
        const reader = r.body.getReader();
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          progress(value.byteLength);
          chunks.push(value);
        }
        const blob = new Blob(chunks);
        if (partial && blob.size !== end - start + 1)
          throw Error("Incomplete range");
        return blob;
      };
      return new Blob(await Promise.all([read(), ...rest]));
    } catch (error) {
      if (i > 0 && once && !group.signal.aborted) return fetchPart(i, false);
      throw error;
    } finally {
      group.signal.removeEventListener("abort", cancel);
    }
  }
  try {
    const blob = await fetchPart(0);
    const head = new Uint8Array(await blob.slice(0, 2).arrayBuffer());
    if (packed && head[0] === 31 && head[1] === 139)
      return await new Response(
        blob.stream().pipeThrough(new DecompressionStream("gzip")),
      ).arrayBuffer();
    return await blob.arrayBuffer();
  } finally {
    stop();
    signal.removeEventListener("abort", stop);
  }
}
async function storeVerified(cache, key, blob) {
  try {
    await cache.put(key, new Response(blob));
    for (const old of await cache.keys()) {
      if (new URL(old.url).pathname === key.pathname && old.url !== key.href)
        await cache.delete(old);
    }
  } catch {
    /* Disk quota does not prevent recognition with verified memory. */
  }
}
async function readAsset(url, cache, signal, progress, report) {
  const name = url.pathname.includes("/wasm/") ? "WASM" : "模型";
  const phase = (text) => report(name, text);
  const expected = digests[url.pathname.split("/").pop()];
  const key = new URL(url);
  key.searchParams.set("sha256", expected);
  try {
    let hit = await cache?.match(key);
    if (!hit && cache) {
      // The original Stardust cache stores the same verified bytes at a different path.
      const existing = (await cache.keys()).find((req) => {
        const u = new URL(req.url);
        return (
          u.origin === key.origin && u.searchParams.get("sha256") === expected
        );
      });
      if (existing) hit = await cache.match(existing);
    }
    if (hit) {
      phase("校验缓存");
      const blob = await hit.blob();
      if (await verified(await blob.arrayBuffer(), expected)) {
        return name === "WASM" && blob.type !== "application/wasm"
          ? blob.slice(0, blob.size, "application/wasm")
          : blob;
      }
      await cache.delete(key);
    }
  } catch {
    /* Storage can be unavailable or full. */
  }

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const packed = attempt === 0 && typeof DecompressionStream === "function";
      // Keep the digest in CacheStorage. Request the canonical static path
      // so a CDN can serve a previously cached copy even on slow links.
      const source = new URL(url);
      if (packed) source.pathname += ".gz";
      phase("下载");
      const bytes = await download(
        source,
        signal,
        progress,
        packed,
        url.pathname.split("/").pop(),
      );
      phase("校验");
      if (!(await verified(bytes, expected)))
        throw Error("Asset checksum mismatch");
      const blob = new Blob([bytes], {
        type: name === "WASM" ? "application/wasm" : "application/octet-stream",
      });
      if (cache) void storeVerified(cache, key, blob);
      return blob;
    } catch (error) {
      if (signal.aborted || attempt) throw error;
    }
  }
}
export async function prepareTracker(signal, progress, report = () => {}) {
  const files = await FilesetResolver.forVisionTasks(
    new URL("wasm", vendor).href,
  );
  let cache;
  try {
    cache = await caches.open("wenweb-stardust-verified");
  } catch {
    /* Private mode. */
  }
  // A proxy can serialize all byte ranges over one connection. Only a
  // complete stall should cancel queued requests. User cancellation wins.
  const session = new AbortController();
  let timer;
  const stop = () => session.abort();
  signal.addEventListener("abort", stop, { once: true });
  const onData = (n) => {
    clearTimeout(timer);
    timer = setTimeout(stop, 180000);
    if (n) progress(n);
  };
  try {
    signal.throwIfAborted();
    onData(0);
    const [model, wasm] = await Promise.all([
      readAsset(
        new URL("hand_landmarker.task", vendor),
        cache,
        session.signal,
        onData,
        report,
      ),
      readAsset(
        new URL(files.wasmBinaryPath),
        cache,
        session.signal,
        onData,
        report,
      ),
    ]);
    session.signal.throwIfAborted();
    return { files, model, wasm };
  } finally {
    clearTimeout(timer);
    stop();
    signal.removeEventListener("abort", stop);
  }
}
export async function createTracker({ files, model, wasm }) {
  const binary = URL.createObjectURL(wasm);
  try {
    return await HandLandmarker.createFromOptions(
      { ...files, wasmBinaryPath: binary },
      {
        baseOptions: {
          modelAssetBuffer: new Uint8Array(await model.arrayBuffer()),
          delegate: "CPU",
        },
        runningMode: "VIDEO",
        numHands: 2,
        minHandDetectionConfidence: 0.5,
        minHandPresenceConfidence: 0.5,
        minTrackingConfidence: 0.55,
      },
    );
  } finally {
    URL.revokeObjectURL(binary);
  }
}
