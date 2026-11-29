// chat list: every chat in a rail, newest first. New starts a chat, a
// press opens one, and each row renames or deletes. The list owns one
// thread at a time; a chat pane on list.thread follows the open chat.
import { chatList, type ChatListData } from "@hackbuild/ai-views";
import { mountChatList } from "@hackbuild/ai-views/elements";

const ago = (min: number) => Date.now() - min * 60_000;
const t = (role: "user" | "assistant", text: string, id: number) => ({ id, role, text, think: "", at: 0, done: true });
const SAVED: ChatListData = {
  format: "hackbuild-chats",
  version: 1,
  chats: [
    { id: "a", title: "robot arm plan", updated: ago(5), turns: [t("user", "plan a robot arm build", 1), t("assistant", "three servos, a printed base and two links.", 2)] },
    { id: "b", title: "relief map questions", updated: ago(60 * 26), turns: [t("user", "what is a relief map?", 1)] },
    { id: "c", title: "solder fumes", updated: ago(60 * 24 * 9), turns: [t("user", "do i need a fume fan?", 1)] },
  ],
};

export default function mount(host: HTMLElement) {
  const list = chatList();
  list.restore(SAVED, { replace: true });
  const view = mountChatList(host, list, { label: "chats" });
  return { dispose: () => view.dispose() };
}
