// drives bars: what a creature is doing and why, what each act is worth,
// and how much each need pulls, live. Needs grow on their own clocks, the
// chooser from @hackbuild/drives picks the act that eases them most and
// holds it a while; doing it brings its need down.
import { load, Chooser, Drives, seededRng } from "@hackbuild/drives";
import { drivesBars, drivesBarsState } from "@hackbuild/agents-views";

type Need = "hunger" | "tired" | "bored";
type Act = "eat" | "rest" | "play";
const EASES: Record<Act, Need> = { eat: "hunger", rest: "tired", play: "bored" };
const GROW: Record<Need, number> = { hunger: 0.05, tired: 0.03, bored: 0.08 };

export default async function mount(host: HTMLElement) {
  await load();
  const bars = drivesBars(host);
  const drives = new Drives<Need>({ hunger: 1, tired: 1, bored: 1 });
  drives.set({ hunger: 0.4, tired: 0.2, bored: 0.6 });
  const chooser = new Chooser<Act>({ rng: seededRng(7), options: ["eat", "rest", "play"], start: "play" });
  let now = 0;
  let since = 0;
  const timer = setInterval(() => {
    now += 0.25;
    drives.grow(0.25, GROW);
    const d = chooser.update(now, { eat: drives.rewardOf({ hunger: -0.7 }), rest: drives.rewardOf({ tired: -0.7 }), play: drives.rewardOf({ bored: -0.7 }) });
    if (d.switched) since = now;
    // doing the act eases its need; when it is low, the act is done
    const need = EASES[d.current];
    drives.set({ [need]: Math.max(0, drives.values[need] - 0.06) } as Partial<Record<Need, number>>);
    if (drives.values[need] < 0.08) chooser.markDone();
    bars.update(drivesBarsState(d, drives, { now, seconds: now - since }));
  }, 250);
  return { dispose: () => (clearInterval(timer), bars.dispose()) };
}
