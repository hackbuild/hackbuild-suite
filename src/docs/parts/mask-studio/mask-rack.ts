// mask rack: one panel of a studio for the rack: found objects, the mask
// (invert, grow, shrink, smooth), saved masks, or export. Here the mask
// panel, under the studio.
import { mountMaskRack, mountMaskStudio } from "@hackbuild/ai-views/elements";

const PHOTO = new URL("../../../../examples/samples/dog.jpg", import.meta.url).href;

export default function mount(host: HTMLElement) {
  // the studio, and the mask panel under it
  host.innerHTML = `<div style="display:flex;flex-direction:column;gap:12px;height:100%"><div data-studio style="flex:1;min-height:0;display:flex;flex-direction:column"></div><aside aria-label="mask"></aside></div>`;
  const studio = mountMaskStudio(host.querySelector<HTMLElement>("[data-studio]")!);
  const rack = mountMaskRack(host.querySelector<HTMLElement>("aside")!, studio, "mask", { name: "dog" });
  void studio.setImage(PHOTO);
  return { dispose: () => (rack.dispose(), studio.dispose(), host.replaceChildren()) };
}
