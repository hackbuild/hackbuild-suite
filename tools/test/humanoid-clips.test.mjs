// The humanoid page's clips: frames to loop, the frame for a time, the person's pack clips and a
// bvh file on a body, so the person and the robot loop in step.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { load, parseBvh, referenceSkeleton, restForRetarget } from '@hackbuild/retarget'
import { skeletonFromObject3D } from '@hackbuild/retarget/three'
import { fileClip, frameAt, inPlace, loopFrames, personPack } from '../../src/docs/libs/humanoid/clips.ts'
import { walkBvh } from '../../src/retarget/source.ts'

test('a last frame that repeats the first is dropped from the loop', () => {
  assert.equal(loopFrames(5, (a, b) => a === 0 && b === 4), 4)
  assert.equal(loopFrames(5, () => false), 5)
  assert.equal(loopFrames(1, () => true), 1)
})

test('the frame for a time loops over n frames, every index reached once a loop', () => {
  for (const fps of [30, 29.97, 24.5, 60]) {
    const n = 37
    for (let f = 0; f < n; f++) assert.equal(frameAt(f / fps, n, fps), f, `fps ${fps} frame ${f}`)
    assert.equal(frameAt(n / fps, n, fps), 0)
    assert.equal(frameAt(-1, n, fps), 0)
  }
})

test('in place drops the hips along the floor and keeps their height', () => {
  const m = inPlace({ times: Float64Array.of(0, 1), rotations: {}, hips: Float64Array.of(0.1, 0.2, 0.3, 0.4, -0.5, 0.6) })
  assert.deepEqual([...m.hips], [0, 0.2, 0, 0, -0.5, 0])
})

test('a pack clip closed at both ends loops over its frames less the repeat', async () => {
  // 3 frames of one role: turn 0, turn 1, turn 0 again
  const q = (deg) => { const h = (deg * Math.PI) / 360; return [0, Math.round(Math.sin(h) * 32767), 0, Math.round(Math.cos(h) * 32767)] }
  const raw = new Int16Array([...q(0), ...q(40), ...q(0)])
  const b64 = Buffer.from(raw.buffer).toString('base64')
  const was = globalThis.fetch
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ fps: 30, roles: ['hips'], clips: { Turn_Loop: { n: 3, dur: 0.05, q: b64 } } }) })
  try {
    const hips = new THREE.Object3D()
    const clip = await personPack('stub')('Turn_Loop', { bones: { hips } })
    assert.equal(clip.n, 2)
    clip.at(1 / 30)
    assert.ok(Math.abs(hips.quaternion.angleTo(new THREE.Quaternion()) - (40 * Math.PI) / 180) < 1e-3)
    clip.at(2 / 30) // the loop is two frames long, as the robot's
    assert.ok(hips.quaternion.angleTo(new THREE.Quaternion()) < 1e-3)
    clip.restore()
    assert.equal(hips.quaternion.w, 1)
  } finally {
    globalThis.fetch = was
  }
})

test('a bvh on a body: pose(f) and at(f / fps) agree for every frame', async () => {
  await load()
  const ref = referenceSkeleton()
  const root = new THREE.Group()
  const bones = ref.names.map((name, i) => { const b = new THREE.Bone(); b.name = name; b.position.fromArray(ref.restT, i * 3); return b })
  bones.forEach((b, i) => (ref.parents[i] < 0 ? root : bones[ref.parents[i]]).add(b))
  root.updateMatrixWorld(true)
  const scene = skeletonFromObject3D(root)
  const clip = await fileClip(new File([walkBvh(2, 30)], 'walk.bvh'), scene)
  assert.ok(clip.n >= 59 && clip.n <= 61, `frames ${clip.n}`)
  const read = () => bones.map((b) => b.quaternion.toArray().join())
  let moved = 0
  for (let f = 0; f < clip.n; f++) {
    clip.pose(f)
    const a = read()
    clip.at(f / clip.fps)
    assert.deepEqual(read(), a, `frame ${f}`)
    if (bones.some((b) => Math.abs(b.quaternion.w) < 0.999)) moved++
  }
  assert.ok(moved > clip.n / 2)
  clip.restore()
  assert.ok(bones.every((b) => b.quaternion.w === 1))
  await assert.rejects(fileClip(new File(['x'], 'notes.txt'), scene), /txt\. pick a bvh or a vrma/)
})

// a standing body (arms hanging, feet forward) as a file with joint orients baked in, as the Bandai
// Namco sets keep them: every joint's frame turned by a fixed seeded rotation, so the offsets are
// a jumble with no rotations at rest, and the channels carry both the orients and the pose
function bakedBvh(frames = 3) {
  const J = [
    ['Hips', -1, [0, 90, 0]], ['Spine', 0, [0, 10, 0]], ['Chest', 1, [0, 15, 0]], ['Neck', 2, [0, 20, 0]], ['Head', 3, [0, 10, 0]],
    ['LeftShoulder', 2, [5, 15, 0]], ['LeftArm', 5, [12, 0, 0]], ['LeftForeArm', 6, [28, 0, 0]], ['LeftHand', 7, [25, 0, 0]],
    ['RightShoulder', 2, [-5, 15, 0]], ['RightArm', 9, [-12, 0, 0]], ['RightForeArm', 10, [-28, 0, 0]], ['RightHand', 11, [-25, 0, 0]],
    ['LeftUpLeg', 0, [9, 0, 0]], ['LeftLeg', 13, [0, -42, 0]], ['LeftFoot', 14, [0, -42, 0]], ['LeftToeBase', 15, [0, -5, 12]],
    ['RightUpLeg', 0, [-9, 0, 0]], ['RightLeg', 17, [0, -42, 0]], ['RightFoot', 18, [0, -42, 0]], ['RightToeBase', 19, [0, -5, 12]],
  ]
  let seed = 7
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  const orient = J.map(() => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize(), (rnd() * 2 - 1) * 3))
  const pose = { LeftArm: -80, RightArm: 80 } // degrees about z: the arms hang
  const local = (i) => {
    const [name, p] = J[i]
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), ((pose[name] ?? 0) * Math.PI) / 180)
    return (p < 0 ? q : orient[p].clone().invert().multiply(q)).multiply(orient[i])
  }
  const offset = (i) => { const [, p, t] = J[i]; const v = new THREE.Vector3(...t); return p < 0 ? v : v.applyQuaternion(orient[p].clone().invert()) }
  const deg = (q) => { const e = new THREE.Euler().setFromQuaternion(q, 'ZXY'); return [e.z, e.x, e.y].map((r) => ((r * 180) / Math.PI).toFixed(6)) }
  const block = (i, pad) => {
    const kids = J.map((j, k) => [j, k]).filter(([j]) => j[1] === i).map(([, k]) => k)
    const head = i === 0 ? `ROOT ${J[i][0]}` : `JOINT ${J[i][0]}`
    const ch = i === 0 ? 'CHANNELS 6 Xposition Yposition Zposition Zrotation Xrotation Yrotation' : 'CHANNELS 3 Zrotation Xrotation Yrotation'
    const inner = kids.length ? kids.map((k) => block(k, pad + '  ')).join('\n') : `${pad}  End Site\n${pad}  {\n${pad}    OFFSET 0 0 0\n${pad}  }`
    return `${pad}${head}\n${pad}{\n${pad}  OFFSET ${offset(i).toArray().map((v) => v.toFixed(6)).join(' ')}\n${pad}  ${ch}\n${inner}\n${pad}}`
  }
  const order = []
  const walk = (i) => (order.push(i), J.forEach((j, k) => j[1] === i && walk(k)))
  walk(0)
  const row = order.map((i) => (i === 0 ? `0 90 0 ${deg(local(i)).join(' ')}` : deg(local(i)).join(' '))).join(' ')
  return `HIERARCHY\n${block(0, '')}\nMOTION\nFrames: ${frames}\nFrame Time: 0.0333333\n${Array(frames).fill(row).join('\n')}\n`
}

test('a bvh whose rest no body stands in plays standing: the rest is built from the clip', async () => {
  await load()
  const read = parseBvh(bakedBvh())
  assert.equal(restForRetarget(read.skeleton, read.clip).rest, 'built')
  const ref = referenceSkeleton()
  const root = new THREE.Group()
  const bones = ref.names.map((name, i) => { const b = new THREE.Bone(); b.name = name; b.position.fromArray(ref.restT, i * 3); return b })
  bones.forEach((b, i) => (ref.parents[i] < 0 ? root : bones[ref.parents[i]]).add(b))
  root.updateMatrixWorld(true)
  const clip = await fileClip(new File([bakedBvh()], 'baked.bvh'), skeletonFromObject3D(root))
  clip.pose(0)
  root.updateMatrixWorld(true)
  const dir = (a, b) => bones[ref.names.indexOf(b)].getWorldPosition(new THREE.Vector3()).sub(bones[ref.names.indexOf(a)].getWorldPosition(new THREE.Vector3())).normalize()
  for (const side of ['left', 'right']) {
    assert.ok(dir(`${side}UpperLeg`, `${side}LowerLeg`).y < -0.99, `${side} leg hangs down`)
    assert.ok(dir(`${side}UpperArm`, `${side}LowerArm`).y < -0.9, `${side} arm hangs down`)
    // the twist comes from the frames too: the feet point forward, as the file's do
    assert.ok(dir(`${side}Foot`, `${side}Toes`).z > 0.9, `${side} foot points forward: ${dir(`${side}Foot`, `${side}Toes`).z.toFixed(3)}`)
  }
})
