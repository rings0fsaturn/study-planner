import { useEffect, useRef } from 'react'
import { YouTubePlayerAdapter, type YouTubePlayerState } from '../YouTubePlayerAdapter'
import { loadYouTubeApi } from '../loadYouTubeApi'
import { logger } from '../../lib/logger'

interface YouTubeEmbedProps {
  videoId: string
  startSeconds?: number
  onStateChange?: (state: YouTubePlayerState) => void
  onReady?: () => void
  onError?: (errorCode: number) => void
  adapterRef?: React.MutableRefObject<YouTubePlayerAdapter | null>
}

let embedCounter = 0

export function YouTubeEmbed({
  videoId,
  startSeconds,
  onStateChange,
  onReady,
  onError,
  adapterRef,
}: YouTubeEmbedProps) {
  const containerIdRef = useRef(`yt-embed-${++embedCounter}`)
  // The player is created once per videoId. Latest callbacks and the resume
  // position are read through a ref so a prop change cannot rebuild the iframe
  // mid-session.
  const latestProps = useRef({ startSeconds, onStateChange, onReady, onError })
  latestProps.current = { startSeconds, onStateChange, onReady, onError }

  useEffect(() => {
    let adapter: YouTubePlayerAdapter | null = null
    let destroyed = false

    const init = async () => {
      try {
        await loadYouTubeApi()
      } catch {
        latestProps.current.onError?.(0)
        return
      }

      if (destroyed) return

      const { startSeconds, onStateChange, onReady, onError } = latestProps.current
      adapter = new YouTubePlayerAdapter({
        containerId: containerIdRef.current,
        videoId,
        startSeconds,
        onStateChange,
        onReady,
        onError,
      })

      if (adapterRef) {
        adapterRef.current = adapter
      }

      adapter.create()
    }

    void init().catch((error: unknown) => {
      logger.error('[YouTubeEmbed] player initialization failed', error)
    })

    return () => {
      destroyed = true
      adapter?.destroy()
      if (adapterRef) {
        adapterRef.current = null
      }
    }
  }, [videoId, adapterRef])

  return (
    <div className="session-yt-embed-container">
      <div id={containerIdRef.current} />
    </div>
  )
}
