// voice clone: record a few seconds of someone speaking, or drop a clip,
// and a voice that clones (pocket) reads in that voice from then on. The
// row needs a loaded voice: pick one in the line above it. Until a voice
// that clones is loaded, the row says so instead of recording.
import { probe, type Env } from "@hackbuild/ai-env";
import { canClone, jobLoader, speaker, useModelPick, type Job, type Loader } from "@hackbuild/ai-views";
import { mountModelSelect, mountVoiceClone } from "@hackbuild/ai-views/elements";
import type { Engine } from "@hackbuild/speak";

/** Stand ins a test may pass for this machine and the network. A page passes nothing. */
export interface Hooks {
  env?: Env;
  loaderFor?: (job: Job) => Loader;
}

export default function mount(host: HTMLElement, hooks: Hooks = {}) {
  const pick = useModelPick("voice", { ...(hooks.env ? { env: hooks.env } : {}), loader: hooks.loaderFor?.("voice") ?? jobLoader("voice") });
  if (!hooks.env) void probe().then((env) => pick.update({ env }));
  const engine = () => (pick.snapshot().row?.state === "loaded" ? (pick.snapshot().loaded as Engine) : null);
  const sp = speaker(engine);
  const line = document.createElement("div");
  const row = document.createElement("div");
  host.append(line, row);
  const a = mountModelSelect(line, pick, { variant: "line" });
  // the row reads `can` when it draws, so draw it again when a voice loads
  let b = mountVoiceClone(row, sp, { seconds: 10, can: () => canClone(engine()) });
  let was = engine();
  const off = pick.subscribe(() => {
    if (engine() === was) return;
    was = engine();
    b.dispose();
    b = mountVoiceClone(row, sp, { seconds: 10, can: () => canClone(engine()) });
  });
  return { dispose: () => (off(), a.dispose(), b.dispose(), host.replaceChildren()) };
}
