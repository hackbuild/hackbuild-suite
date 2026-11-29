// avatar drop: drop a vrm, glb or fbx with its textures and the card
// shows a still, its size and whether its rig fits. Pressing the card
// emits use, for a stage to wear it. Here the try button reads the
// person from the dog simulator, as a drop would.
import { avatarDrop } from "@hackbuild/motion-views/vanilla";

const BODY = "https://hackbuild.github.io/dog-simulator/assets/human.glb";

/** A test passes offline to leave out the try button and fetch nothing. A page passes nothing. */
export interface Hooks {
  offline?: boolean;
}

export default function mount(host: HTMLElement, hooks: Hooks = {}) {
  const zone = document.createElement("div");
  const out = document.createElement("p");
  out.className = "hb-hint";
  out.textContent = "drop a body, or try one.";
  host.append(zone, out);
  const drop = avatarDrop(zone, { label: "pick a file" });
  const off = drop.on((e) => {
    if (e.type === "checked") out.textContent = "press the card to use it.";
    if (e.type === "use") out.textContent = `use ${e.files[0]?.name ?? "the body"}: a stage would wear it now.`;
    if (e.type === "failed") out.textContent = e.message;
  });
  if (!hooks.offline) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "hb-btn";
    btn.textContent = "try the person";
    btn.addEventListener("click", async () => {
      out.textContent = "reading human.glb";
      const blob = await (await fetch(BODY)).blob();
      await drop.take([new File([blob], "human.glb")]);
    });
    host.append(btn);
  }
  return { dispose: () => (off(), drop.dispose(), host.replaceChildren()) };
}
