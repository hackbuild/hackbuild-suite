// scenario: seeded runs of a sim, judged by checks, as a report. The sim
// here is a walker in this page that keeps the lockstep contract (step,
// trace); one scenario walks clean, the other stalls on purpose, and the
// stall check catches it with what failed, the measure and the bound.
import { formatReport, runScenarios, stallSeconds, type Sim } from "@hackbuild/scenario/browser";

// a walker that heads for x = 4 at 1 m/s, and stops for 4 s when told to
function walker(): Sim & { stop(): void } {
  let x = 0, hold = 0;
  const rows: number[][] = [];
  return {
    step(n: number) {
      for (let i = 0; i < n; i++) {
        if (hold > 0) hold -= 1 / 60;
        else if (x < 4) x += 1 / 60;
        rows.push([x, 0]);
      }
    },
    trace: () => ({ rows }),
    stop() { hold = 4; },
  };
}

export default function mount(host: HTMLElement) {
  const pre = document.createElement("pre");
  pre.className = "hb-code";
  const row = document.createElement("p");
  row.innerHTML = `<button type="button" class="hb-btn">run the two scenarios</button>`;
  host.append(row, pre);
  const run = async () => {
    pre.textContent = "running";
    const checks = (t: { rows: unknown[][] }) => {
      const pts = t.rows as number[][];
      return [{ what: "stall", unit: "s", measured: stallSeconds(pts, pts.map((p) => p[0]! < 3.95), 1 / 60), legal: { max: 1 }, constraint: "set by the walker, 0.2 m in 2 s" }];
    };
    const report = await runScenarios({
      makeSim: () => walker(),
      browser: "this tab",
      scenarios: [
        { name: "walks clean", seed: 1, seconds: 5, checks },
        { name: "stalls halfway", seed: 2, seconds: 9, actions: [{ at: 1.5, js: "h.stop()" }], checks },
      ],
    });
    pre.textContent = formatReport(report);
  };
  row.querySelector("button")!.addEventListener("click", () => void run());
  void run();
  return { dispose: () => host.replaceChildren() };
}
