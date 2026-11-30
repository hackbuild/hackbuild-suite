// yard: the dog simulator as one view. The dog, his person, their clips
// and his voice are plain files on the dog simulator site; the physics
// core loads on its own. It is a whole app, so it plays on a page of its
// own: this page shows its still and the code a page runs to mount it.
import { mountYard, type YardHandle } from "@hackbuild/agents-views/yard";

// a still of the yard, served beside the page; any picture works
const STILL = "samples/yard.jpg";

const SITE = "https://hackbuild.github.io/dog-simulator/assets/";

/** What a page of its own runs: the yard fills `box`, straight into play. */
export function playYard(box: HTMLElement): Promise<YardHandle> {
  return mountYard(box, {
    physics: () => import(/* @vite-ignore */ `${SITE}rapier.mjs`),
    dog: "https://hackbuild.github.io/dog-simulator/assets/dog.glb",
    human: "https://hackbuild.github.io/dog-simulator/assets/human.glb",
    anims: "https://hackbuild.github.io/dog-simulator/assets/anims.json",
    voice: "https://hackbuild.github.io/dog-simulator/assets/voice.wav",
    params: "",
    // straight into the yard; the setup panel (models, mic, camera) stays behind its own button
    setup: false,
  });
}

export default function mount(host: HTMLElement) {
  host.innerHTML = `<a href="#/apps/yard" style="position:relative;display:block;height:100%"><img src="${STILL}" alt="a dog and his person in a low poly yard" style="width:100%;height:100%;object-fit:cover;display:block"><span class="hb-btn hb-btn-go" style="position:absolute;left:12px;bottom:12px">play the yard on its own page</span></a>`;
  return { dispose: () => host.replaceChildren() };
}
