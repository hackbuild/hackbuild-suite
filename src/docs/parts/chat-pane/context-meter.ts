// context meter: what the next request carries against the model's
// window: the system prompt, the earlier turns and the room left. It
// follows the thread as turns arrive.
import { chatThread, type Turn } from "@hackbuild/ai-views";
import { mountContextMeter } from "@hackbuild/ai-views/elements";

const TURNS: Turn[] = [
  { id: 1, role: "user", text: "plan a weekend build: a small robot arm from printed parts.", think: "", at: 0, done: true },
  { id: 2, role: "assistant", text: "three servos, a printed base and two links. print saturday morning, wire it in the afternoon, tune the motion on sunday.", think: "", at: 0, done: true },
  { id: 3, role: "user", text: "which servos?", think: "", at: 0, done: true },
];

export default function mount(host: HTMLElement) {
  const thread = chatThread();
  thread.load(TURNS);
  const view = mountContextMeter(host, thread, { budget: 2048, system: "you are a short, plain helper for hardware builds." });
  return { dispose: () => view.dispose() };
}
