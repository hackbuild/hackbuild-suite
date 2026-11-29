// sources drop: files and folders into memory. Each file is read, cut
// into parts and stored; the drop lists what it took. ingest comes from
// @hackbuild/memory/ingest, bound to the store.
import { hashedEmbedder, loadCore, memorySink, open } from "@hackbuild/memory";
import { MEMORY_WASM_BASE64 } from "@hackbuild/memory/inline";
import { ingest } from "@hackbuild/memory/ingest";
import { mountSourcesDrop } from "@hackbuild/ai-views/elements";

export default async function mount(host: HTMLElement) {
  const core = await loadCore({ base64: MEMORY_WASM_BASE64 });
  const mem = await open("docs-sources-drop", { core, embed: hashedEmbedder(), sink: memorySink() });
  const view = mountSourcesDrop(host, { ingest: (files, o) => ingest(mem, files, o) });
  return { dispose: () => view.dispose() };
}
