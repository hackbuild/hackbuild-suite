// step log: one row per tool call, its time and whether it went ok, for a
// rack tab of its own. A failed step reads in the error tone.
import { stepLog } from "@hackbuild/agents-views";

export default function mount(host: HTMLElement) {
  const t = Date.now();
  const view = stepLog(host, { label: "steps" });
  view.update([
    { t: t - 4000, line: "walk(shelf): at the shelf", ok: true },
    { t: t - 2500, line: "pick(mug): holding the mug", ok: true },
    { t: t - 1000, line: "walk(desk): blocked by a chair", ok: false },
  ]);
  return { dispose: () => view.dispose() };
}
