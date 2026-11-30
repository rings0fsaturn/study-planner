import type { ActiveSessionRecord, SessionState } from '../types'
import type { PomodoroPhase } from '../pomodoro'
import type { YouTubePlayerAdapter, YouTubePlayerState } from '../YouTubePlayerAdapter'
import { PulseDot } from './PulseDot'
import { SessionEyebrow, getEyebrowColorClass } from './SessionEyebrow'
import { PomodoroIndicator } from './PomodoroIndicator'
import { PlannedEndLine } from './PlannedEndLine'
import { ComeBackLaterButton } from './ComeBackLaterButton'
import { PauseResumeButton } from './PauseResumeButton'
import { PlannedEndBanner } from './PlannedEndBanner'
import { YouTubeEmbed } from './YouTubeEmbed'
import { VideoStatusStrip } from './VideoStatusStrip'
import { SessionBanner } from './SessionBanner'

export interface SessionYouTubeLayoutProps {
  record: ActiveSessionRecord
  sessionState: SessionState
  elapsedActiveMs: number
  pomodoroPhase: PomodoroPhase
  isPaused: boolean
  isOverrun: boolean
  isBreak: boolean
  overrunMinutes: number
  isDesktop: boolean
  onPauseResume: () => void
  onEnd: () => void
  onComeBackLater: () => void
  playerAdapterRef: React.MutableRefObject<YouTubePlayerAdapter | null>
  playerState: YouTubePlayerState
  videoDurationFormatted: string
  resumeBannerVisible: boolean
  onDismissResumeBanner: () => void
  videoEndedPromptVisible: boolean
  onPlayerStateChange: (state: YouTubePlayerState) => void
  onPlayerReady: () => void
  plannedEndReached?: boolean
  plannedEndDismissed?: boolean
  onDismissPlannedEnd?: () => void
  onEndFromBanner?: () => void
  unusual?: boolean
  onUnusualChange?: (value: boolean) => void
  activeVideoId?: string
  videoProgress?: { current: number; total: number } | null
  interstitialVisible?: boolean
  nextVideoTitle?: string
  onSkipInterstitial?: () => void
}

function formatElapsed(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000)
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${minutes}:${seconds.toString().padStart(2, '0')}`
}

export function SessionYouTubeLayout({
  record,
  sessionState,
  elapsedActiveMs,
  pomodoroPhase,
  isPaused,
  isOverrun,
  isBreak,
  overrunMinutes,
  isDesktop,
  onPauseResume,
  onEnd,
  onComeBackLater,
  playerAdapterRef,
  playerState,
  videoDurationFormatted,
  resumeBannerVisible,
  onDismissResumeBanner,
  videoEndedPromptVisible,
  onPlayerStateChange,
  onPlayerReady,
  plannedEndReached,
  plannedEndDismissed,
  onDismissPlannedEnd,
  onEndFromBanner,
  unusual,
  onUnusualChange,
  activeVideoId,
  videoProgress,
  interstitialVisible,
  nextVideoTitle,
  onSkipInterstitial,
}: SessionYouTubeLayoutProps) {
  const plannedEndTime = new Date(
    new Date(record.startedAt).getTime() + record.plannedMinutes * 60_000,
  )
  const elapsedFormatted = formatElapsed(elapsedActiveMs)

  return (
    <div className={`session-layout session-layout-youtube${isPaused ? ' is-paused' : ''}`}>
      <div className="session-top-bar">
        <PauseResumeButton isPaused={isPaused} onToggle={onPauseResume} />
      </div>

      {plannedEndReached && !plannedEndDismissed && onDismissPlannedEnd && (
        <PlannedEndBanner
          onDismiss={onDismissPlannedEnd}
          actionLabel="End session"
          onAction={onEndFromBanner}
        />
      )}

      {resumeBannerVisible && (
        <SessionBanner
          message="Resumed from where you left off"
          autoDismissMs={5000}
          onDismiss={onDismissResumeBanner}
        />
      )}

      {videoEndedPromptVisible && (
        <SessionBanner
          message="Video finished"
          description="End session when you're ready."
          actionLabel="End session"
          onAction={onEnd}
        />
      )}

      <div className="session-yt-timer-panel">
        <div className="session-yt-timer-left">
          <div
            className={`session-eyebrow-row ${getEyebrowColorClass(sessionState, overrunMinutes, isBreak)}`}
            style={{ justifyContent: 'flex-start' }}
          >
            <PulseDot state={sessionState} />
            <SessionEyebrow
              state={sessionState}
              weekIndex={record.weekIndex}
              overrunMinutes={overrunMinutes}
              isBreak={isBreak}
            />
          </div>
          <div className="session-title" style={{ textAlign: 'left', marginBottom: 2 }}>
            {record.sessionTitle}
          </div>
          <div className="session-yt-status-strip" style={{ marginBottom: 0 }}>
            YOUTUBE · {videoDurationFormatted}
          </div>
        </div>

        <div className="session-yt-timer-right">
          <div className={`session-timer-time${isOverrun ? ' is-overrun' : ''}`}>
            {elapsedFormatted}
          </div>
          <div className="session-timer-of">
            / {record.plannedMinutes} MIN · ENDS{' '}
            {plannedEndTime.toLocaleTimeString('en-US', {
              hour: 'numeric',
              minute: '2-digit',
              hour12: false,
            })}
          </div>
          <PomodoroIndicator phase={pomodoroPhase} />
          <PlannedEndLine
            plannedMinutes={record.plannedMinutes}
            endsAt={plannedEndTime}
            overrun={isOverrun}
          />
        </div>
      </div>

      {interstitialVisible ? (
        <div className="session-yt-interstitial">
          <div className="session-yt-interstitial-label">Up next</div>
          <div className="session-yt-interstitial-title">{nextVideoTitle}</div>
          <button className="btn btn-ghost btn-sm" onClick={onSkipInterstitial}>
            Skip
          </button>
        </div>
      ) : (
        <YouTubeEmbed
          videoId={activeVideoId ?? record.youtubeVideoId!}
          startSeconds={record.videoPlaybackPosition}
          onStateChange={onPlayerStateChange}
          onReady={onPlayerReady}
          adapterRef={playerAdapterRef}
        />
      )}

      <VideoStatusStrip durationFormatted={videoDurationFormatted} playerState={playerState} />

      {videoProgress && videoProgress.total > 1 && (
        <div className="session-yt-video-progress">
          Video {videoProgress.current + 1} of {videoProgress.total}
        </div>
      )}

      <div className="session-yt-bottom-row">
        <ComeBackLaterButton onComeBackLater={onComeBackLater} />
        {isDesktop && <span className="session-yt-esc-hint">PRESS ESC TO END</span>}
      </div>

      {onUnusualChange && (
        <div
          className={`checkbox-row${unusual ? ' checked' : ''}`}
          style={{ margin: '0 auto', maxWidth: 320, marginTop: 'var(--space-3)' }}
          role="checkbox"
          aria-checked={Boolean(unusual)}
          tabIndex={0}
          onClick={() => onUnusualChange(!unusual)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault()
              onUnusualChange(!unusual)
            }
          }}
        >
          <span className={`checkbox-box${unusual ? ' checked' : ''}`} />
          <div className="checkbox-body">
            <div className="checkbox-title">This was unusual</div>
          </div>
        </div>
      )}

      {/* Mobile inline End button */}
      {!isDesktop && (
        <div className="session-actions" style={{ marginTop: 'var(--space-4)' }}>
          <button className="btn btn-accent" onClick={onEnd}>
            End session
          </button>
        </div>
      )}

      {/* Desktop fixed FAB */}
      {isDesktop && (
        <div className="session-fab-end">
          <button className="btn btn-accent" onClick={onEnd}>
            End session
          </button>
        </div>
      )}
    </div>
  )
}
