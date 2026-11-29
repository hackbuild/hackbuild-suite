// plan log: the last plan in one line and who made it, the goals, the
// thoughts and each step. A planBook takes @hackbuild/agent events and
// keeps the state; these events are written by hand.
import { planBook, planLog } from "@hackbuild/agents-views";

export default function mount(host: HTMLElement) {
  const book = planBook();
  book.setGoals(["bring the mug to the desk"]);
  book.think("saw", "a mug on the shelf, two metres left");
  book.push({ type: "plan", via: "model", plan: { think: "walk over, pick it up, carry it back", do: [{ tool: "walk", args: ["shelf"] }, { tool: "pick", args: ["mug"] }, { tool: "walk", args: ["desk"] }] } });
  book.push({ type: "step", result: { ok: true, text: "at the shelf", step: { tool: "walk", args: ["shelf"] } } });
  book.push({ type: "step", result: { ok: true, text: "holding the mug", step: { tool: "pick", args: ["mug"] } } });
  const view = planLog(host);
  view.update(book.state());
  return { dispose: () => view.dispose() };
}
