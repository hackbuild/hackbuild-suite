// The humanoid page's clips: frames to loop, the frame for a time, the person's pack clips and a
// bvh file on a body, so the person and the robot loop in step.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { load, referenceSkeleton } from '@hackbuild/retarget'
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
