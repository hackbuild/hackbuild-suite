// memory pane: what a character remembers, grouped by where it came from,
// to read, edit and forget, with an export. The store here lives in the
// tab: the memory core from its inline wasm, a hashed embedder (no model)
// and a plain map, so nothing persists after a reload.
import { hashedEmbedder, loadCore, memorySink, open } from "@hackbuild/memory";
import { MEMORY_WASM_BASE64 } from "@hackbuild/memory/inline";
import { mountMemoryPane } from "@hackbuild/ai-views/elements";

const FACTS = ["the arm uses three sg90 servos", "prints run overnight on the creator 5"];

export default async function mount(host: HTMLElement) {
  const core = await loadCore({ base64: MEMORY_WASM_BASE64 });
  const mem = await open("docs-memory-pane", { core, embed: hashedEmbedder(), sink: memorySink() });
  for (const f of FACTS) await mem.add(f, { kind: "fact" });
  const view = mountMemoryPane(host, mem, { name: "his memory" });
  return { dispose: () => view.dispose() };
}
