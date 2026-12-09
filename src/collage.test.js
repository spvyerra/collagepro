import { test } from 'node:test'
import assert from 'node:assert/strict'
import { makeLayout } from './collage.js'

test('returns exactly count regions inside bounds', () => {
  for (const count of [1, 2, 3, 5, 9, 15]) {
    const regions = makeLayout(count, 1600, 1200)
    assert.equal(regions.length, count)
    for (const r of regions) {
      assert.ok(r.x >= 0 && r.y >= 0)
      assert.ok(r.x + r.w <= 1600.001 && r.y + r.h <= 1200.001)
      assert.ok(r.w > 0 && r.h > 0)
    }
  }
})

test('regions do not overlap and cover most of the canvas', () => {
  const W = 1600
  const H = 1200
  const regions = makeLayout(8, W, H)
  let area = 0
  for (let i = 0; i < regions.length; i++) {
    area += regions[i].w * regions[i].h
    for (let j = i + 1; j < regions.length; j++) {
      const a = regions[i]
      const b = regions[j]
      const overlap =
        Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 0.01 &&
        Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 0.01
      assert.ok(!overlap, `regions ${i} and ${j} overlap`)
    }
  }
  assert.ok(area / (W * H) > 0.95, `regions cover only ${area / (W * H)} of canvas`)
})
