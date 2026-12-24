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
  private preparation?: Promise<unknown>;
  private download?: AbortController;
  private cached = false;
  loading = "准备识别模型";
  get authorized() {
    return !!this.video.srcObject;
  }
  // Preload public assets only. Video always requires an explicit click.
  prime() {
    if (this.preparation) return this.preparation;
    const { signal } = (this.download = new AbortController());
    this.loading = "准备识别模型";
    const url = new URL("./vision/tracker-assets.js?v=1.2", document.baseURI)
      .href;
    let bytes = 0;
    const task = import(/* @vite-ignore */ url)
      .then(({ prepareTracker }) => {
        signal.throwIfAborted();
        return prepareTracker(signal, (n: number) => {
          if (signal.aborted) return;
          bytes += n;
          this.loading = "加载模型 · " + (bytes / 1048576).toFixed(1) + " MB";
          if (this.authorized) this.note = this.loading;
        });
      })
      .then((assets) => {
        signal.throwIfAborted();
        this.cached = true;
        this.loading = "模型已就绪";
        return assets;
      });
    task.catch(() => {
      if (this.preparation === task) {
        this.preparation = undefined;
        this.loading = "可再次尝试加载模型";
      }
    });
    this.preparation = task;
    return task;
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
    if (!this.cached) {
      this.download?.abort();
      this.preparation = undefined;
    }

    clearInterval(this.timer);
    if (this.videoCallback)
      this.video.cancelVideoFrameCallback?.(this.videoCallback);
    this.videoCallback = this.fps = this.latency = 0;
    this.worker?.terminate();
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = undefined;
    this.video.srcObject = null;
    this.rec.lost();
    this.note = message;
  }
  async start() {
    if (this.active) return;
    this.active = true;
    this.note = "请在浏览器中允许摄像头访问";
    const { signal } = (this.controller = new AbortController());
    const fail = (message = "识别模型加载失败，可重试或使用键盘") => {
      if (!signal.aborted) this.stop(message);
    };
    try {
      const preparation = this.prime();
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
      this.note = this.loading;
      const assets = await preparation;
      if (signal.aborted) return;
      this.note = "正在启动手势识别";
      const worker = (this.worker = new Worker(
        new URL("./vision/tracker-worker.js?v=1.2", document.baseURI),
      ));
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
        if (data.type === "ready") {
          this.ready = true;
          this.note = "请将右手置于画面内";
          measuredAt = now;
          if (typeof video.requestVideoFrameCallback === "function")
            this.videoCallback = video.requestVideoFrameCallback(onFrame);
          return;
        }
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
      worker.postMessage({ type: "load", assets });
      this.timer = window.setInterval(
        () => {
          const time = performance.now();
          if (
            (busy || !this.ready) &&
            time - sent > (this.ready ? 12000 : 75000)
          )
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
