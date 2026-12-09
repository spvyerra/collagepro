// Renders a collage spec into an MP4 (H.264) video: a virtual camera
// slowly pans and zooms across the collage, lingering on each photo.
// Frames are drawn one by one and fed to a WebCodecs encoder via
// mediabunny, so encoding runs faster than realtime and needs no server.

import { renderCollage } from './collage.js'

export const VIDEO_FPS = 30
const MAX_DIM = 1280 // longest output side, in px
const INTRO_SECONDS = 0.9 // hold on the full collage before the first move
const OUTRO_SECONDS = 1.4 // ease back out to the full collage at the end
const MOVE_SECONDS = 1.2 // ease duration into each photo
const FOCUS_FILL = 0.72 // how much of the frame a focused photo fills
const MAX_ZOOM = 3.2

const smooth = (u) => u * u * (3 - 2 * u)

// Camera pose in collage pixel coordinates: which point sits at screen
// center and how far we are zoomed (z = 1 shows the whole collage).
function clampPose(cx, cy, z, width, height) {
  const clampAxis = (c, size) => {
    const half = size / z / 2
    return half >= size / 2 ? size / 2 : Math.min(Math.max(c, half), size - half)
  }
  return { cx: clampAxis(cx, width), cy: clampAxis(cy, height), z }
}

function overviewPose(width, height) {
  return clampPose(width / 2, height / 2, 1, width, height)
}

function focusPose(region, width, height) {
  const cx = region.x + region.w / 2
  const cy = region.y + region.h / 2
  const z = Math.min(MAX_ZOOM, Math.max(1, FOCUS_FILL * Math.min(width / region.w, height / region.h)))
  return clampPose(cx, cy, z, width, height)
}

// Build the camera keyframes for a video: overview, then for each region
// a hold on the previous pose followed by an eased move to that region's
// focus, then a pull back to the overview. Returns { keys, duration }.
export function buildCameraPath(spec, secondsPerPhoto) {
  const { width, height, regions } = spec
  const duration = INTRO_SECONDS + regions.length * secondsPerPhoto + OUTRO_SECONDS
  const keys = [{ t: 0, ...overviewPose(width, height) }]

  let prev = overviewPose(width, height)
  regions.forEach((r, i) => {
    const t0 = INTRO_SECONDS + i * secondsPerPhoto
    keys.push({ ...prev, t: t0 })
    const focus = focusPose(r, width, height)
    keys.push({ ...focus, t: t0 + MOVE_SECONDS })
    prev = focus
  })

  keys.push({ ...prev, t: duration - OUTRO_SECONDS })
  keys.push({ t: duration, ...overviewPose(width, height) })
  return { keys, duration }
}

// Interpolate the camera pose at time t (seconds). Keys are sorted by t.
export function poseAt(keys, t) {
  if (t <= keys[0].t) return keys[0]
  for (let i = 1; i < keys.length; i++) {
    if (t <= keys[i].t) {
      const a = keys[i - 1]
      const b = keys[i]
      const u = smooth((t - a.t) / (b.t - a.t))
      return {
        cx: a.cx + (b.cx - a.cx) * u,
        cy: a.cy + (b.cy - a.cy) * u,
        z: a.z + (b.z - a.z) * u,
      }
    }
  }
  const last = keys[keys.length - 1]
  return { cx: last.cx, cy: last.cy, z: last.z }
}

function evenFloor(n) {
  return Math.max(2, Math.round(n / 2) * 2)
}

// Encode the collage as an MP4 blob. `spec` must be the one used to render
// the preview so the video matches what the user sees. `onProgress` gets
// a 0..1 fraction. Throws if the browser cannot encode H.264.
export async function generateCollageVideo(images, spec, { secondsPerPhoto = 4, onProgress } = {}) {
  const { BufferTarget, CanvasSource, Mp4OutputFormat, Output, Quality, getFirstEncodableVideoCodec } =
    await import('mediabunny')

  // Re-render the exact collage the preview shows (spec carries crops).
  const collage = document.createElement('canvas')
  collage.width = spec.width
  collage.height = spec.height
  renderCollage(collage, images, spec)

  const scale = Math.min(1, MAX_DIM / Math.max(spec.width, spec.height))
  const vw = evenFloor(spec.width * scale)
  const vh = evenFloor(spec.height * scale)
  const kx = vw / spec.width
  const ky = vh / spec.height

  const quality = new Quality({ bitrate: Math.round(vw * vh * VIDEO_FPS * 0.08) })
  const codec = await getFirstEncodableVideoCodec(['avc'], { width: vw, height: vh, quality, frameRate: VIDEO_FPS })
  if (!codec) {
    throw new Error('This browser cannot encode H.264 video. Try Chrome, Edge, or Safari.')
  }

  const { keys, duration } = buildCameraPath(spec, secondsPerPhoto)

  const canvas = document.createElement('canvas')
  canvas.width = vw
  canvas.height = vh
  const ctx = canvas.getContext('2d')

  const drawFrame = (t) => {
    const p = poseAt(keys, t)
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, vw, vh)
    ctx.setTransform(kx * p.z, 0, 0, ky * p.z, vw / 2 - p.cx * kx * p.z, vh / 2 - p.cy * ky * p.z)
    ctx.drawImage(collage, 0, 0)
  }

  const output = new Output({
    format: new Mp4OutputFormat({ fastStart: 'in-memory' }),
    target: new BufferTarget(),
  })
  const source = new CanvasSource(canvas, { codec, quality, keyFrameInterval: 2 })
  output.addVideoTrack(source, { frameRate: VIDEO_FPS })
  await output.start()

  const totalFrames = Math.round(duration * VIDEO_FPS)
  for (let f = 0; f < totalFrames; f++) {
    drawFrame(f / VIDEO_FPS)
    await source.add(f / VIDEO_FPS, 1 / VIDEO_FPS)
    if (f % 15 === 0) onProgress?.(f / totalFrames)
  }

  await output.finalize()
  onProgress?.(1)
  return new Blob([output.target.buffer], { type: 'video/mp4' })
}
