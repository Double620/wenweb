import type { Camera } from "./camera";

// A modal also makes underlying links and buttons inert to Tab and pointer input.
export class LoadingScreen {
  private panel = document.createElement("dialog");
  private task?: AbortController;
  private exitTimer = 0;
  constructor(private camera: Camera) {
    const d = this.panel;
    d.className = "loading";
    d.setAttribute("aria-labelledby", "loadTitle");
    d.innerHTML = `
      <div class="ritual">
        <svg class="astrolabe" viewBox="-160 -160 320 320" aria-hidden="true">
          <g class="orbit">
            <circle r="130" opacity=".45"/>
            <circle r="120" stroke-dasharray="1 4.236" stroke-width="6"/>
            <circle r="111" opacity=".65"/>
            <path d="M0-111 96 55.5H-96Z M0 111 96-55.5H-96Z" opacity=".55"/>
            <g fill="#ffe1a0">${[0, 90, 180, 270].map((a) => '<path transform="rotate(' + a + ')" d="M0 -141 4 -130 0 -119 -4 -130Z"/>').join("")}</g>
          </g>
          <g class="epicycle">
            <ellipse rx="144" ry="75" transform="rotate(-37)" />
            <circle cx="115" cy="-86" r="4" fill="#ffe6b1" />
            <circle r="85" stroke-dasharray="34 7 2 7 2 14.76"/>
            <path d="M0-74 74 0 0 74-74 0Z" />
          </g>
          <g class="polaris" fill="currentColor">
            <path d="M-35-35 0-12 35-35 12 0 35 35 0 12-35 35-12 0Z" opacity=".54"/>
            <path d="M0-78Q5-6 59 0Q5 6 0 78Q-5 6-59 0Q-5-6 0-78Z"/>
            <path d="M0-29 8 0 0 29-8 0Z" fill="#201725"/>
          </g>
        </svg>
        <h2 id="loadTitle" lang="en" tabindex="-1" autofocus>Astral Sigil</h2>
        <div class="load-label"><span role="status" id="loadStage"></span><output aria-hidden="true"></output></div>
        <div class="load-rail" role="progressbar" aria-label="识别模型加载进度" aria-valuemin="0" aria-valuemax="100"><i></i></div>
        <p id="loadNote"></p>
        <div class="load-actions">
          <button id="loadRetry" hidden>重新加载</button>
          <button id="loadKeys" hidden>仅用键盘进入</button>
          <button id="loadCancel">取消加载</button>
        </div>
      </div>`;
    document.body.append(d);
    d.oncancel = (e) => {
      e.preventDefault();
      this.cancel();
    };
    this.get("loadCancel").onclick = () => this.cancel();
  }
  private get(id: string) {
    return this.panel.querySelector<HTMLElement>("#" + id)!;
  }
  get open() {
    return this.panel.open;
  }
  cancel() {
    clearTimeout(this.exitTimer);
    this.task?.abort();
    this.task = undefined;
    this.panel.close();
  }
  private update = (percent: number, phase?: string) => {
    const value = Math.floor(percent);
    const rail = this.panel.querySelector<HTMLElement>(".load-rail")!;
    if (phase && this.get("loadStage").textContent !== phase)
      this.get("loadStage").textContent = phase;
    if (rail.getAttribute("aria-valuenow") === String(value)) return;
    this.panel.querySelector("output")!.textContent = value + "%";
    rail.setAttribute("aria-valuenow", String(value));
    rail.style.setProperty("--loaded", value + "%");
  };
  async prepare(next: () => void, fallback?: () => void) {
    if (this.open) return;
    if (this.camera.initialized) {
      next();
      return;
    }
    const { signal } = (this.task = new AbortController());
    const retry = this.get("loadRetry"),
      keys = this.get("loadKeys"),
      cancel = this.get("loadCancel");
    retry.hidden = keys.hidden = true;
    cancel.textContent = "取消加载";
    this.panel.classList.remove("failed");
    this.get("loadNote").textContent = "模型在本机运行，摄像头需单独授权。";
    this.update(0, "正在准备手势识别");
    this.panel.showModal();
    try {
      await this.camera.initialize(signal, this.update);
      if (signal.aborted) return;
      this.update(100, "手势识别已就绪");
      this.exitTimer = window.setTimeout(() => {
        this.cancel();
        next();
      }, 320);
    } catch (error) {
      if (signal.aborted) return;
      console.warn("Tracker startup failed", error);
      this.panel.classList.add("failed");
      this.get("loadStage").textContent = "识别模型加载失败";
      this.get("loadNote").textContent = "请检查网络连接后重试。";
      retry.hidden = false;
      keys.hidden = !fallback;
      cancel.textContent = "返回";
      retry.onclick = () => {
        this.cancel();
        void this.prepare(next, fallback);
      };
      keys.onclick = () => {
        this.cancel();
        fallback?.();
      };
      retry.focus();
    }
  }
}
