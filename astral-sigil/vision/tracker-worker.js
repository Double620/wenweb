// Emscripten routes TFLite's informational startup line through stderr.
const reportError = console.error.bind(console);
console.error = (...args) =>
  String(args[0]).startsWith("INFO: Created TensorFlow Lite")
    ? console.info(...args)
    : reportError(...args);
let detector,
  multi = false,
  other = 0,
  single = 0;
self.onmessage = async ({ data }) => {
  try {
    if (data.type === "load") {
      const { createTracker } = await import("./tracker-assets.js?v=1.3");
      detector = await createTracker(data.assets);
      self.postMessage({ type: "ready" });
    } else if (data.frame) {
      try {
        const start = performance.now();
        const result = detector.detectForVideo(data.frame, data.time);
        const labels = result.handedness?.map((h) => h[0]?.categoryName) ?? [];
        const scores = result.handedness?.map((h) => h[0]?.score) ?? [];
        const target = data.reverse ? "Left" : "Right";
        // One tracked hand lets MediaPipe skip the palm detector on stable frames.
        // Widen the search only when the other hand occupies the tracking slot.
        other = labels.length && !labels.includes(target) ? other + 1 : 0;
        single = labels.length === 1 && labels[0] === target ? single + 1 : 0;
        if ((!multi && other >= 4) || (multi && single >= 36)) {
          multi = !multi;
          other = single = 0;
          await detector.setOptions({ numHands: multi ? 2 : 1 });
        }
        self.postMessage({
          type: "result",
          ms: performance.now() - start,
          time: data.time,
          landmarks: result.landmarks,
          labels,
          scores,
        });
      } finally {
        data.frame.close();
      }
    }
  } catch (error) {
    self.postMessage({ type: "error", message: error.message });
  }
};
