// frame view: a picture with boxes, landmarks and a caption drawn on it,
// scaled with the picture at any size. The boxes here are written by hand
// in image pixels; a detector's results go in the same way.
import { mountFrameView } from "@hackbuild/ai-views/elements";

// a cc0 photo (examples/samples/CREDITS.md)
const PHOTO = new URL("../../../../examples/samples/cat.jpg", import.meta.url).href;

export default function mount(host: HTMLElement) {
  const view = mountFrameView(host, { empty: "no frame yet." });
  void view.setSource(PHOTO).then(() =>
    view.setResults({
      boxes: [{ label: "cat", score: 0.93, x: 208, y: 268, w: 326, h: 308 }],
      caption: "a cat resting beside a stone post",
      tag: "1 found, written by hand",
    }),
  );
  return { dispose: () => view.dispose() };
}
