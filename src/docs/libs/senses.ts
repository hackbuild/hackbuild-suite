// senses: a dog finds his bowl by smell. The odour field carries puffs on
// the wind, the sniffer samples it at his nose, and the tracker turns what
// he smells into a waypoint and a speed. The pink shade is the scent he
// could smell at each spot; the line is where he walked.
import { load, OdourField, Sniffer, Tracker, seededRng } from "@hackbuild/senses";

export default async function mount(host: HTMLElement) {
  await load();
  const canvas = document.createElement("canvas");
  canvas.style.cssText = "display:block;width:100%;aspect-ratio:16/10";
  host.append(canvas);
  const g = canvas.getContext("2d")!;
  const rng = seededRng(7);
  const bowl = { id: 0, x: 0, z: 6, strength: 1 };
  let field: OdourField, sniffer: Sniffer, tracker: Tracker, dog: { x: number; z: number; heading: number }, trail: [number, number][], t: number, arrived: boolean, rest: number;
  const reset = () => {
    // a steady wind from the bowl toward the dog: a plume he can cast across and follow up
    field = new OdourField({ rng, windHeading: -Math.PI / 2, wind: 1, meander: 0.05 });
    sniffer = new Sniffer({ rng });
    tracker = new Tracker({ rng });
    dog = { x: -1 + 2 * rng(), z: -1, heading: 0 };
    trail = [];
    t = 0;
    arrived = false;
    rest = 0;
  };
  reset();
  // metres to pixels: x from -5 to 5, z from -2 to 8
  const px = (x: number, z: number): [number, number] => [((x + 5) / 10) * canvas.width, (1 - (z + 2) / 10) * canvas.height];
  let raf = requestAnimationFrame(function frame() {
    canvas.width = canvas.clientWidth * devicePixelRatio;
    canvas.height = canvas.clientHeight * devicePixelRatio;
    // three sim steps a frame: a visit takes seconds, not half a minute
    for (let k = 0; k < 3; k++) {
      t += 1 / 60;
      field.step(1 / 60, [bowl]);
      sniffer.tick(field, 1 / 60, t, true, { x: dog.x + Math.sin(dog.heading) * 0.3, z: dog.z + Math.cos(dog.heading) * 0.3 }, { x: 0.03, z: 0 });
      const s = tracker.step(field, sniffer, 1 / 60, t, dog, dog.heading, arrived);
      const to = s.waypoint ?? dog;
      const d = Math.hypot(to.x - dog.x, to.z - dog.z);
      arrived = d <= s.stopDist || Math.hypot(bowl.x - dog.x, bowl.z - dog.z) < 0.5;
      if (!arrived && d > 1e-6) {
        dog.x += ((to.x - dog.x) / d) * (s.speed / 60);
        dog.z += ((to.z - dog.z) / d) * (s.speed / 60);
        dog.heading = Math.atan2(to.x - dog.x, to.z - dog.z);
        trail.push([dog.x, dog.z]);
      }
    }
    if (arrived && (rest += 1 / 60) > 2) reset();
    g.fillStyle = "#efe9db";
    g.fillRect(0, 0, canvas.width, canvas.height);
    const n = 32;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const x = -5 + (i + 0.5) * (10 / n), z = -2 + (j + 0.5) * (10 / n);
      const c = Math.min(1, field.concentration(x, z) * 4);
      if (c < 0.02) continue;
      const [a, b] = px(x - 5 / n, z + 5 / n);
      g.fillStyle = `rgba(254, 3, 134, ${c * 0.5})`;
      g.fillRect(a, b, canvas.width / n + 1, canvas.height / n + 1);
    }
    g.strokeStyle = "#1a1a1a";
    g.lineWidth = 2 * devicePixelRatio;
    g.beginPath();
    trail.forEach(([x, z], i) => (i ? g.lineTo(...px(x, z)) : g.moveTo(...px(x, z))));
    g.stroke();
    const dot = (x: number, z: number, r: number, c: string) => (g.beginPath(), g.arc(...px(x, z), r * devicePixelRatio, 0, Math.PI * 2), (g.fillStyle = c), g.fill());
    dot(bowl.x, bowl.z, 10, "#c3251f");
    dot(dog.x, dog.z, 8, "#1a1a1a");
    raf = requestAnimationFrame(frame);
  });
  return { dispose: () => (cancelAnimationFrame(raf), host.replaceChildren()) };
}
