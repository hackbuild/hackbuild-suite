// model select: one picker for the chat job. It lists every chat model the
// catalogue knows, fitted to this machine, with its size and licence. The
// pink load fetches the runtime and the weights only when pressed; until
// then nothing downloads.
import { probe, type Env } from "@hackbuild/ai-env";
import { jobLoader, useModelPick, type Job, type Loader } from "@hackbuild/ai-views";
import { mountModelSelect } from "@hackbuild/ai-views/elements";

/** Stand ins a test may pass for this machine and the network. A page passes nothing. */
export interface Hooks {
  env?: Env;
  loaderFor?: (job: Job) => Loader;
}

export default function mount(host: HTMLElement, hooks: Hooks = {}) {
  const pick = useModelPick("chat", {
    ...(hooks.env ? { env: hooks.env } : {}),
    loader: hooks.loaderFor?.("chat") ?? jobLoader("chat"),
  });
  // without a machine fixture, ask this browser what it can run
  if (!hooks.env) void probe().then((env) => pick.update({ env }));
  const view = mountModelSelect(host, pick, { variant: "line" });
  return { dispose: () => view.dispose() };
}
