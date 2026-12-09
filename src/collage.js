// All collage logic lives here so it can be unit-tested with plain node.

export const GAP = 12 // px of background showing between photos
const MIN_CELL = 140 // smallest region edge we try to split, in output px

const rand = (min, max) => min + Math.random() * (max - min)

// Split the canvas into `count` non-overlapping rects by recursively
// partitioning the largest region. Orientation follows the region's aspect
// so cells stay roughly photo-shaped; split position is random for variety.
export function makeLayout(count, width, height) {
  const regions = [{ x: 0, y: 0, w: width, h: height }]

  while (regions.length < count) {
    // Largest region that is still big enough to split cleanly.
    let idx = -1
    let best = 0
    regions.forEach((r, i) => {
      const area = r.w * r.h
      if (area > best && Math.min(r.w, r.h) > MIN_CELL * 2) {
        best = area
        idx = i
      }
    })
    // Fallback: everything left is tiny, split the largest anyway so we
    // still return `count` regions.
    if (idx === -1) {
      idx = regions.reduce((m, r, i) => (r.w * r.h > regions[m].w * regions[m].h ? i : m), 0)
    }

    const r = regions[idx]
    const vertical = r.w > r.h * 1.15 ? true : r.h > r.w * 1.15 ? false : Math.random() < 0.5
    const t = rand(0.3, 0.7) // split position, biased away from edges

    const a = { ...r }
    const b = { ...r }
    if (vertical) {
      a.w = r.w * t
      b.x = r.x + a.w
      b.w = r.w - a.w
    } else {
      a.h = r.h * t
      b.y = r.y + a.h
      b.h = r.h - a.h
    }
    regions.splice(idx, 1, a, b)
  }

  return regions
}

// Pick a random output canvas shape, max dimension ~1800px.
export function pickCanvasSize() {
  const shapes = [
    [1800, 1800],
    [1800, 1350],
    [1350, 1800],
    [1800, 1200],
    [1200, 1800],
    [1600, 2000],
    [2000, 1600],
  ]
  return shapes[Math.floor(Math.random() * shapes.length)]
}

// A collage spec fully describes one collage: canvas size, cell regions,
// and the shuffled order of image indices placed into those regions.
// Generating it separately lets the video renderer reuse the exact layout
// shown in the preview.
export function makeCollageSpec(count) {
  const [width, height] = pickCanvasSize()
  const regions = makeLayout(count, width, height)
  const order = [...Array(count).keys()]
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[order[i], order[j]] = [order[j], order[i]]
  }
  return { width, height, regions, order }
}

// Draw `images` (HTMLImageElement[]) onto `canvas` as a random collage.
// Every call produces a different layout unless a `spec` from
// makeCollageSpec is passed. The black canvas background shows through
// the gaps as black gridlines. Returns the spec that was used.
export function renderCollage(canvas, images, spec = makeCollageSpec(images.length)) {
  const { width, height, regions, order } = spec
  canvas.width = width
  canvas.height = height

  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, width, height)

  const inset = GAP / 2
  const radius = 10
  const crops = (spec.crops ??= [])

  regions.forEach((r, i) => {
    const img = images[order[i]]
    const dx = r.x + inset
    const dy = r.y + inset
    const dw = r.w - GAP
    const dh = r.h - GAP

    // Source rect for a "cover" crop, with a random focal offset so the
    // same photo doesn't always crop identically. Crops are stored on the
    // spec so re-rendering it (e.g. for video) is pixel-identical.
    let crop = crops[i]
    if (!crop) {
      const ir = img.naturalWidth / img.naturalHeight
      const rr = dw / dh
      if (ir > rr) {
        const sh = img.naturalHeight
        const sw = sh * rr
        crop = { sx: rand(0, img.naturalWidth - sw), sy: 0, sw, sh }
      } else {
        const sw = img.naturalWidth
        const sh = sw / rr
        crop = { sx: 0, sy: rand(0, img.naturalHeight - sh), sw, sh }
      }
      crops[i] = crop
    }
    const { sx, sy, sw, sh } = crop

    ctx.save()
    ctx.beginPath()
    if (ctx.roundRect) {
      ctx.roundRect(dx, dy, dw, dh, radius)
    } else {
      ctx.rect(dx, dy, dw, dh)
    }
    ctx.clip()
    ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh)
    ctx.restore()
  })

  return spec
}
