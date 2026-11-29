// chat pane: the turns of a thread. A reply's reasoning folds under it,
// and the last reply carries copy and redo. Here the thread holds two
// written turns and a scripted engine (no model) answers redo; swap in
// any @hackbuild/chat engine to answer for real.
import { scripted } from "@hackbuild/chat";
import { chatThread } from "@hackbuild/ai-views";
import { mountChatPane } from "@hackbuild/ai-views/elements";

export default function mount(host: HTMLElement) {
  const thread = chatThread({ engine: scripted({ replies: ["a relief map is a picture you can touch: brighter parts stand taller."] }) });
  thread.load([
    { id: 1, role: "user", text: "what is a relief map, in one line?", think: "", at: 0, done: true },
    { id: 2, role: "assistant", text: "a relief map is a picture you can touch: brighter parts stand taller.", think: "they asked for one line, so keep it short.", at: 0, done: true },
  ]);
  const view = mountChatPane(host, thread, { name: "reply" });
  return { dispose: () => view.dispose() };
}
