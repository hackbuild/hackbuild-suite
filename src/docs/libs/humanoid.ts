// humanoid: a robot in MuJoCo, Google DeepMind's physics engine, running in
// the page. `Humanoid.open` builds the robot from its MJCF files, `step`
// runs the physics and `moveTo` eases joints through the robot's own
// actuators; `HumanoidView` draws it with three.js. The Unitree G1 holds the
// targets it is given but does not balance, so a shove topples it. Tick the
// policy to load NVIDIA's GEAR-SONIC weights: `Sonic` drives the deploy G1
// 50 times a second and it steps to catch a shove; `play` gives it a moving
// reference, a squat or a wave. `BodyFollow` puts a person on it: the dog
// simulator's person stands beside the robot and turns each bone as the
// robot's matching body turns. `PoseToRobot` reads the other way: press dance
// and the person plays his dance clip while the robot dances along. Nothing loads until you press; MuJoCo, the
// robot and the weights come from their own hosts at run time, each with its
// licence.
import { load as loadRig } from "@hackbuild/avatar";
import { loadAvatar, type Avatar } from "@hackbuild/avatar/three";
import { G1, Humanoid, MUJOCO_LICENCE, fetchModel, loadMujoco } from "@hackbuild/humanoid";
import { G1_SONIC, SONIC_JOINTS, Sonic, motionFromFrames, squat, wave, type SonicDriver } from "@hackbuild/humanoid/sonic";
import { BodyFollow, HumanoidView, PoseToRobot } from "@hackbuild/humanoid/three";
import * as THREE from "three";

const PERSON = "https://hackbuild.github.io/dog-simulator/assets/human.glb";
const CLIPS = "https://hackbuild.github.io/dog-simulator/assets/anims.json";

/** One of the person's clips from the dog simulator: per frame a local rotation for each bone role (int16 over 32767, base64). */
async function personClip(name: string, who: Avatar) {
  const pack = (await (await fetch(CLIPS)).json()) as { fps: number; roles: string[]; clips: Record<string, { n: number; dur: number; q: string }> };
  const q = new Int16Array(Uint8Array.from(atob(pack.clips[name]!.q), (c) => c.charCodeAt(0)).buffer);
  // the pack names sides last (upperArmL), the avatar first (leftUpperArm)
  const bones = pack.roles.map((r) => who.bones[(/[LR]$/.test(r) ? `${r.endsWith("L") ? "left" : "right"}${r[0]!.toUpperCase()}${r.slice(1, -1)}` : r) as keyof Avatar["bones"]] ?? null);
  const rest = bones.map((b) => b?.quaternion.clone());
  const { n, dur } = pack.clips[name]!, fps = pack.fps;
  // sampled at both ends: frame n - 1 repeats frame 0, so the loop lasts dur
  const at = (t: number) => {
    const f = Math.min(n - 1, Math.floor((t % dur) * fps));
    bones.forEach((b, r) => b?.quaternion.fromArray([0, 1, 2, 3].map((i) => q[(f * bones.length + r) * 4 + i]! / 32767)).normalize());
  };
  return { n, fps, at, restore: () => bones.forEach((b, r) => b?.quaternion.copy(rest[r]!)) };
}

/** A test passes offline so the button fetches nothing. A page passes nothing. */
export interface Hooks {
  offline?: boolean;
}

type Targets = Record<string, number>;
// each crouch is one measured to hold: the policy balances the deeper one
const CROUCH: Targets = { left_hip_pitch_joint: -0.6, right_hip_pitch_joint: -0.6, left_knee_joint: 1.2, right_knee_joint: 1.2, left_ankle_pitch_joint: -0.6, right_ankle_pitch_joint: -0.6 };
const CROUCH_POLICY: Targets = { left_hip_pitch_joint: -0.7, right_hip_pitch_joint: -0.7, left_knee_joint: 1.3, right_knee_joint: 1.3, left_ankle_pitch_joint: -0.6, right_ankle_pitch_joint: -0.6 };
const ARM: Targets = { right_shoulder_pitch_joint: -1.6, right_elbow_joint: 0.3 };
/** A full pose for the policy: the named joints over a base, in the model's joint order. */
const over = (base: readonly number[], t: Targets) => base.map((v, j) => t[G1.joints[j]!] ?? v);

export default async function mount(host: HTMLElement, hooks: Hooks = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(devicePixelRatio);
  renderer.domElement.style.cssText = "display:block;width:100%;aspect-ratio:16/10";
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#efe9db");
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8f877a, 2.2), new THREE.DirectionalLight(0xffffff, 1.4).translateX(2).translateY(4).translateZ(3));
  const floor = new THREE.Mesh(new THREE.CircleGeometry(3, 48), new THREE.MeshStandardMaterial({ color: "#d9d0bd" }));
  scene.add(floor.rotateX(-Math.PI / 2));
  const camera = new THREE.PerspectiveCamera(30, 16 / 10, 0.05, 50);
  camera.position.set(-2.8, 1.3, 3.4); // three quarters, so a crouch shows
  camera.lookAt(0.45, 0.75, 0);
  const row = document.createElement("p");
  row.innerHTML = `<button type="button" class="hb-btn hb-btn-go">load the g1 and a person, 23 mb</button> <label class="hb-check"><input type="checkbox"> with its balance policy, 115 mb in all</label>`;
  const acts = document.createElement("p");
  acts.hidden = true;
  acts.innerHTML = ["stand", "crouch", "raise an arm", "shove it", "squat", "wave", "dance"].map((a) => `<button type="button" class="hb-btn">${a}</button>`).join(" ");
  const [out, line] = [document.createElement("p"), document.createElement("p")];
  out.className = line.className = "hb-hint";
  line.textContent = "nothing loads until you press. it all stays in this tab.";
  host.append(renderer.domElement, row, acts, out, line);
  const [go, policy] = [row.querySelector("button")!, row.querySelector("input")!];
  const [stand, crouch, arm, shove, squatting, waving, dancing] = [...acts.querySelectorAll("button")];

  let robot: Humanoid | null = null;
  let view: HumanoidView | null = null;
  let sonic: Sonic | null = null;
  let driver: SonicDriver | null = null;
  let person: Avatar | null = null;
  let follow: BodyFollow | null = null;
  let reader: PoseToRobot | null = null;
  let dance: Awaited<ReturnType<typeof personClip>> | null = null;
  let dancingNow = false;
  let gone = false;
  let halted = false; // the policy threw: the last frame holds

  // a load the page outlives stops at its next step and frees what it made
  const GONE = new Error("gone");
  const live = <T>(v: T) => {
    if (gone) throw GONE;
    return v;
  };
  go.addEventListener("click", async () => {
    if (hooks.offline) return void (line.textContent = "offline here: nothing loads.");
    go.disabled = policy.disabled = true;
    const model = policy.checked ? G1_SONIC : G1;
    let sim: Humanoid | null = null;
    let next: Sonic | null = null;
    // the person loads alongside; if it fails the robot runs alone
    const arrival = loadRig() // the bone mapper's wasm, inlined
      .then(() => loadAvatar(PERSON, { name: "human.glb" }))
      .catch((e: unknown) => (e instanceof Error ? e : new Error(String(e))));
    try {
      line.textContent = "loading mujoco from jsdelivr.";
      const mj = live(await loadMujoco());
      const onFile = (_: string, done: number, of: number) => (line.textContent = `loading the g1 from github: ${done} of ${of} files.`);
      sim = Humanoid.open(mj, live(await fetchModel(model.url, { assetBase: policy.checked ? G1_SONIC.assetBase : undefined, onFile })));
      const credits = [MUJOCO_LICENCE, model.licence];
      if (policy.checked) {
        next = live(await Sonic.load({ onLicence: (l) => credits.push(l), onProgress: (n, of) => (line.textContent = `loading the policy from hugging face: ${Math.round(n / 1e6)} of ${Math.round(of / 1e6)} mb.`) }));
        driver = next.drive(sim);
      } else sim.reset(G1.keyframe);
      [robot, sonic] = [sim, next];
      // a moving reference needs the policy to balance it
      squatting!.hidden = waving!.hidden = !next;
      dancing!.hidden = true; // until the person is here
      view = new HumanoidView(sim);
      scene.add(view.root);
      row.hidden = true;
      acts.hidden = false;
      line.textContent = credits.join(" ");
    } catch (err) {
      sim?.dispose();
      void next?.dispose();
      void arrival.then((who) => who instanceof Error || who.dispose());
      if (err === GONE) return;
      line.textContent = `it did not load: ${err instanceof Error ? err.message : String(err)}`;
      go.disabled = policy.disabled = false;
      return;
    }
    const who = await arrival;
    if (who instanceof Error) return void (line.textContent += ` the person did not load: ${who.message}`);
    if (gone) return who.dispose();
    person = who;
    who.root.position.x = 0.9; // beside the robot, both facing the camera
    scene.add(who.root);
    reader = new PoseToRobot(robot!, who); // made with the person at rest, before the follower poses him
    follow = new BodyFollow(robot!, who);
    dancing!.hidden = !driver;
  });
  // on its actuators a pose eases in over 0.8 s, since a sudden jump in targets can topple it
  stand!.addEventListener("click", () => {
    if (!driver) return robot?.reset(G1.keyframe);
    driver.reference = SONIC_JOINTS.defaults.slice();
    if ((robot?.pose("pelvis")?.pos[2] ?? 1) < 0.4) driver.reset(); // fallen: back on its feet
  });
  crouch!.addEventListener("click", () => (driver ? (driver.reference = over(SONIC_JOINTS.defaults, CROUCH_POLICY)) : robot?.moveTo(CROUCH, 0.8)));
  arm!.addEventListener("click", () => (driver ? (driver.reference = over(driver.reference, ARM)) : robot?.moveTo(ARM, 0.8)));
  shove!.addEventListener("click", () => robot?.push(driver ? 1 : 0.6, 0));
  // moving references: the encoder reads each motion's next second; setting a pose ends one
  squatting!.addEventListener("click", () => driver?.play(squat()));
  waving!.addEventListener("click", () => driver?.play(wave()));
  // a clip of the person, read as the robot's angles frame by frame and played as a moving reference
  let presses = 0; // a press while the clips load wins over the dance
  dancing!.addEventListener("click", async () => {
    if (!driver || !person || !reader || !follow) return;
    const at = presses;
    try {
      dance ??= await personClip("Dance_Loop", person);
    } catch (err) {
      return void (line.textContent += ` the clips did not load: ${err instanceof Error ? err.message : String(err)}`);
    }
    if (presses !== at || gone) return;
    follow.reset(); // the clip poses the person from his own rest
    const frames = Array.from({ length: dance.n }, (_, f) => (dance!.at(f / dance!.fps), reader!.read()));
    driver.play(motionFromFrames(frames, dance.fps));
    dancingNow = true;
  });
  // any other control but a shove ends the dance, and the person follows the robot again
  acts.addEventListener("click", (e) => {
    if (!(e.target instanceof HTMLButtonElement) || e.target === dancing || e.target === shove) return;
    presses++;
    if (!dancingNow) return;
    dancingNow = false;
    dance?.restore();
    follow?.reset();
  }, true);
  // dancing, the person shows the clip and the robot follows him; otherwise he follows the robot
  const posePerson = () => (dancingNow && dance && driver ? dance.at(driver.motionTime) : follow?.update());

  let last = performance.now();
  let fps = 60;
  renderer.setAnimationLoop((now) => {
    const real = Math.max(now - last, 1) / 1000;
    last = now;
    fps += (1 / real - fps) * 0.05;
    const dt = Math.min(0.05, real); // a stalled tab does not jump the physics
    const w = renderer.domElement.clientWidth;
    // three sizes the buffer to floor(width x ratio); the ratio follows zoom
    if (w && renderer.domElement.width !== Math.floor(w * devicePixelRatio)) (renderer.setPixelRatio(devicePixelRatio), renderer.setSize(w, w / 1.6, false));
    if (robot && view && !halted) {
      if (driver) {
        const d = driver;
        d.advance(dt).then(
          () => (view?.update(), posePerson(), person?.update(dt)),
          (err) => {
            if (driver !== d) return;
            halted = true;
            line.textContent = `the policy stopped: ${err instanceof Error ? err.message : String(err)}`;
          },
        );
      } else (robot.step(dt), view.update(), posePerson(), person?.update(dt));
      out.textContent = `pelvis ${robot.pose("pelvis")!.pos[2].toFixed(2)} m above the floor, ${Math.round(fps)} fps (measured)`;
    }
    renderer.render(scene, camera);
  });
  return {
    dispose() {
      gone = true;
      renderer.setAnimationLoop(null);
      view?.dispose();
      robot?.dispose();
      void sonic?.dispose();
      person?.dispose();
      renderer.dispose();
      host.replaceChildren();
    },
  };
}
