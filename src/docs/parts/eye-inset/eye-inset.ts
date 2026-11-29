// eye inset: a small card of what an agent sees, with a switch between
// whose eyes. draw paints the selected view into the card's canvas and
// may return a mode line; call frame() each tick to repaint. Here a ball
// rolls across a floor, seen from two heights.
import { eyeInset } from "@hackbuild/agents-views";

const WHO = [
  { id: "dog", label: "dog eye", title: "what the dog sees" },
  { id: "person", label: "person eye", title: "what the person sees" },
];

export default function mount(host: HTMLElement) {
  let t = 0;
  const view = eyeInset(host, {
    who: WHO,
    width: 320,
    height: 160,
    draw: (canvas, who) => {
      const g = canvas.getContext("2d")!;
      const low = who.id === "dog";
      const horizon = canvas.height * (low ? 0.3 : 0.55);
      g.fillStyle = "#0a0a0a";
      g.fillRect(0, 0, canvas.width, canvas.height);
      g.fillStyle = "#3a3630";
      g.fillRect(0, horizon, canvas.width, canvas.height - horizon);
      const x = canvas.width * (0.5 + 0.35 * Math.sin(t / 40));
      const r = low ? 18 : 9;
      g.fillStyle = "#fe0386";
      g.beginPath();
      g.arc(x, horizon + (canvas.height - horizon) * 0.55, r, 0, Math.PI * 2);
      g.fill();
      return low ? "low, wide" : "high, far";
    },
  });
  let raf = requestAnimationFrame(function tick() {
    t++;
    view.frame();
    raf = requestAnimationFrame(tick);
  });
  return { dispose: () => (cancelAnimationFrame(raf), view.dispose()) };
}
