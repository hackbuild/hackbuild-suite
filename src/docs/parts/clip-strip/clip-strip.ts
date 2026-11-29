// clip strip: the clips a body can play, each with its name and length,
// the picked one pressed and one play button. Items come from a baked
// pack, a retarget or the body's own file; these are written in code, so
// there are no stills to draw.
import { clipStrip, type StripItem } from "@hackbuild/motion-views/vanilla";

const CLIPS: StripItem[] = [
  { id: "idle", name: "idle", seconds: 4.2, loop: true, from: "code", tags: ["idle"] },
  { id: "talk", name: "talking", seconds: 6.1, loop: true, from: "code", tags: ["talk"] },
  { id: "walk", name: "walk", seconds: 1.1, loop: true, from: "code", tags: ["walk"] },
  { id: "sit", name: "sit down", seconds: 2.4, loop: false, from: "code", tags: ["sit"] },
];

export default function mount(host: HTMLElement) {
  const box = document.createElement("div");
  const out = document.createElement("p");
  out.className = "hb-hint";
  host.append(box, out);
  const strip = clipStrip(box, { items: CLIPS, thumbs: false, label: "clips" });
  const say = () => (out.textContent = `${strip.playing ? "playing" : "picked"} ${strip.current?.name ?? "nothing"}`);
  const off = strip.on((e) => {
    if (e.type === "play") strip.setPlaying(true);
    if (e.type === "stop") strip.setPlaying(false);
    say();
  });
  say();
  return { dispose: () => (off(), strip.dispose(), host.replaceChildren()) };
}
