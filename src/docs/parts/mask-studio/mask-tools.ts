// mask tools: the tool rail of a studio: point, brush, eraser, wand,
// lasso, polygon, shapes and flood. It sits by the studio it drives.
import { mountMaskStudio, mountMaskTools } from "@hackbuild/ai-views/elements";

// a cc0 photo served beside the page (samples/CREDITS.md); any picture URL works
const PHOTO = "samples/dog.jpg";

export default function mount(host: HTMLElement) {
  // the rail over the studio
  host.innerHTML = `<div style="display:flex;flex-direction:column;gap:8px;height:100%"><nav aria-label="mask tools"></nav><div data-studio style="flex:1;min-height:0;display:flex;flex-direction:column"></div></div>`;
  const studio = mountMaskStudio(host.querySelector<HTMLElement>("[data-studio]")!);
  const tools = mountMaskTools(host.querySelector<HTMLElement>("nav")!, studio);
  void studio.setImage(PHOTO);
  return { dispose: () => (tools.dispose(), studio.dispose(), host.replaceChildren()) };
}
