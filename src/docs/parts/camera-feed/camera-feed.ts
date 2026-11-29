// camera feed: opens the camera only when asked, draws it in a tile, and
// hands the video to onFrame a few times a second while it is live. Here
// onFrame counts frames; a detector would look at each one.
import { mountCameraFeed } from "@hackbuild/ai-views/elements";

export default function mount(host: HTMLElement) {
  const tile = document.createElement("div");
  const row = document.createElement("p");
  row.innerHTML = `<button type="button" class="hb-btn">camera on</button> <span class="hb-hint">0 frames</span>`;
  host.append(tile, row);
  const [btn, count] = [row.querySelector("button")!, row.querySelector("span")!];
  let frames = 0;
  const feed = mountCameraFeed(tile, { fps: 4, tile: true, onFrame: () => void (count.textContent = `${++frames} frames`) });
  btn.addEventListener("click", () => (feed.live ? feed.stop() : void feed.start()));
  const off = feed.subscribe((s) => {
    btn.textContent = s.live ? "camera off" : "camera on";
    if (s.error) count.textContent = s.error;
  });
  return { dispose: () => (off(), feed.dispose(), host.replaceChildren()) };
}
