// gait: steering for a walking body. Each frame `steer` turns the pose and
// a goal into a speed and a turn rate: cruise speed, slowing to stop at
// `stopDistance`, keeping `clearance` round each obstacle that is within
// `influence`, with the turn capped between `turnSlow` and `turnFast`. The
// body walks to one goal after another past three rocks.
import { load, steer, type Obstacle } from "@hackbuild/gait";

const ROCKS: Obstacle[] = [{ x: 0, z: 0, r: 0.6 }, { x: -1.6, z: 1.4, r: 0.4 }, { x: 1.5, z: -1.2, r: 0.5 }];
const GOALS = [{ x: 2.4, z: 1.4 }, { x: -2.4, z: -1.3 }, { x: 2.3, z: -1.4 }, { x: -2.3, z: 1.3 }];

export default async function mount(host: HTMLElement) {
  await load(); // the wasm core is inlined
  const canvas = document.createElement("canvas");
  canvas.style.cssText = "display:block;width:100%;aspect-ratio:16/10";
  const out = document.createElement("p");
  out.className = "hb-hint";
  host.append(canvas, out);
  const g = canvas.getContext("2d")!;
  const pose = { x: -2.3, z: 1.3, yaw: 2, v: 0 };
  let goal = 0;
  const trail: [number, number][] = [];
  let raf = requestAnimationFrame(function frame() {
    canvas.width = canvas.clientWidth * devicePixelRatio;
    canvas.height = canvas.clientHeight * devicePixelRatio;
    const dt = 1 / 60;
    const s = steer(pose, GOALS[goal]!, ROCKS, { speed: 1.4, stopDistance: 0.3, clearance: 0.3, influence: 1.2 });
    if (s.arrived) goal = (goal + 1) % GOALS.length;
    pose.v = s.speed;
    pose.yaw += s.turnRate * dt;
    pose.x += Math.sin(pose.yaw) * s.speed * dt;
    pose.z += Math.cos(pose.yaw) * s.speed * dt;
    trail.push([pose.x, pose.z]);
    if (trail.length > 900) trail.shift();
    // metres to pixels: 5 m of ground from top to bottom, centred
    const k = canvas.height / 5;
    const px = (x: number, z: number): [number, number] => [canvas.width / 2 + x * k, canvas.height / 2 - z * k];
    g.fillStyle = "#efe9db";
    g.fillRect(0, 0, canvas.width, canvas.height);
    for (const r of ROCKS) (g.beginPath(), g.arc(...px(r.x, r.z), r.r * k, 0, Math.PI * 2), (g.fillStyle = "#8f877a"), g.fill());
    GOALS.forEach((q, i) => (g.beginPath(), g.arc(...px(q.x, q.z), 6 * devicePixelRatio, 0, Math.PI * 2), (g.fillStyle = i === goal ? "#fe0386" : "#d9d0bd"), g.fill()));
    g.strokeStyle = "#1a1a1a";
    g.lineWidth = 2 * devicePixelRatio;
    g.beginPath();
    trail.forEach(([x, z], i) => (i ? g.lineTo(...px(x, z)) : g.moveTo(...px(x, z))));
    g.stroke();
    g.beginPath();
    g.arc(...px(pose.x, pose.z), 8 * devicePixelRatio, 0, Math.PI * 2);
    g.fillStyle = "#1a1a1a";
    g.fill();
    out.textContent = `${s.speed.toFixed(2)} m/s, turning ${s.turnRate.toFixed(2)} rad/s, goal ${goal + 1} of ${GOALS.length}`;
    raf = requestAnimationFrame(frame);
  });
  return { dispose: () => (cancelAnimationFrame(raf), host.replaceChildren()) };
}
