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
const originalSizes = {
  "hand_landmarker.task": 7819105,
  "vision_wasm_internal.wasm": 9423986,
  "vision_wasm_nosimd_internal.wasm": 9294247,
};
async function download(url, signal, progress, packed, name) {
  const total = packedSizes[name],
    count = packed ? (name === "hand_landmarker.task" ? 4 : 2) : 1;
  const size = Math.ceil(total / count);
  const parts = new Array(count).fill(0);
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
        let received = 0;
        const reader = r.body.getReader();
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          received += value.byteLength;
          // A retried range replaces the old part. Never count bytes twice.
          parts[i] = Math.max(parts[i], received);
          progress(
            parts.reduce((a, b) => a + b, 0) /
              (packed ? total : originalSizes[name]),
          );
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
async function readAsset(url, cache, signal, progress) {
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
      progress(0, "正在校验缓存");
      const blob = await hit.blob();
      if (await verified(await blob.arrayBuffer(), expected)) {
        progress(1);
        return url.pathname.endsWith(".wasm") &&
          blob.type !== "application/wasm"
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
      progress(0, attempt ? "正在重试下载" : "正在下载识别资源");
      const bytes = await download(
        source,
        signal,
        (fraction) =>
          progress(Math.min(1, fraction) * 0.97, "正在下载识别资源"),
        packed,
        url.pathname.split("/").pop(),
      );
      progress(0.98, "正在校验识别资源");
      if (!(await verified(bytes, expected)))
        throw Error("Asset checksum mismatch");
      const blob = new Blob([bytes], {
        type: url.pathname.endsWith(".wasm")
          ? "application/wasm"
          : "application/octet-stream",
      });
      if (cache) void storeVerified(cache, key, blob);
      progress(1);
      return blob;
    } catch (error) {
      if (signal.aborted || attempt) throw error;
    }
  }
}
export async function prepareTracker(signal, progress) {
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
  const paths = [
    new URL("hand_landmarker.task", vendor),
    new URL(files.wasmBinaryPath),
  ];
  const weights = paths.map(
    (path) => packedSizes[path.pathname.split("/").pop()],
  );
  const loaded = [0, 0];
  const stages = ["", ""];
  const watchdog = () => {
    clearTimeout(timer);
    timer = setTimeout(stop, 180000);
  };
  try {
    signal.throwIfAborted();
    watchdog();
    const [model, wasm] = await Promise.all(
      paths.map((path, i) =>
        readAsset(path, cache, session.signal, (fraction, phase) => {
          if (session.signal.aborted) return;
          watchdog();
          loaded[i] = Math.max(loaded[i], weights[i] * fraction);
          stages[i] = phase;
          const current =
            stages.find((stage) => stage?.includes("下载")) ||
            phase ||
            stages[1 - i];
          progress(
            (loaded[0] + loaded[1]) / (weights[0] + weights[1]),
            current,
          );
        }),
      ),
    );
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
        numHands: 1,
        minHandDetectionConfidence: 0.5,
        minHandPresenceConfidence: 0.5,
        minTrackingConfidence: 0.55,
      },
    );
  } finally {
    URL.revokeObjectURL(binary);
  }
}
