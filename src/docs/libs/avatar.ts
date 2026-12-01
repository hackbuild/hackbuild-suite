// avatar: load a vrm, glb, gltf or fbx, map its bones to the shared
// humanoid rig, fix its materials and report what it found. Here the
// person from the dog simulator loads on a plain three.js stage; pick
// your own file to load that instead. The report lists format, dialect,
// mapped bones and warnings.
import { load } from "@hackbuild/avatar";
import { loadAvatar, type Avatar } from "@hackbuild/avatar/three";
import * as THREE from "three";

const BODY = "https://hackbuild.github.io/dog-simulator/assets/human.glb";

/** A test passes offline to load nothing until a file is picked. A page passes nothing. */
export interface Hooks {
  offline?: boolean;
}

export default async function mount(host: HTMLElement, hooks: Hooks = {}) {
  await load(); // the rig wasm that maps bone names
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(devicePixelRatio);
  renderer.domElement.style.cssText = "display:block;width:100%;aspect-ratio:16/10";
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#efe9db");
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8f877a, 2.6));
  const camera = new THREE.PerspectiveCamera(30, 16 / 10, 0.05, 50);
  camera.position.set(0, 1.1, 4.2);
  camera.lookAt(0, 0.9, 0);
  const row = document.createElement("p");
  row.innerHTML = `<label class="hb-btn">pick a body file<input type="file" accept=".vrm,.glb,.gltf,.fbx" hidden></label> <span class="hb-hint">loading</span>`;
  host.append(renderer.domElement, row);
  const line = row.querySelector("span")!;
  let avatar: Avatar | null = null;
  const show = async (src: string | File, name: string) => {
    line.textContent = `reading ${name}`;
    try {
      const next = await loadAvatar(src, { name });
      if (avatar) scene.remove(avatar.root);
      avatar = next;
      scene.add(avatar.root);
      const bones = Object.keys(avatar.bones).length;
      line.textContent = `${avatar.format}, ${avatar.dialect}, ${bones} bones mapped${avatar.warnings.length ? `, ${avatar.warnings.length} ${avatar.warnings.length === 1 ? "warning" : "warnings"}: ${avatar.warnings[0]}` : ", no warnings"}`;
    } catch (err) {
      line.textContent = `it did not load: ${err instanceof Error ? err.message : String(err)}`;
    }
  };
  row.querySelector("input")!.addEventListener("change", (e) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (file) void show(file, file.name);
  });
  if (hooks.offline) line.textContent = "pick a body file to load it.";
  else void show(BODY, "human.glb");
  let t = 0;
  renderer.setAnimationLoop(() => {
    t += 1 / 60;
    if (avatar) {
      avatar.root.rotation.y = Math.sin(t / 2) * 0.6;
      avatar.update?.(1 / 60);
    }
    const w = renderer.domElement.clientWidth;
    if (w && renderer.domElement.width !== Math.floor(w * devicePixelRatio)) (renderer.setPixelRatio(devicePixelRatio), renderer.setSize(w, w / 1.6, false));
    renderer.render(scene, camera);
  });
  return { dispose: () => (renderer.setAnimationLoop(null), renderer.dispose(), host.replaceChildren()) };
}
