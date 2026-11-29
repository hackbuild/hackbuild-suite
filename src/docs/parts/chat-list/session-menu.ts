// session menu: export every chat as a file, import one back, or clear
// them all, for the list it is given. Nothing leaves the tab unless you
// save the file.
import { chatList, type ChatListData } from "@hackbuild/ai-views";
import { mountSessionMenu } from "@hackbuild/ai-views/elements";

const SAVED: ChatListData = {
  format: "hackbuild-chats",
  version: 1,
  chats: [{ id: "a", title: "robot arm plan", updated: Date.now(), turns: [{ id: 1, role: "user", text: "plan a robot arm build", think: "", at: 0, done: true }] }],
};

export default function mount(host: HTMLElement) {
  const list = chatList();
  list.restore(SAVED, { replace: true });
  const view = mountSessionMenu(host, list);
  return { dispose: () => view.dispose() };
}
