import { useEffect, useRef, useState } from 'react'
import { renderCollage } from './collage.js'
import { generateCollageVideo } from './video.js'
import './App.css'

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      resolve(img)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error(`Could not read ${file.name}`))
    }
    img.src = url
  })
}

export default function App() {
  const canvasRef = useRef(null)
  const specRef = useRef(null)
  const [images, setImages] = useState([])
  const [error, setError] = useState(null)
  const [video, setVideo] = useState({ busy: false, progress: 0 })

  useEffect(() => {
    if (images.length && canvasRef.current) {
      specRef.current = renderCollage(canvasRef.current, images)
    }
  }, [images])

  async function onFiles(e) {
    const files = [...e.target.files].filter((f) => f.type.startsWith('image/'))
    e.target.value = ''
    setError(null)
    try {
      const loaded = await Promise.all(files.map(loadImage))
      setImages((prev) => [...prev, ...loaded])
    } catch (err) {
      setError(err.message)
    }
  }

  function reshuffle() {
    if (canvasRef.current && images.length) {
      specRef.current = renderCollage(canvasRef.current, images)
    }
  }

  function save(blob, filename) {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = filename
    a.click()
    URL.revokeObjectURL(a.href)
  }

  function download(type) {
    canvasRef.current.toBlob((blob) => {
      save(blob, `collage.${type === 'image/jpeg' ? 'jpg' : 'png'}`)
    }, type, 0.92)
  }

  async function makeVideo() {
    setError(null)
    setVideo({ busy: true, progress: 0 })
    try {
      const blob = await generateCollageVideo(images, specRef.current, {
        onProgress: (p) => setVideo({ busy: true, progress: p }),
      })
      save(blob, 'collagepro.mp4')
    } catch (err) {
      setError(err.message)
    } finally {
      setVideo({ busy: false, progress: 0 })
    }
  }

  return (
    <main className="app">
      <h1>CollagePro</h1>
      <p className="tagline">Turn your photos into a collage you will love. Private by design - nothing ever leaves this browser.</p>

      <label className="upload">
        Add photos
        <input type="file" accept="image/*" multiple hidden onChange={onFiles} />
      </label>

      {error && <p className="error">{error}</p>}
      {images.length > 0 && <p className="count">{images.length} photo{images.length === 1 ? '' : 's'}</p>}

      {images.length > 0 && (
        <>
          <canvas ref={canvasRef} className="preview" />
          <div className="actions">
            <button type="button" onClick={reshuffle}>Shuffle layout</button>
            <button type="button" onClick={() => download('image/png')}>Download PNG</button>
            <button type="button" onClick={() => download('image/jpeg')}>Download JPG</button>
            <button type="button" onClick={makeVideo} disabled={video.busy}>
              {video.busy ? `Encoding video… ${Math.round(video.progress * 100)}%` : 'Generate video (MP4)'}
            </button>
          </div>
        </>
      )}
    </main>
  )
}
