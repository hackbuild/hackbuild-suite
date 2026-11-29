// composer: the box you type in, bound to a thread. Enter sends, shift
// enter adds a line, escape stops a reply, and while one streams stop
// takes the send button's place. The reply shows as plain text under the box; a chat pane would
// draw it as turns.
import { scripted } from "@hackbuild/chat";
import { chatThread } from "@hackbuild/ai-views";
import { mountComposer } from "@hackbuild/ai-views/elements";

export default function mount(host: HTMLElement) {
  const thread = chatThread({ engine: scripted({ replies: (req) => `you said: ${String(req.messages.at(-1)?.content ?? "")}` }) });
  const box = document.createElement("div");
  const out = document.createElement("p");
  out.className = "hb-hint";
  out.textContent = "type something and press enter.";
  host.append(box, out);
  const view = mountComposer(box, thread, { placeholder: "say something" });
  const off = thread.subscribe((s) => {
    const last = s.turns.at(-1);
    if (last?.role === "assistant") out.textContent = last.text || "...";
  });
  return { dispose: () => (off(), view.dispose(), host.replaceChildren()) };
}
