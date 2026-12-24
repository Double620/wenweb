import { Recognition } from "./hand";
export class Camera {
  video = document.createElement("video");
  rec = new Recognition();
  note = "摄像头未开启";
  active = false;
  ready = false;
  private controller?: AbortController;
  private worker?: Worker;
  private timer = 0;
  private stream?: MediaStream;
  constructor(public confirm: () => number) {
    this.video.muted = true;
    this.video.playsInline = true;
  }
  stop(message = "摄像头未开启") {
    this.active = this.ready = false;
    this.controller?.abort();
    clearInterval(this.timer);
    this.worker?.terminate();
    this.stream?.getTracks().forEach((t) => t.stop());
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
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "user",
          width: { ideal: 640 },
          height: { ideal: 480 },
          frameRate: { ideal: 26, max: 30 },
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
      this.note = "正在加载本地手势模型";
      const url = new URL("./vision/tracker-assets.js", document.baseURI).href;
      const { prepareTracker } = await import(/* @vite-ignore */ url);
      let bytes = 0;
      const assets = await prepareTracker(signal, (size: number) => {
        bytes += size;
        if (!signal.aborted) {
          this.note =
            "正在加载本地手势模型 · " + (bytes / 1048576).toFixed(1) + " MB";
        }
      });
      if (signal.aborted) return;
      this.note = "正在加载本地手势模型 · 100%";
      const worker = (this.worker = new Worker(
        new URL("./vision/tracker-worker.js", document.baseURI),
      ));
      const frame = document.createElement("canvas");
      frame.width = this.video.videoWidth;
      frame.height = this.video.videoHeight;
      // MediaPipe handedness assumes selfie input. Mirror exactly once before inference.
      const c = frame.getContext("2d")!;
      c.setTransform(-1, 0, 0, 1, frame.width, 0);
      let sent = performance.now(),
        busy = false,
        last = -1;
      worker.onmessage = ({ data }) => {
        if (signal.aborted) return;
        if (data.type === "error") {
          console.warn(data.message);
          return fail();
        }
        if (data.type === "ready") {
          this.ready = true;
          this.note = "请将右手置于画面内";
          return;
        }
        busy = false;
        const idx = data.labels.indexOf("Right");
        this.note =
          idx < 0 && data.labels.length ? "请换用右手" : "请将右手置于画面内";
        this.rec.feed(
          data.landmarks[idx] ?? [],
          data.time,
          this.confirm(),
          frame.width / frame.height,
        );
      };
      worker.onerror = () => fail();
      worker.postMessage({ type: "load", assets });
      this.timer = window.setInterval(() => {
        const time = performance.now();
        if ((busy || !this.ready) && time - sent > (this.ready ? 12000 : 75000))
          return fail("识别超时，可重试或使用键盘");
        if (
          !this.ready ||
          busy ||
          this.video.readyState < 2 ||
          this.video.currentTime === last
        )
          return;
        last = this.video.currentTime;
        busy = true;
        sent = time;
        c.drawImage(this.video, 0, 0, frame.width, frame.height);

        createImageBitmap(frame)
          .then((bitmap) => {
            if (signal.aborted) bitmap.close();
            else worker.postMessage({ frame: bitmap, time }, [bitmap]);
          })
          .catch(() => fail());
      }, 40);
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
