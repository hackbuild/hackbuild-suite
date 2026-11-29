// yard: the dog simulator as one view. The dog, his person, their clips
// and his voice are plain files on the dog simulator site; the physics
// core loads on its own. It brings its own stage and rack, so the still
// stands in until you press play.
import { mountYard, type YardHandle } from "@hackbuild/agents-views/yard";

// a still of the yard, served beside the page; any picture works
const STILL = "samples/yard.jpg";

const SITE = "https://hackbuild.github.io/dog-simulator/assets/";

export default function mount(host: HTMLElement) {
  host.innerHTML = `<div style="position:relative;height:100%"><img src="${STILL}" alt="a dog and his person in a low poly yard" style="width:100%;height:100%;object-fit:cover;display:block"><button type="button" class="hb-btn hb-btn-go" style="position:absolute;left:12px;bottom:12px">play the yard</button></div>`;
  let yard: YardHandle | null = null;
  let gone = false;
  host.querySelector("button")!.addEventListener("click", async () => {
    const box = host.firstElementChild as HTMLElement;
    box.replaceChildren();
    const h = await mountYard(box, {
      physics: () => import(/* @vite-ignore */ `${SITE}rapier.mjs`),
      dog: "https://hackbuild.github.io/dog-simulator/assets/dog.glb",
      human: "https://hackbuild.github.io/dog-simulator/assets/human.glb",
      anims: "https://hackbuild.github.io/dog-simulator/assets/anims.json",
      voice: "https://hackbuild.github.io/dog-simulator/assets/voice.wav",
      params: "",
      // straight into the yard; the setup panel (models, mic, camera) stays behind its own button
      setup: false,
    });
    if (gone) h.dispose();
    else yard = h;
  });
  return { dispose: () => ((gone = true), yard?.dispose(), host.replaceChildren()) };
}
