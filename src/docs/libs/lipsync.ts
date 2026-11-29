// lipsync: a mouth driven by speech timings. Word times go in (a speech
// engine reports them; here estimateWords spreads a typed line over two
// seconds), and each frame gives the 15 Oculus visemes, how open the
// mouth is, and VRM vowels for a face. The bars are the visemes.
import { LipSync, OCULUS_VISEMES, estimateWords } from "@hackbuild/lipsync";

export default function mount(host: HTMLElement) {
  const canvas = document.createElement("canvas");
  canvas.style.cssText = "display:block;width:100%;aspect-ratio:16/9";
  const form = document.createElement("form");
  form.innerHTML = `<input class="hb-input" value="hello, press say and watch the mouth" aria-label="a line to say"> <button type="submit" class="hb-btn">say</button>`;
  host.append(canvas, form);
  const g = canvas.getContext("2d")!;
  const lips = new LipSync();
  let t = 0;
  const say = () => {
    const text = form.querySelector("input")!.value;
    lips.push(estimateWords(text, t + 0.1, t + 0.1 + Math.max(1.2, text.split(/\s+/).length * 0.32)));
  };
  form.addEventListener("submit", (e) => (e.preventDefault(), say()));
  say();
  let again = 0;
  let raf = requestAnimationFrame(function frame() {
    canvas.width = canvas.clientWidth * devicePixelRatio;
    canvas.height = canvas.clientHeight * devicePixelRatio;
    t += 1 / 60;
    const f = lips.update(t, 1 / 60);
    if (f.source === "silent" && (again += 1 / 60) > 1.5) (again = 0, say());
    const W = canvas.width, H = canvas.height;
    g.fillStyle = "#efe9db";
    g.fillRect(0, 0, W, H);
    // the mouth: open is its height, the rounder vowels narrow it
    const round = (f.vowels?.ou ?? 0) + (f.vowels?.oh ?? 0) * 0.5;
    const mw = W * 0.18 * (1 - 0.35 * Math.min(1, round)), mh = H * 0.02 + H * 0.22 * f.open;
    g.fillStyle = "#1a1a1a";
    g.beginPath();
    g.ellipse(W * 0.25, H * 0.5, mw, mh, 0, 0, Math.PI * 2);
    g.fill();
    // the visemes
    const bw = (W * 0.45) / OCULUS_VISEMES.length;
    OCULUS_VISEMES.forEach((name, i) => {
      const v = f.visemes[i] ?? 0;
      const x = W * 0.5 + i * bw;
      g.fillStyle = v > 0.05 ? "#fe0386" : "#d9d0bd";
      g.fillRect(x, H * 0.8 - v * H * 0.6, bw * 0.7, Math.max(2, v * H * 0.6));
      g.fillStyle = "#6b6459";
      g.font = `${11 * devicePixelRatio}px "IBM Plex Mono", monospace`;
      g.fillText(name, x, H * 0.9);
    });
    raf = requestAnimationFrame(frame);
  });
  return { dispose: () => (cancelAnimationFrame(raf), host.replaceChildren()) };
}
