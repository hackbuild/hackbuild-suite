// mask verbs: undo, redo and zoom for a studio, in a row over the
// studio it drives.
import { mountMaskStudio, mountMaskVerbs } from "@hackbuild/ai-views/elements";
import { DOG as PHOTO } from "../../samples"; // a cc0 photo; any picture URL works


export default function mount(host: HTMLElement) {
  // the verb row over the studio
  host.innerHTML = `<div style="display:flex;flex-direction:column;gap:8px;height:100%"><div role="toolbar" aria-label="mask verbs"></div><div data-studio style="flex:1;min-height:0;display:flex;flex-direction:column"></div></div>`;
  const studio = mountMaskStudio(host.querySelector<HTMLElement>("[data-studio]")!);
  const verbs = mountMaskVerbs(host.querySelector<HTMLElement>("[role=toolbar]")!, studio);
  void studio.setImage(PHOTO);
  return { dispose: () => (verbs.dispose(), studio.dispose(), host.replaceChildren()) };
}
