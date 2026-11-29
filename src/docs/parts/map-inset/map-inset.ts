// map inset: a small map of where an agent is, the cells it has seen as
// free or blocked and the trail it walked. map() is read on every frame();
// here the body walks a loop around a block in the middle.
import { mapInset, type MapState } from "@hackbuild/agents-views";

const N = 16;
const cells = new Uint8Array(N * N).map((_, i) => {
  const x = i % N, y = Math.floor(i / N);
  if (x >= 6 && x <= 9 && y >= 6 && y <= 9) return 2;
  return x > 1 && x < 14 && y > 1 && y < 14 ? 1 : 0;
});

export default function mount(host: HTMLElement) {
  const trail: { x: number; z: number }[] = [];
  const state: MapState = { cols: N, rows: N, cells, half: 4, trail, at: { x: 0, z: 0 } };
  const view = mapInset(host, { map: () => state, size: 160, label: "map" });
  let t = 0;
  const timer = setInterval(() => {
    t += 0.05;
    state.at = { x: 2.6 * Math.cos(t), z: 2.6 * Math.sin(t) };
    trail.push(state.at);
    if (trail.length > 120) trail.shift();
    view.frame();
  }, 50);
  return { dispose: () => (clearInterval(timer), view.dispose()) };
}
