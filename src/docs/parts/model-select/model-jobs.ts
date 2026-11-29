// model jobs: several pickers as one rack, a line per job. A preset sets
// every line at once and says what it adds up to; load all fetches the
// chosen models one after another. Here a brain, a voice and ears.
import { probe, type Env } from "@hackbuild/ai-env";
import { jobLoader, useJobsPick, type Job, type Loader } from "@hackbuild/ai-views";
import { mountModelJobs } from "@hackbuild/ai-views/elements";

/** Stand ins a test may pass for this machine and the network. A page passes nothing. */
export interface Hooks {
  env?: Env;
  loaderFor?: (job: Job) => Loader;
}

const JOBS: Job[] = ["chat", "voice", "transcribe"];

export default function mount(host: HTMLElement, hooks: Hooks = {}) {
  const jobs = useJobsPick(
    JOBS.map((job) => ({ job, required: job === "chat", options: { loader: hooks.loaderFor?.(job) ?? jobLoader(job) } })),
    [],
    hooks.env ? { env: hooks.env } : {},
  );
  if (!hooks.env) void probe().then((env) => jobs.update({ env }));
  const view = mountModelJobs(host, jobs);
  return { dispose: () => view.dispose() };
}
