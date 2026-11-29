// transcribe queue: the files of a queue, each with its state and a bar
// while it runs. A press selects the file the transcript shows. Three
// files run here through a written transcriber (no model).
import { transcribeQueue, type Transcriber } from "@hackbuild/ai-views";
import { mountTranscribeQueue } from "@hackbuild/ai-views/elements";

const written: Transcriber = async (_file, ctx) => {
  for (let f = 0.2; f <= 1; f += 0.2) {
    await new Promise((r) => setTimeout(r, 200));
    ctx.onProgress(f);
  }
  return { duration: 4, segments: [{ start: 0, end: 4, text: "a written line." }] };
};

export default function mount(host: HTMLElement) {
  const queue = transcribeQueue({ run: written });
  queue.add(["standup.wav", "interview.m4a", "walkthrough.mp4"].map((name) => new File([new Uint8Array(64)], name)));
  const view = mountTranscribeQueue(host, queue);
  return { dispose: () => (queue.stop(), view.dispose()) };
}
