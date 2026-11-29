// mask studio: cut things out of a picture. With no model the brush,
// wand, lasso and shapes work by hand; give it models (a click segment and
// a segment everything) and pointing at a thing cuts it out.
import { mountMaskStudio } from "@hackbuild/ai-views/elements";

// a cc0 photo (examples/samples/CREDITS.md)
const PHOTO = new URL("../../../../examples/samples/dog.jpg", import.meta.url).href;

export default function mount(host: HTMLElement) {
  const studio = mountMaskStudio(host, { name: "dog", title: "drop a picture", note: "or use the one loaded here" });
  void studio.setImage(PHOTO);
  return { dispose: () => studio.dispose() };
}
