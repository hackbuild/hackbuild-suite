// character stage: a body on a lit stage with verbs under it. It idles,
// talks with its mouth on the words, and plays a gesture per verb. Here
// the person from the dog simulator with his own mocap clips; drop any
// vrm, glb or fbx on the stage to swap the body.
import { characterStage } from "@hackbuild/motion-views/vanilla";

// the owner's person model and clips, served by the dog simulator site
const SITE = "https://hackbuild.github.io/dog-simulator/assets/";

/** A test passes offline to keep the stand in body and fetch nothing. A page passes nothing. */
export interface Hooks {
  offline?: boolean;
}

export default function mount(host: HTMLElement, hooks: Hooks = {}) {
  const stage = characterStage(host, {
    name: "him",
    framing: "full",
    hello: "hello. press a verb and i will do it.",
    ...(hooks.offline ? {} : { src: `${SITE}human.glb`, clips: `${SITE}anims.json` }),
  });
  return { dispose: () => stage.dispose() };
}
