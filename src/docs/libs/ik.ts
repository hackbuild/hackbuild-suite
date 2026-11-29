// ik: a five joint arm reaching for a target with FABRIK. The solver moves
// the joints in place, keeps every bone's length and the root, and stops
// after `iterations` passes or once the hand is within `tolerance` of the
// target. Move the pointer over the stage to lead the target; left alone
// it circles.
import { fabrik, load, type Vec3 } from "@hackbuild/ik";

export default async function mount(host: HTMLElement) {
  await load(); // the wasm core is inlined
  const canvas = document.createElement("canvas");
  canvas.style.cssText = "display:block;width:100%;aspect-ratio:16/10;touch-action:none";
  const out = document.createElement("p");
  out.className = "hb-hint";
  host.append(canvas, out);
  const g = canvas.getContext("2d")!;
  // the arm on the ground plane: root at the origin, 0.3 m bones, x right and y up
  const arm: Vec3[] = [0, 1, 2, 3, 4, 5].map((i) => [0, i * 0.3, 0]);
  let target: Vec3 = [0.8, 0.8, 0];
  let led = 0;
  let t = 0;
  const toWorld = (e: PointerEvent): Vec3 => {
    const r = canvas.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width - 0.5) * 3.2, (1 - (e.clientY - r.top) / r.height) * 2 - 0.1, 0];
  };
  canvas.addEventListener("pointermove", (e) => ((target = toWorld(e)), (led = 2)));
  let raf = requestAnimationFrame(function frame() {
    canvas.width = canvas.clientWidth * devicePixelRatio;
    canvas.height = canvas.clientHeight * devicePixelRatio;
    t += 1 / 60;
    // left alone, the target circles inside the arm's 1.5 m reach
    if ((led -= 1 / 60) <= 0) target = [Math.cos(t) * 0.9, 0.7 + Math.sin(t * 1.3) * 0.5, 0];
    const info = fabrik(arm, target, { iterations: 16, tolerance: 0.001 });
    const px = ([x, y]: Vec3): [number, number] => [(x / 3.2 + 0.5) * canvas.width, (1 - (y + 0.1) / 2) * canvas.height];
    g.fillStyle = "#efe9db";
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.strokeStyle = "#1a1a1a";
    g.lineWidth = 6 * devicePixelRatio;
    g.lineCap = "round";
    g.beginPath();
    arm.forEach((p, i) => (i ? g.lineTo(...px(p)) : g.moveTo(...px(p))));
    g.stroke();
    for (const p of arm) (g.beginPath(), g.arc(...px(p), 6 * devicePixelRatio, 0, Math.PI * 2), (g.fillStyle = "#efe9db"), g.fill(), g.stroke());
    g.beginPath();
    g.arc(...px(target), 9 * devicePixelRatio, 0, Math.PI * 2);
    g.fillStyle = "#fe0386";
    g.fill();
    out.textContent = `${info.iterations} passes, hand ${(info.error * 100).toFixed(1)} cm from the target`;
    raf = requestAnimationFrame(frame);
  });
  return { dispose: () => (cancelAnimationFrame(raf), host.replaceChildren()) };
}
