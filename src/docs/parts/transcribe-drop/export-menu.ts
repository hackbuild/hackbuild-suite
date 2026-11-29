// export menu: the queue's transcripts as text, srt, vtt or json, a copy
// button, all files as one zip, and undo and redo for edits. Saving
// downloads a file; nothing is uploaded.
import { transcribeQueue, type Transcriber } from "@hackbuild/ai-views";
import { mountExportMenu } from "@hackbuild/ai-views/elements";

const written: Transcriber = async () => ({ duration: 3, segments: [{ start: 0, end: 3, text: "a written line to export." }] });

export default function mount(host: HTMLElement) {
  const queue = transcribeQueue({ run: written });
  queue.add([new File([new Uint8Array(64)], "standup.wav")]);
  const view = mountExportMenu(host, queue, { tool: "my transcriber" });
  return { dispose: () => view.dispose() };
}
