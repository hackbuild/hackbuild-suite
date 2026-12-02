// humanoid: a robot in MuJoCo, Google DeepMind's physics engine, running in
// the page. `Humanoid.open` builds the robot from its MJCF files, `step`
// runs the physics and `moveTo` eases joints through the robot's own
// actuators; `HumanoidView` draws it with three.js. The Unitree G1 holds the
// targets it is given but does not balance, so a shove topples it. Tick the
// policy to load NVIDIA's GEAR-SONIC weights: `Sonic` drives the deploy G1
// 50 times a second and it steps to catch a shove; `play` gives it a moving
// reference, a squat or a wave. Knocked down, `getUp` lifts it back to its
// feet with a spring on the pelvis that lets go after 2.5 s. `BodyFollow` puts a person on it: the dog
// simulator's person stands beside the robot and turns each bone as the
// robot's matching body turns. `PoseToRobot` reads the other way: pick one of
// the person's clips, or a bvh or vrma file of your own (retargeted onto him by
// @hackbuild/retarget, see ./humanoid/clips.ts), and the robot plays it along
// with him. Nothing loads until you press; MuJoCo, the
// robot and the weights come from their own hosts at run time, each with its
// licence.
import { load as loadRig } from "@hackbuild/avatar";
import { loadAvatar, type Avatar } from "@hackbuild/avatar/three";
import { G1, Humanoid, MUJOCO_LICENCE, fetchModel, loadMujoco } from "@hackbuild/humanoid";
import { G1_SONIC, SONIC_JOINTS, Sonic, motionFromFrames, squat, wave, type SonicDriver } from "@hackbuild/humanoid/sonic";
import { BodyFollow, HumanoidView, PoseToRobot } from "@hackbuild/humanoid/three";
import type { SceneSkeleton } from "@hackbuild/retarget/three";
import * as THREE from "three";
import { PERSON_CLIPS, clipLabel, fileClip, personPack, personSkeleton, type BodyClip } from "./humanoid/clips.ts";

const PERSON = "https://hackbuild.github.io/dog-simulator/assets/human.glb";
const CLIPS = "https://hackbuild.github.io/dog-simulator/assets/anims.json";

/** A test passes offline so the button fetches nothing. A page passes nothing. */
export interface Hooks {
  offline?: boolean;
}

type Targets = Record<string, number>;
// each crouch is one measured to hold: the policy balances the deeper one
const CROUCH: Targets = { left_hip_pitch_joint: -0.6, right_hip_pitch_joint: -0.6, left_knee_joint: 1.2, right_knee_joint: 1.2, left_ankle_pitch_joint: -0.6, right_ankle_pitch_joint: -0.6 };
const CROUCH_POLICY: Targets = { left_hip_pitch_joint: -0.7, right_hip_pitch_joint: -0.7, left_knee_joint: 1.3, right_knee_joint: 1.3, left_ankle_pitch_joint: -0.6, right_ankle_pitch_joint: -0.6 };
// on its actuators alone the robot cannot balance a moving leg, so a motion moves its arms only
const ARMS = G1.joints.filter((j) => /shoulder|elbow|wrist/.test(j));
const armsOf = (m: (t: number) => number[]) => (t: number) => ARMS.map((j) => m(t)[G1.joints.indexOf(j)]!);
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
  // three quarters, so a crouch shows; it keeps the pair in frame as the robot steps about, since
  // the policy takes no command to come back to where it began
  const FROM = new THREE.Vector3(-3.25, 0.55, 3.4);
  const look = new THREE.Vector3(0.45, 0.75, 0);
  const aim = new THREE.Vector3();
  const spot = new THREE.Vector3();
  // the pelvis in the scene, through the view's matrices even before its first frame is drawn
  const pelvisAt = (v: THREE.Vector3) => view!.worldOf("pelvis", v);
  const frame = (dt: number) => {
    if (view && robot && !robot.disposed) {
      pelvisAt(spot);
      aim.set(spot.x, 0.75, spot.z);
      if (person?.bones.hips) aim.lerp(person.bones.hips.getWorldPosition(spot).setY(0.75), 0.5);
      else aim.x += 0.45;
      look.lerp(aim, 1 - Math.exp(-dt * 1.5));
    }
    floor.position.set(look.x, 0, look.z); // the floor goes where they go
    camera.position.copy(look).add(FROM);
    camera.lookAt(look);
  };
  const row = document.createElement("p");
  row.innerHTML = `<button type="button" class="hb-btn hb-btn-go">load the g1 and a person, 23 mb</button> <label class="hb-check"><input type="checkbox"> with its balance policy, 115 mb in all</label>`;
  const acts = document.createElement("p");
  acts.hidden = true;
  acts.innerHTML = ["stand", "crouch", "wave", "squat", "shove it"].map((a) => `<button type="button" class="hb-btn">${a}</button>`).join(" ");
  // a clip of the person, or a file of yours, read as the robot's angles frame by frame and played
  const clips = document.createElement("p");
  clips.hidden = true;
  clips.innerHTML = `<select class="hb-select" aria-label="the person's clip">${PERSON_CLIPS.map((c) => `<option value="${c}">${clipLabel(c)}</option>`).join("")}</select> <button type="button" class="hb-btn">play the clip</button> <label class="hb-btn">or your own bvh or vrma<input type="file" accept=".bvh,.vrma" hidden></label>`;
  const [out, line] = [document.createElement("p"), document.createElement("p")];
  out.className = line.className = "hb-hint";
  line.textContent = "nothing loads until you press. it all stays in this tab.";
  const own = document.createElement("p");
  own.className = "hb-hint";
  own.textContent = "a file you pick stays in this tab. it plays in place.";
  own.hidden = true;
  host.append(renderer.domElement, row, acts, clips, own, out, line);
  const [go, policy] = [row.querySelector("button")!, row.querySelector("input")!];
  const [stand, crouch, waving, squatting, shove] = [...acts.querySelectorAll("button")];
  const [pick, playing, picker] = [clips.querySelector("select")!, clips.querySelector("button")!, clips.querySelector("input")!];

  let robot: Humanoid | null = null;
  let view: HumanoidView | null = null;
  let sonic: Sonic | null = null;
  let driver: SonicDriver | null = null;
  let person: Avatar | null = null;
  let follow: BodyFollow | null = null;
  let reader: PoseToRobot | null = null;
  let skeleton: SceneSkeleton | null = null; // the person at rest, for retargeting files onto him
  const packClip = personPack(CLIPS);
  let clip: BodyClip | null = null; // the clip playing, if one is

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
      squatting!.hidden = !next; // a squat moves the legs: it needs the policy to balance it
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
    // from the robot's starting spot (its pelvis over the origin), not where it stands now: he is
    // kept this far from the robot from here on
    beside.copy(who.bones.hips!.getWorldPosition(hipsAt)).setY(0);
    reader = new PoseToRobot(robot!, who); // made with the person at rest, before the follower poses him
    try {
      skeleton = await personSkeleton(who);
    } catch (err) {
      line.textContent += ` files cannot be read: ${err instanceof Error ? err.message : String(err)}`;
    }
    if (gone) return;
    follow = new BodyFollow(robot!, who);
    clips.hidden = false;
    own.hidden = !skeleton;
    picker.parentElement!.hidden = !skeleton; // the reason is in the line below
  });
  // fallen: back on its feet with a helping hand (getUp); standing: back to the standing pose, eased
  const fallen = () => (robot?.pose("pelvis")?.pos[2] ?? 1) < 0.4;
  const gettingUp = () => (driver ? driver.gettingUp : !!robot?.gettingUp);
  // a get up also cancels a clip still loading
  const getUp = () => (presses++, endClip(), driver ? driver.getUp() : robot?.getUp({ key: G1.keyframe }));
  stand!.addEventListener("click", () => {
    if (fallen()) return getUp();
    if (driver) driver.reference = SONIC_JOINTS.defaults.slice();
    else robot?.moveTo(robot.targetsOf(G1.keyframe), 0.8);
  });
  // on its actuators a pose eases in over 0.8 s, since a sudden jump in targets can topple it
  crouch!.addEventListener("click", () => (driver ? (driver.reference = over(SONIC_JOINTS.defaults, CROUCH_POLICY)) : robot?.moveTo(CROUCH, 0.8)));
  shove!.addEventListener("click", () => robot?.push(driver ? 1 : 0.6, 0));
  // moving references: with the policy the encoder reads each motion's next second; on the
  // actuators alone the motion sets their targets
  waving!.addEventListener("click", () => (driver ? driver.play(wave()) : robot?.play(armsOf(wave()), ARMS)));
  squatting!.addEventListener("click", () => driver?.play(squat()));
  let presses = 0; // a press while a clip loads wins over it
  let clipFrom = 0; // the robot's time when a clip on the actuators began
  async function playClip(make: () => Promise<BodyClip>) {
    if (!robot || !person || !reader || !follow) return;
    const at = ++presses;
    endClip();
    let next: BodyClip;
    try {
      next = await make();
    } catch (err) {
      if (presses === at) out.dataset.note = `the clip did not load: ${err instanceof Error ? err.message : String(err)}`;
      return;
    }
    if (presses !== at || gone || !robot) return;
    // the clip poses the person from his own rest, where the follower last stood him
    const hips = person.bones.hips!, stoodAt = hips.position.clone();
    follow.reset();
    hips.position.copy(stoodAt);
    const frames = Array.from({ length: next.n }, (_, f) => (next.pose(f), reader!.read()));
    const motion = motionFromFrames(frames, next.fps);
    if (driver) {
      driver.play(motion);
      out.dataset.note = `playing ${clipLabel(next.name)}`;
    } else {
      robot.play(armsOf(motion), ARMS);
      clipFrom = robot.time;
      out.dataset.note = `playing ${clipLabel(next.name)}. on its actuators alone it moves its arms; the policy plays it whole`;
    }
    clip = next;
  }
  // the person goes back to following; the robot stops the clip where it got to (a control pressed
  // next sets its own pose)
  function endClip() {
    delete out.dataset.note;
    if (!clip) return;
    clip.restore();
    clip = null;
    follow?.reset();
    if (driver) driver.stop();
    else robot?.moveTo(robot.targetsOf(G1.keyframe), 0.8);
  }
  playing.addEventListener("click", () => playClip(() => packClip(pick.value, person!)));
  picker.addEventListener("change", () => {
    const file = picker.files?.[0];
    picker.value = ""; // the same file again plays again
    if (file && skeleton) void playClip(() => fileClip(file, skeleton!));
  });
  // any control but a shove ends the clip, and the person follows the robot again
  acts.addEventListener("click", (e) => {
    if (!(e.target instanceof HTMLButtonElement) || e.target === shove) return;
    presses++;
    endClip();
  }, true);
  // with a clip, the person shows it and the robot follows him; otherwise he follows the robot
  // the policy steps about under some clips, and the follower scales the robot's travel to the
  // person's size: either way he is kept beside the robot along the floor, where he first stood
  const beside = new THREE.Vector3();
  const hipsAt = new THREE.Vector3();
  const posePerson = () => {
    if (!robot || !person) return;
    if (clip) clip.at(driver ? driver.motionTime : robot.time - clipFrom);
    else follow?.update();
    const gap = pelvisAt(spot).add(beside).sub(person.bones.hips!.getWorldPosition(hipsAt));
    person.root.position.x += gap.x;
    person.root.position.z += gap.z;
  };

  let last = performance.now();
  let fps = 60;
  let down = 0; // seconds the robot has lain fallen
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
        // the driver gets the frame's real time, up to 0.25 s, so what it drops shows in its pace. It
        // adds its default 0.1 s at most: drawing the person costs more here than the policy, and with
        // chrome's cpu 8x slower that ran 0.69 of real time at 10 fps, against 0.54 at 12 fps when it
        // added at most 0.05 s (measured)
        d.advance(Math.min(real, 0.25)).then(
          () => (view?.update(), posePerson(), person?.update(dt)),
          (err) => {
            if (driver !== d) return;
            halted = true;
            line.textContent = `the policy stopped: ${err instanceof Error ? err.message : String(err)}`;
          },
        );
      } else (robot.step(dt), view.update(), posePerson(), person?.update(dt));
      // down for a second: it gets back up by itself
      down = fallen() && !gettingUp() ? down + dt : 0;
      if (down > 1) (getUp(), (down = 0));
      // one long frame (a pause, the first inference) drops time too; under 0.9 is a slow device
      const pace = driver && driver.pace.share < 0.9 ? `, the robot runs at ${driver.pace.share.toFixed(2)} of real time (computed)` : "";
      out.textContent = `pelvis ${robot.pose("pelvis")!.pos[2].toFixed(2)} m above the floor, ${Math.round(fps)} fps (measured)${pace}${gettingUp() ? ", getting back up" : ""}${out.dataset.note ? `. ${out.dataset.note}` : ""}`;
    }
    frame(dt);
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
