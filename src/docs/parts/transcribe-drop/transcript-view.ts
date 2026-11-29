// transcript view: the selected file's lines with their times. A press
// on a line edits it, and each edit is one undo step on the queue.
import { transcribeQueue, type Transcriber } from "@hackbuild/ai-views";
import { mountTranscriptView } from "@hackbuild/ai-views/elements";

const written: Transcriber = async () => ({
  duration: 8,
  segments: [
    { start: 0, end: 2.5, text: "morning, quick standup." },
    { start: 2.5, end: 5.2, text: "the arm prints finished overnight." },
    { start: 5.2, end: 8, text: "wiring it this afternoon." },
  ],
});

export default function mount(host: HTMLElement) {
  const queue = transcribeQueue({ run: written });
  queue.add([new File([new Uint8Array(64)], "standup.wav")]);
  const view = mountTranscriptView(host, queue);
  return { dispose: () => view.dispose() };
}
