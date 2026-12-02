// Clips that pose the humanoid page's person, so PoseToRobot can read them for the robot: the
// dog simulator's own clips (anims.json), or a bvh or vrma file you pick, retargeted onto the
// person through @hackbuild/retarget's humanoid interchange. Each clip plays in place, as the
// robot does: a file's hip travel along the floor is dropped and its rise and fall kept; the
// pack's clips turn bones only.
import { load as loadRetarget, parseBvh, restForRetarget, RetargetRig, type HumanoidMotion } from "@hackbuild/retarget";
import { poseFrame, readVrma, skeletonFromObject3D, type SceneSkeleton } from "@hackbuild/retarget/three";
import type { Avatar } from "@hackbuild/avatar/three";

/**
 * A clip on the person. `n` frames loop, a last frame that repeats the first already dropped, so
 * frames read by `pose(f)` for f below `n` and played by `motionFromFrames` at `fps` loop in step
 * with `at(t)`, which poses the frame for `t` seconds. `restore()` puts the bones back.
 */
export interface BodyClip {
  name: string;
  n: number;
  fps: number;
  pose(f: number): void;
  at(t: number): void;
  restore(): void;
}

/** The frame for `t` seconds of a loop of `n` frames at `fps`. */
export const frameAt = (t: number, n: number, fps: number) => Math.min(n - 1, Math.floor(((Math.max(0, t) * fps) % n) + 1e-9));

/** Frames to loop: all but a last one that repeats the first (`same` compares two frames). */
export function loopFrames(frames: number, same: (a: number, b: number) => boolean) {
  return frames > 1 && same(0, frames - 1) ? frames - 1 : frames;
}

interface Pack {
  fps: number;
  roles: string[];
  clips: Record<string, { n: number; dur: number; q: string }>;
}

/**
 * The person's clips that the policy keeps standing, measured in node (research probe clip-to-g1):
 * both crouches and the kneel topple the G1, so they are left out.
 */
export const PERSON_CLIPS = [
  "Dance_Loop", "Walk_Formal_Loop", "Walk_Loop", "Jog_Fwd_Loop", "Sprint_Loop", "Idle_Loop", "Idle_Talking_Loop",
  "PickUp_Table", "Interact", "Sitting_Enter", "Sitting_Idle_Loop", "Sitting_Talking_Loop", "Sitting_Exit",
] as const;

/** A clip name as a label: "Walk_Formal_Loop" reads "walk formal". */
export const clipLabel = (name: string) => name.replace(/_Loop$/, "").replace(/_Fwd/, "").replace(/_/g, " ").toLowerCase();

/** Reads the dog simulator's clip pack once per url. */
export function personPack(url: string) {
  let pack: Promise<Pack> | null = null;
  return (name: string, who: Avatar): Promise<BodyClip> =>
    (pack ??= fetch(url).then((r) => {
      if (!r.ok) throw new Error(`the clips answered ${r.status}`);
      return r.json() as Promise<Pack>;
    })).then(
      (p) => packClip(p, name, who),
      (err: unknown) => {
        pack = null; // a later press tries again
        throw err;
      },
    );
}

/** One clip of the pack: per frame a local rotation for each bone role (int16 over 32767, base64). */
function packClip(pack: Pack, name: string, who: Avatar): BodyClip {
  const c = pack.clips[name];
  if (!c) throw new Error(`the pack has no clip named ${name}`);
  const q = new Int16Array(Uint8Array.from(atob(c.q), (ch) => ch.charCodeAt(0)).buffer);
  // the pack names sides last (upperArmL), the avatar first (leftUpperArm)
  const bones = pack.roles.map((r) => who.bones[(/[LR]$/.test(r) ? `${r.endsWith("L") ? "left" : "right"}${r[0]!.toUpperCase()}${r.slice(1, -1)}` : r) as keyof Avatar["bones"]] ?? null);
  const rest = bones.map((b) => b?.quaternion.clone());
  const fps = pack.fps;
  const per = bones.length * 4;
  const n = loopFrames(c.n, (a, b) => q.subarray(a * per, a * per + per).every((v, i) => v === q[b * per + i]));
  const pose = (f: number) => bones.forEach((b, r) => b?.quaternion.fromArray([0, 1, 2, 3].map((i) => q[(f * bones.length + r) * 4 + i]! / 32767)).normalize());
  return { name, n, fps, pose, at: (t) => pose(frameAt(t, n, fps)), restore: () => bones.forEach((b, r) => b?.quaternion.copy(rest[r]!)) };
}

/** The person's skeleton for retargeting, read once with the person at rest, as loaded. */
export async function personSkeleton(who: Avatar): Promise<SceneSkeleton> {
  await loadRetarget(); // the retarget core's wasm, inlined
  return skeletonFromObject3D(who.root);
}

/** The hip travel along the floor removed, the height kept: frames x 3 in hip heights, y up. */
export function inPlace(m: HumanoidMotion): HumanoidMotion {
  if (!m.hips) return m;
  const hips = m.hips.slice();
  for (let i = 0; i < hips.length; i += 3) hips[i] = hips[i + 2] = 0;
  return { ...m, hips };
}

/** A bvh or vrma file as a clip on the person; throws with words that name the failure. */
export async function fileClip(file: File, who: SceneSkeleton, fps = 30): Promise<BodyClip> {
  const kind = file.name.toLowerCase().replace(/^.*\./, "");
  let motion: HumanoidMotion;
  if (kind === "bvh") {
    const read = parseBvh(await file.text());
    // the rest to measure by: the file's, a t pose kept in frame 0, or one built from the clip
    const { skeleton, clip } = restForRetarget(read.skeleton, read.clip);
    const rig = new RetargetRig(skeleton);
    try {
      motion = rig.toHumanoid(clip);
    } finally {
      rig.dispose();
    }
  } else if (kind === "vrma") motion = (await readVrma(await file.arrayBuffer(), fps)).motion;
  else throw new Error(`this file is a ${kind === file.name.toLowerCase() ? "file with no extension" : kind}. pick a bvh or a vrma.`);
  if (motion.times.length < 2) throw new Error("this clip holds a single frame. pick one that moves.");
  const onto = new RetargetRig(who.skeleton);
  let clip;
  try {
    clip = onto.bind(inPlace(motion));
  } finally {
    onto.dispose();
  }
  const all = clip.times.length;
  const rate = (all - 1) / (clip.times[all - 1]! || 1);
  const per = who.nodes.length * 4;
  const n = loopFrames(all, (a, b) => clip.rotations.subarray(a * per, a * per + per).every((v, i) => Math.abs(v - clip.rotations[b * per + i]!) < 1e-6));
  const rest = who.nodes.map((o) => [o.quaternion.clone(), o.position.clone()] as const);
  const pose = (f: number) => poseFrame(clip, who, f);
  return {
    name: file.name.replace(/\.[^.]+$/, ""),
    n,
    fps: rate,
    pose,
    at: (t) => pose(frameAt(t, n, rate)),
    restore: () => who.nodes.forEach((o, i) => (o.quaternion.copy(rest[i]![0]), o.position.copy(rest[i]![1]))),
  };
}
