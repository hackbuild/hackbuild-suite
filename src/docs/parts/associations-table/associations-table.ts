// associations table: what an agent has learned goes with what. Rows are
// cues, columns are acts, and each cell's heat is how strongly the cue
// calls the act. A CueLearner from @hackbuild/drives trains here: a cue
// every half second, a reward when it picks the act the trainer wants.
import { load, CueLearner, seededRng } from "@hackbuild/drives";
import { associationsState, associationsTable } from "@hackbuild/agents-views";

type Act = "sit" | "down" | "spin" | "bark";
const WANT: Record<string, Act> = { sit: "sit", down: "down", "gesture:twirl": "spin", speak: "bark" };
const CUES = Object.keys(WANT);

export default async function mount(host: HTMLElement) {
  await load();
  const table = associationsTable(host);
  const learner = new CueLearner<Act>({ actions: ["sit", "down", "spin", "bark"], rng: seededRng(3) });
  let now = 0;
  let i = 0;
  const timer = setInterval(() => {
    now += 0.5;
    const cue = CUES[i++ % CUES.length]!;
    const r = learner.respond(cue, now);
    let trial = `${cue}: no answer`;
    if (r.kind === "act") {
      const good = r.action === WANT[cue];
      learner.reward(good ? 1 : -0.3, now);
      learner.markDone(r.action, now);
      trial = `${cue}: ${r.action}, ${good ? "rewarded" : "not that"}`;
    }
    table.update(associationsState(learner, { last: r.kind === "act" ? { cue, action: r.action } : null, trial }));
  }, 500);
  return { dispose: () => (clearInterval(timer), table.dispose()) };
}
