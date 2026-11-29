// transcribe drop: drop recordings and the zone becomes the transcript.
// One file, many, or a folder; lines edit in place. The transcriber here
// is written (no model): it waits a moment and returns three lines for
// any file. A page passes one built on @hackbuild/transcribe instead.
import { transcribeQueue, type Transcriber } from "@hackbuild/ai-views";
import { mountTranscribeDrop } from "@hackbuild/ai-views/elements";

const written: Transcriber = async (file, ctx) => {
  for (let f = 0.25; f <= 1; f += 0.25) {
    await new Promise((r) => setTimeout(r, 150));
    ctx.onProgress(f);
  }
  return {
    duration: 9,
    segments: [
      { start: 0, end: 3, text: `this is ${file.name}, read by a written stand in.` },
      { start: 3, end: 6, text: "press a line to fix a word." },
      { start: 6, end: 9, text: "export as text, subtitles or json." },
    ],
  };
};

export default function mount(host: HTMLElement) {
  const queue = transcribeQueue({ run: written });
  const view = mountTranscribeDrop(host, queue, {
    title: "drop recordings here",
    note: "audio or video, one file or many",
    sampleLabel: "try a sample",
    onSample: () => queue.add([new File([new Uint8Array(64)], "standup.wav", { type: "audio/wav" })]),
  });
  return { dispose: () => view.dispose() };
}
