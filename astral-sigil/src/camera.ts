import { Recognition, selectHand } from "./hand";
export class Camera {
  video = document.createElement("video");
  rec = new Recognition();
  note = "摄像头未开启";
  active = false;
  ready = false;
  private controller?: AbortController;
  private worker?: Worker;
  private timer = 0;
  private videoCallback = 0;
  fps = 0;
  latency = 0;
  get stats() {
    return this.ready && this.fps > 0
      ? Math.round(this.fps) + " 帧/秒　" + Math.round(this.latency) + " 毫秒"
      : "正在测量";
  }
  private stream?: MediaStream;
  get authorized() {
    return !!this.video.srcObject;
  }
  private assets?: unknown;
  private engine?: Worker;
  private importAttempt = 0;
  get initialized() {
    return !!this.engine;
  }
  // Build the detector before opening any camera. Only a worker's ready
  // message completes loading. Cached bytes alone are not a usable detector.
  async initialize(
    signal: AbortSignal,
    progress: (value: number, phase?: string) => void,
  ) {
    if (this.engine) return;
    progress(0, "正在准备手势识别");
    if (!this.assets) {
      const url = new URL("./vision/tracker-assets.js?v=1.3", document.baseURI)
        .href;
      const moduleUrl = this.importAttempt
        ? url + "&retry=" + this.importAttempt
        : url;
      const { prepareTracker } = await import(
        /* @vite-ignore */ moduleUrl
      ).catch((error) => {
        this.importAttempt++;
        throw error;
      });
      signal.throwIfAborted();
      progress(3, "正在检查本地缓存");
      const assets = await prepareTracker(
        signal,
        (fraction: number, phase?: string) => {
          if (!signal.aborted) progress(3 + 85 * fraction, phase);
        },
      );
      signal.throwIfAborted();
      this.assets = assets;
    }
    progress(90, "正在启动识别引擎");
    const worker = new Worker(
      new URL("./vision/tracker-worker.js?v=1.3", document.baseURI),
    );
    try {
      await new Promise<void>((resolve, reject) => {
        const cancel = () => {
          finish();
          reject(signal.reason);
        };
        signal.addEventListener("abort", cancel, { once: true });
        const timeout = setTimeout(() => {
          finish();
          reject(Error("Tracker timeout"));
        }, 75000);
        const finish = () => {
          clearTimeout(timeout);
          signal.removeEventListener("abort", cancel);
        };
        worker.onmessage = ({ data }) => {
          finish();
          if (data.type === "ready") resolve();
          else reject(Error(data.message || "Tracker unavailable"));
        };
        worker.onerror = () => {
          finish();
          reject(Error("Worker failed"));
        };
        worker.postMessage({ type: "load", assets: this.assets });
      });
      signal.throwIfAborted();
      this.engine = worker;
    } catch (error) {
      worker.terminate();
      throw error;
    }
  }
  constructor(
    public confirm: () => number,
    public reversed = () => false,
  ) {
    this.video.muted = true;
    this.video.playsInline = true;
  }
  stop(message = "摄像头未开启") {
    this.active = this.ready = false;
    this.controller?.abort();
    clearInterval(this.timer);
    if (this.videoCallback)
      this.video.cancelVideoFrameCallback?.(this.videoCallback);
    this.videoCallback = this.fps = this.latency = 0;
    this.worker?.terminate();
    this.worker = undefined;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = undefined;
    this.video.srcObject = null;
    this.rec.lost();
    this.note = message;
  }
  async start() {
    if (this.active || !this.engine) return;
    this.active = true;
    this.note = "请在浏览器中允许摄像头访问";
    const { signal } = (this.controller = new AbortController());
    const fail = (message = "识别模型加载失败，可重试或使用键盘") => {
      if (!signal.aborted) this.stop(message);
    };
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "user",
          width: { ideal: 640 },
          height: { ideal: 480 },
          frameRate: { ideal: 30, max: 30 },
        },
        audio: false,
      });
      if (signal.aborted) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      this.stream = stream;
      this.video.srcObject = stream;
      stream.getVideoTracks()[0].onended = () =>
        fail("摄像头已断开，可使用键盘");
      await this.video.play();
      if (signal.aborted) return;
      const worker = (this.worker = this.engine);
      this.engine = undefined;
      // Run inference on raw pixels. Only mirror the results for the selfie UI.
      const video = this.video;
      let sent = performance.now(),
        busy = false,
        lastMedia = -1,
        lastVideoCallback = 0,
        pending = false,
        measuredAt = 0,
        count = 0,
        reverse = this.reversed();
      const send = () => {
        if (
          signal.aborted ||
          busy ||
          !this.ready ||
          video.readyState < 2 ||
          document.hidden
        )
          return;
        pending = false;
        busy = true;
        sent = performance.now();
        const time = sent;
        const width = Math.min(640, video.videoWidth);
        const height = Math.round(
          (width * video.videoHeight) / video.videoWidth,
        );
        const opts: ImageBitmapOptions =
          width < video.videoWidth
            ? { resizeWidth: width, resizeHeight: height, resizeQuality: "low" }
            : {};
        createImageBitmap(video, opts)
          .then((frame) => {
            if (signal.aborted) frame.close();
            else
              worker.postMessage({ frame, time, reverse: this.reversed() }, [
                frame,
              ]);
          })
          .catch(() => fail());
      };
      const next = (mediaTime: number) => {
        if (mediaTime === lastMedia) return;
        lastMedia = mediaTime;
        if (busy) pending = true;
        else send();
      };
      const onFrame: VideoFrameRequestCallback = (_, meta) => {
        if (signal.aborted) return;
        lastVideoCallback = performance.now();
        next(meta.mediaTime);
        this.videoCallback = video.requestVideoFrameCallback(onFrame);
      };
      worker.onmessage = ({ data }) => {
        if (signal.aborted) return;
        if (data.type === "error") {
          console.warn(data.message);
          return fail();
        }
        const now = performance.now();
        busy = false;
        const age = now - data.time;
        this.latency = this.latency ? this.latency * 0.85 + age * 0.15 : age;
        count++;
        if (now - measuredAt >= 700) {
          this.fps = (count * 1000) / (now - measuredAt);
          count = 0;
          measuredAt = now;
        }
        if (reverse !== this.reversed()) {
          reverse = this.reversed();
          this.rec.lost();
        } else if (age < 220 && !document.hidden) {
          this.rec.check(now);
          const match = selectHand(data, this.rec, reverse);
          this.note =
            !match && data.labels.length
              ? "请换用右手或检查镜像设置"
              : "请将右手置于画面内";
          this.rec.feed(
            match ?? [],
            data.time,
            this.confirm(),
            video.videoWidth / video.videoHeight,
            now,
          );
        } else this.rec.check(now);
        // Coalesce skipped frames into one request for the newest video image.
        if (pending) send();
      };
      worker.onerror = () => fail();
      this.ready = true;
      this.note = "请将右手置于画面内";
      measuredAt = performance.now();
      if (typeof video.requestVideoFrameCallback === "function")
        this.videoCallback = video.requestVideoFrameCallback(onFrame);
      this.timer = window.setInterval(
        () => {
          const time = performance.now();
          if (busy && time - sent > 12000)
            return fail("识别超时，可重试或使用键盘");
          // Older browsers and detached videos that suppress video callbacks.
          if (
            this.ready &&
            time - lastVideoCallback > 180 &&
            video.readyState >= 2
          )
            next(video.currentTime);
        },
        typeof video.requestVideoFrameCallback === "function" ? 100 : 32,
      );
    } catch (err) {
      fail(
        this.stream && this.video.srcObject
          ? "模型不可用，可重试或使用键盘"
          : (err as Error).name === "NotAllowedError"
            ? "未获摄像头权限，可使用键盘"
            : "找不到可用摄像头，请使用键盘",
      );
    }
  }
}
