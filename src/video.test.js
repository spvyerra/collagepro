import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildCameraPath, poseAt } from './video.js'

// Four quadrant regions, each small enough to be zoomed into.
const spec = {
  width: 1600,
  height: 1200,
  regions: [
    { x: 0, y: 0, w: 800, h: 600 },
    { x: 800, y: 0, w: 800, h: 600 },
    { x: 0, y: 600, w: 800, h: 600 },
    { x: 800, y: 600, w: 800, h: 600 },
  ],
  order: [0, 1, 2, 3],
}

test('starts and ends on the full collage overview', () => {
  const { keys, duration } = buildCameraPath(spec, 4)
  for (const t of [0, duration]) {
    const p = poseAt(keys, t)
    assert.equal(p.cx, 800)
    assert.equal(p.cy, 600)
    assert.equal(p.z, 1)
  }
})

test('lingers on each region in order', () => {
  const { keys } = buildCameraPath(spec, 4)
  // Midpoint of each photo's hold window: intro + i*4s + move(1.2s) + half the hold.
  const holds = [3.5, 7.5, 11.5, 15.5]
  holds.forEach((t, i) => {
    const p = poseAt(keys, t)
    const r = spec.regions[i]
    assert.ok(p.z > 1, `photo ${i} should be zoomed in`)
    assert.ok(Math.abs(p.cx - (r.x + r.w / 2)) < r.w / 2 + 200)
    assert.ok(Math.abs(p.cy - (r.y + r.h / 2)) < r.h / 2 + 200)
  })
})

test('camera stays inside the collage while zoomed', () => {
  const { keys, duration } = buildCameraPath(spec, 4)
  for (let t = 0; t <= duration; t += 0.25) {
    const p = poseAt(keys, t)
    const halfW = spec.width / p.z / 2
    const halfH = spec.height / p.z / 2
    assert.ok(p.cx >= halfW - 0.001 && p.cx <= spec.width - halfW + 0.001)
    assert.ok(p.cy >= halfH - 0.001 && p.cy <= spec.height - halfH + 0.001)
  }
})
