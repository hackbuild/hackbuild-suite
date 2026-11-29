// motion match: a body steered through a clip set. Each frame the matcher
// finds the clip frame whose pose and future path best fit the command,
// blends to it, and moves the root. Here the command eases between a walk
// and a run while the turn swings left and right; the dots are the feet.
import { ClipSet, load, MotionMatcher } from "@hackbuild/motion-match";

export default async function mount(host: HTMLElement) {
  await load();
  const canvas = document.createElement("canvas");
  canvas.style.cssText = "display:block;width:100%;aspect-ratio:16/10";
  const out = document.createElement("p");
  out.className = "hb-hint";
  host.append(canvas, out);
  const g = canvas.getContext("2d")!;
  // a clip database made in code: three steady gaits, a start and a stop
  const clips = new ClipSet(30);
  for (const speed of [0.6, 1.2, 2]) clips.addSynthetic({ speed });
  clips.addSynthetic({ speed: 0, speedEnd: 1.2 });
  clips.addSynthetic({ speed: 1.2, speedEnd: 0 });
  const matcher = new MotionMatcher(clips);
  const trail: [number, number][] = [];
  let t = 0;
  let raf = requestAnimationFrame(function frame() {
    canvas.width = canvas.clientWidth * devicePixelRatio;
    canvas.height = canvas.clientHeight * devicePixelRatio;
    t += 1 / 60;
    const speed = 1.3 + 0.7 * Math.sin(t / 3);
    const root = matcher.update(1 / 60, { speed, turnRate: 0.9 * Math.sin(t / 2) });
    trail.push([root.x, root.z]);
    if (trail.length > 600) trail.shift();
    // follow the root: the view is centred on it, 1 m is 60 px
    const s = 60 * devicePixelRatio;
    const px = (x: number, z: number): [number, number] => [canvas.width / 2 + (x - root.x) * s, canvas.height / 2 - (z - root.z) * s];
    g.fillStyle = "#efe9db";
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.strokeStyle = "#8f877a";
    g.lineWidth = 2 * devicePixelRatio;
    g.beginPath();
    trail.forEach(([x, z], k) => (k ? g.lineTo(...px(x, z)) : g.moveTo(...px(x, z))));
    g.stroke();
    const pose = matcher.pose();
    const c = Math.cos(root.yaw), sn = Math.sin(root.yaw);
    for (const [fx, , fz] of pose.feet) {
      g.beginPath();
      g.arc(...px(root.x + fx * c + fz * sn, root.z - fx * sn + fz * c), 6 * devicePixelRatio, 0, Math.PI * 2);
      g.fillStyle = "#fe0386";
      g.fill();
    }
    g.beginPath();
    g.arc(...px(root.x, root.z), 9 * devicePixelRatio, 0, Math.PI * 2);
    g.fillStyle = "#1a1a1a";
    g.fill();
    out.textContent = `asked ${speed.toFixed(2)} m/s, moving ${root.speed.toFixed(2)} m/s, clip ${matcher.last.clip}, ${matcher.last.transitions} transitions`;
    raf = requestAnimationFrame(frame);
  });
  return { dispose: () => (cancelAnimationFrame(raf), matcher.dispose(), clips.dispose(), host.replaceChildren()) };
}
