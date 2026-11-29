// voice row: a voice from the browser's own speech, its rate and pitch,
// a test button, and a switch to read replies aloud. The browser's voices
// need no download; a chat thread's onReply calls row.say(text).
import { webSpeechEngine } from "@hackbuild/speak";
import { voiceRow } from "@hackbuild/ai-views";
import { mountVoiceRow } from "@hackbuild/ai-views/elements";

export default function mount(host: HTMLElement) {
  const row = voiceRow(webSpeechEngine(), { rate: 1, pitch: 1 });
  const view = mountVoiceRow(host, row, { test: "the arm prints finished overnight." });
  return { dispose: () => view.dispose() };
}
