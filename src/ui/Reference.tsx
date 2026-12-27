import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, Box, ScanLine, X } from 'lucide-react'
import { downloadBlob } from '../lib/renderer'
import { standardGLB } from '../scene/standardGLB'
import { asset } from '../asset'
import { IconButton } from './Controls'

export function Reference({ close, compare }: { close: () => void; compare: (time: number) => void }) {
  const player = useRef<HTMLVideoElement>(null)
  const ref = useRef<HTMLDialogElement>(null)
  const [movie, showMovie] = useState(false)
  const [status, setStatus] = useState<'ready' | 'busy' | 'failed'>('ready')
  const download = async () => {
    setStatus('busy')
    try {
      downloadBlob(await standardGLB(), '北仑文化中心-通用.glb')
      setStatus('ready')
    } catch {
      setStatus('failed')
    }
  }
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      ref={ref}
      onCancel={close}
      aria-label="项目对照"
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="reference-inner">
        <header>
          <div className="seg">
            <button aria-pressed={!movie} onClick={() => showMovie(false)}>
              方案鸟瞰
            </button>
            <button aria-pressed={movie} onClick={() => showMovie(true)}>
              现场视频
            </button>
          </div>
          <IconButton name="关闭对照" onClick={close}>
            <X />
          </IconButton>
        </header>
        <div className="ref-visual">
          {movie ? (
            <video
              ref={player}
              controls
              autoPlay
              muted
              loop
              playsInline
              src={asset('reference/street.mp4')}
              aria-label="北仑文化中心现场记录"
            />
          ) : (
            <img src={asset('reference/aerial.webp')} alt="北仑文化中心夜景鸟瞰方案图" />
          )}
        </div>
        <div className="ref-foot">
          <span>
            {movie ? (
              <button
                className="compare-frame"
                onClick={() => {
                  const v = player.current
                  if (v) {
                    v.pause()
                    compare(v.currentTime)
                  }
                }}
              >
                <ScanLine />
                在模型中查看此帧
              </button>
            ) : (
              '1,749 根模拟灯带 · Rhino 220513'
            )}
          </span>
          <button
            title="下载通用 GLB · 可在 Blender 中导入"
            disabled={status === 'busy'}
            onClick={download}
          >
            <Box />
            {status === 'busy' ? '解压中…' : status === 'failed' ? '下载失败，重试' : '通用 GLB'}
          </button>
          <a
            href={asset('models/beilun.glb')}
            download="北仑文化中心-网页.glb"
            title="下载网页 GLB · 需要 Meshopt 解码器"
          >
            网页 GLB
          </a>
          <a href="?photo" target="_blank" rel="noopener">
            二维照片工作台
            <ArrowUpRight />
          </a>
        </div>
      </div>
    </dialog>
  )
}
