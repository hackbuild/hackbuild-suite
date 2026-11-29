// motion net: the neural quadruped gait. A predictor runs the network on
// the upstream weights and the quadruped host turns its output into root
// motion and paw contacts. The weights are not in the package: they load
// only when you press the button, with their own licence (non commercial).
import { load, loadWeights, Predictor, QuadrupedHost, UPSTREAM } from "@hackbuild/motion-net";

/** A test passes offline so the button fetches nothing. A page passes nothing. */
export interface Hooks {
  offline?: boolean;
}

export default async function mount(host: HTMLElement, hooks: Hooks = {}) {
  await load();
  const canvas = document.createElement("canvas");
  canvas.style.cssText = "display:block;width:100%;aspect-ratio:16/10";
  const row = document.createElement("p");
  row.innerHTML = `<button type="button" class="hb-btn">load the weights, 17.7 mb</button> <span class="hb-hint">nothing loads until you press.</span>`;
  host.append(canvas, row);
  const [btn, line] = [row.querySelector("button")!, row.querySelector("span")!];
  const g = canvas.getContext("2d")!;
  let raf = 0;
  let gone = false;
  const draw = (gait: QuadrupedHost) => {
    const trail: [number, number][] = [];
    let last = performance.now();
    raf = requestAnimationFrame(function frame(now) {
      canvas.width = canvas.clientWidth * devicePixelRatio;
      canvas.height = canvas.clientHeight * devicePixelRatio;
      const t = now / 1000;
      const root = gait.update((now - last) / 1000, { speed: 1.2 + 0.8 * Math.sin(t / 3), turnRate: 0.5 * Math.sin(t / 2) });
      last = now;
      trail.push([root.x, root.z]);
      if (trail.length > 600) trail.shift();
      const s = 60 * devicePixelRatio;
      const px = (x: number, z: number): [number, number] => [canvas.width / 2 + (x - root.x) * s, canvas.height / 2 - (z - root.z) * s];
      g.fillStyle = "#efe9db";
      g.fillRect(0, 0, canvas.width, canvas.height);
      g.strokeStyle = "#8f877a";
      g.lineWidth = 2 * devicePixelRatio;
      g.beginPath();
      trail.forEach(([x, z], k) => (k ? g.lineTo(...px(x, z)) : g.moveTo(...px(x, z))));
      g.stroke();
      g.beginPath();
      g.arc(...px(root.x, root.z), 9 * devicePixelRatio, 0, Math.PI * 2);
      g.fillStyle = "#1a1a1a";
      g.fill();
      const paws = gait.motorState().contacts;
      paws.forEach((down, i) => {
        g.fillStyle = down ? "#fe0386" : "#d9d0bd";
        g.fillRect(16 * devicePixelRatio + i * 22 * devicePixelRatio, 16 * devicePixelRatio, 16 * devicePixelRatio, 16 * devicePixelRatio);
      });
      line.textContent = `${root.speed.toFixed(2)} m/s, ${paws.filter(Boolean).length} paws down`;
      raf = requestAnimationFrame(frame);
    });
  };
  btn.addEventListener("click", async () => {
    if (hooks.offline) return void (line.textContent = "offline here: nothing loads.");
    btn.disabled = true;
    try {
      const weights = await loadWeights({
        manifest: UPSTREAM.manifest,
        bin: UPSTREAM.bin,
        sha256: UPSTREAM.binSha256,
        onLicence: (text) => (line.textContent = text),
        onProgress: (n, total) => (line.textContent = `${(n / 1e6).toFixed(1)} of ${(total / 1e6).toFixed(1)} mb`),
      });
      const predictor = await Predictor.create(weights);
      if (!gone) draw(new QuadrupedHost(predictor, weights.styles));
      row.removeChild(btn);
    } catch (err) {
      line.textContent = `the weights did not load: ${err instanceof Error ? err.message : String(err)}`;
      btn.disabled = false;
    }
  });
  return { dispose: () => ((gone = true), cancelAnimationFrame(raf), host.replaceChildren()) };
}
