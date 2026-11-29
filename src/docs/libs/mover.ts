// mover: walkers steer round each other in a walled yard. Each Steerer
// heads for its goal and keeps right of the others; the World moves each
// body and stops it at the walls. Four walkers cross the middle, then turn
// round and cross again.
import { type Actor, Steerer, World, box } from "@hackbuild/mover";

export default function mount(host: HTMLElement) {
  const canvas = document.createElement("canvas");
  canvas.style.cssText = "display:block;width:100%;aspect-ratio:16/10";
  host.append(canvas);
  const g = canvas.getContext("2d")!;
  const world = new World([box(0, 0, 0, 12, 12)]);
  const starts: [number, number][] = [[-4, 0], [4, 0], [0, -4], [0, 4]];
  const walkers = starts.map(([x, z], i) => {
    const steer = new Steerer(`w${i}`);
    steer.setGoal(-x, -z);
    const body: Actor = { pos: { x, y: 0, z }, vel: { x: 0, y: 0, z: 0 }, radius: 0.3, height: 1.7, grounded: true };
    return { steer, body, goal: [-x, -z] as [number, number], state: { id: `w${i}`, x, z, vx: 0, vz: 0, radius: 0.3 }, trail: [] as [number, number][] };
  });
  const COLOURS = ["#1a1a1a", "#fe0386", "#2f5fa7", "#8f877a"];
  const px = (x: number, z: number): [number, number] => [((x + 6) / 12) * canvas.width, ((z + 6) / 12) * canvas.height];
  let t = 0;
  let raf = requestAnimationFrame(function frame() {
    canvas.width = canvas.clientWidth * devicePixelRatio;
    canvas.height = canvas.clientHeight * devicePixelRatio;
    const dt = 1 / 60;
    t += dt;
    const states = walkers.map((w) => w.state);
    for (const w of walkers) {
      const out = w.steer.update(t, w.state, states);
      Object.assign(w.body.vel, { x: out.vx, z: out.vz });
      world.step(w.body, dt);
      Object.assign(w.state, { x: w.body.pos.x, z: w.body.pos.z, vx: out.vx, vz: out.vz });
      w.trail.push([w.state.x, w.state.z]);
      if (w.trail.length > 240) w.trail.shift();
      // at the goal, head back
      if (Math.hypot(w.goal[0] - w.state.x, w.goal[1] - w.state.z) < 0.4) {
        w.goal = [-w.goal[0], -w.goal[1]];
        w.steer.setGoal(...w.goal);
      }
    }
    g.fillStyle = "#efe9db";
    g.fillRect(0, 0, canvas.width, canvas.height);
    walkers.forEach((w, i) => {
      g.strokeStyle = COLOURS[i]!;
      g.globalAlpha = 0.35;
      g.lineWidth = 2 * devicePixelRatio;
      g.beginPath();
      w.trail.forEach(([x, z], k) => (k ? g.lineTo(...px(x, z)) : g.moveTo(...px(x, z))));
      g.stroke();
      g.globalAlpha = 1;
      g.beginPath();
      g.arc(...px(w.state.x, w.state.z), 0.3 * (canvas.width / 12), 0, Math.PI * 2);
      g.fillStyle = COLOURS[i]!;
      g.fill();
    });
    raf = requestAnimationFrame(frame);
  });
  return { dispose: () => (cancelAnimationFrame(raf), host.replaceChildren()) };
}
