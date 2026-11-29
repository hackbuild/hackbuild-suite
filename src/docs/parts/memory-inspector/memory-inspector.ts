// memory inspector: which memories a reply used, and why. Each row is a
// memory scored for the question: its words, its meaning and its age,
// and whether it went to the model. Here one recall over three facts.
import { hashedEmbedder, loadCore, memorySink, open } from "@hackbuild/memory";
import { MEMORY_WASM_BASE64 } from "@hackbuild/memory/inline";
import { mountMemoryInspector } from "@hackbuild/ai-views/elements";

const FACTS = ["the arm uses three sg90 servos", "prints run overnight on the creator 5", "the laser cutter is booked at the front desk"];

export default async function mount(host: HTMLElement) {
  const core = await loadCore({ base64: MEMORY_WASM_BASE64 });
  const mem = await open("docs-memory-inspector", { core, embed: hashedEmbedder(), sink: memorySink() });
  for (const f of FACTS) await mem.add(f, { kind: "fact" });
  const view = mountMemoryInspector(host, await mem.recall("which servos does the arm use?", { k: 2 }));
  return { dispose: () => view.dispose() };
}
