import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Zap,
  Download,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  X,
} from 'lucide-react';
import { blendSpectrumBars, downsampleFrequencyBins } from '../utils/audioSpectrum';
import { formatTimecode, type SavedTake } from '../utils/dialectEngine';
import type { Translations } from '../utils/i18n';
import type { ErrorRecovery } from '../utils/ttsClient';

interface MasterAudioDockProps {
  take: SavedTake | null;
  isGenerating: boolean;
  error: string | null;
  onRetry: () => void;
  /** Which recovery button the error banner shows. */
  errorAction: ErrorRecovery;
  onSwitchToFast: () => void;
  onDismissError: () => void;
  onExport: (take: SavedTake) => void;
  estimatedSeconds: number;
  t: Translations;
}

const SPECTRUM_BAR_COUNT = 20;
const IDLE_SPECTRUM = Array.from({ length: SPECTRUM_BAR_COUNT }, () => 0.12);

export function MasterAudioDock({
  take,
  isGenerating,
  error,
  onRetry,
  errorAction,
  onSwitchToFast,
  onDismissError,
  onExport,
  estimatedSeconds,
  t,
}: MasterAudioDockProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const sourceNodeRef = useRef<MediaElementAudioSourceNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const freqBufferRef = useRef<Uint8Array<ArrayBuffer> | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState<0.85 | 1 | 1.15>(1);
  const [spectrumBars, setSpectrumBars] = useState<number[]>(IDLE_SPECTRUM);

  const audioSrc = take
    ? `data:${take.mimeType || 'audio/wav'};base64,${take.audioBase64}`
    : '';

  useEffect(() => {
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(take?.durationSeconds ?? 0);
    setSpectrumBars(IDLE_SPECTRUM);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current.playbackRate = playbackRate;
    }
  }, [take?.id]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  // The transport is hidden while generating or showing an error, so stop playback.
  useEffect(() => {
    if ((isGenerating || error) && audioRef.current && !audioRef.current.paused) {
      audioRef.current.pause();
    }
  }, [isGenerating, error]);

  // Real-time Web Audio AnalyserNode spectrum loop during playback
  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (!isPlaying || prefersReducedMotion) {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (!isPlaying) {
        setSpectrumBars(IDLE_SPECTRUM);
      }
      return;
    }

    let cancelled = false;
    const tick = () => {
      if (cancelled) return;
      const analyser = analyserRef.current;
      const buf = freqBufferRef.current;
      if (analyser && buf) {
        analyser.getByteFrequencyData(buf);
        const raw = downsampleFrequencyBins(buf, SPECTRUM_BAR_COUNT);
        setSpectrumBars((prev) => blendSpectrumBars(prev, raw));
      }
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [isPlaying]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        audioCtxRef.current.close().catch(() => undefined);
      }
    };
  }, []);

  const ensureAudioAnalyser = async () => {
    const audio = audioRef.current;
    if (!audio) return;

    try {
      if (!audioCtxRef.current) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext;
        if (!AudioCtx) return;

        const ctx = new AudioCtx();
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 128;
        analyser.smoothingTimeConstant = 0.72;

        const source = ctx.createMediaElementSource(audio);
        source.connect(analyser);
        analyser.connect(ctx.destination);

        audioCtxRef.current = ctx;
        analyserRef.current = analyser;
        sourceNodeRef.current = source;
        freqBufferRef.current = new Uint8Array(analyser.frequencyBinCount);
      }

      if (audioCtxRef.current.state === 'suspended') {
        await audioCtxRef.current.resume();
      }
    } catch {
      // Fallback gracefully to direct <audio> playback without spectrum
    }
  };

  const togglePlayback = async () => {
    const audio = audioRef.current;
    if (!audio || !take) return;
    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      await ensureAudioAnalyser();
      try {
        await audio.play();
        setIsPlaying(true);
      } catch {
        setIsPlaying(false);
      }
    }
  };

  const handleReplay = async () => {
    const audio = audioRef.current;
    if (!audio || !take) return;
    await ensureAudioAnalyser();
    audio.currentTime = 0;
    setCurrentTime(0);
    try {
      await audio.play();
      setIsPlaying(true);
    } catch {
      setIsPlaying(false);
    }
  };

  const handleSeekBar = (barIndex: number, totalBars: number) => {
    const audio = audioRef.current;
    const total = duration || take?.durationSeconds || 0;
    if (!audio || total <= 0) return;
    const ratio = barIndex / Math.max(1, totalBars - 1);
    const nextTime = ratio * total;
    audio.currentTime = nextTime;
    setCurrentTime(nextTime);
  };

  const handleDownload = () => {
    if (take) onExport(take);
  };

  const progressRatio =
    duration > 0 ? Math.min(1, Math.max(0, currentTime / duration)) : 0;

  return (
    <section
      aria-label={t.player.title}
      data-testid="master-audio-dock"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-white/10 bg-[#101319]/95 backdrop-blur-md"
    >
      {/* Always mounted: the Web Audio analyser is bound to this element once,
          so unmounting it (while generating or on error) broke the spectrum. */}
      <audio
        ref={audioRef}
        src={audioSrc || undefined}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setDuration(d);
        }}
        onPause={() => setIsPlaying(false)}
        onEnded={() => {
          setIsPlaying(false);
          setCurrentTime(duration || take?.durationSeconds || 0);
        }}
        className="hidden"
      />
      <div className="mx-auto max-w-[1440px] px-3 py-2.5 sm:px-6 sm:py-3 lg:px-8">
        {/* Error State Banner */}
        {error && !isGenerating && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-500/30 bg-red-950/60 px-3.5 py-2.5"
          >
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <AlertCircle
                className="h-4 w-4 shrink-0 text-red-400"
                aria-hidden="true"
              />
              <p className="break-words text-xs font-medium leading-relaxed text-red-100 sm:text-sm">
                <span className="font-semibold">{t.player.errorTitle}: </span>
                {error}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {errorAction === 'switchToFast' && (
                <button
                  type="button"
                  onClick={onSwitchToFast}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-amber-400/50 bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-100 hover:bg-amber-500/25 whitespace-nowrap shrink-0"
                >
                  <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t.actions.switchToFast}</span>
                </button>
              )}
              {errorAction === 'retry' && (
                <button
                  type="button"
                  onClick={onRetry}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-red-400/40 bg-red-900/60 px-3 py-1 text-xs font-semibold text-white hover:bg-red-800/70 whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t.actions.retrySynthesis}</span>
                </button>
              )}
              <button
                type="button"
                onClick={onDismissError}
                aria-label={t.player.dismissError}
                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-red-200 hover:bg-red-900/50"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {/* Synthesizing State */}
        {isGenerating && (
          <div
            className="flex items-center justify-between gap-4 py-1"
            aria-live="polite"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-400">
                <Volume2 className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-slate-100 sm:text-sm">
                  {t.player.synthesizingMsg}
                </p>
                <p className="text-xs font-mono-tabular text-slate-400">
                  {t.player.wavProfile} · {t.player.pcmBadge}
                </p>
              </div>
            </div>
            <div className="hidden h-9 flex-1 max-w-md items-center gap-1 rounded-md border border-white/10 bg-[#0B0D11] px-2.5 sm:flex">
              {Array.from({ length: 32 }).map((_, idx) => (
                <div
                  key={idx}
                  className="flex-1 rounded-xs bg-amber-500/50 animate-pulse"
                  style={{
                    height: `${24 + ((idx * 19) % 62)}%`,
                    animationDelay: `${(idx % 8) * 85}ms`,
                  }}
                />
              ))}
            </div>
          </div>
        )}

        {/* Ready (No Take Yet) Compact State */}
        {!take && !isGenerating && !error && (
          <div className="flex items-center justify-between gap-4 py-0.5">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-[#171B24] text-slate-400">
                <Volume2 className="h-4 w-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-slate-100 sm:text-sm">
                  {t.player.readyTitle}
                </p>
                <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-400">
                  <span>{t.player.wavProfile}</span>
                  <span aria-hidden="true" className="hidden sm:inline">
                    ·
                  </span>
                  <span className="hidden sm:inline">{t.player.zeroReverb}</span>
                  <span aria-hidden="true" className="hidden sm:inline">
                    ·
                  </span>
                  <span className="font-mono-tabular text-amber-400/90">
                    {t.player.estPrefix}
                    {estimatedSeconds}s
                  </span>
                </div>
              </div>
            </div>

            <div
              aria-hidden="true"
              className="hidden h-8 w-44 items-end gap-[3px] rounded-md border border-white/5 bg-[#0B0D11] px-2.5 py-1.5 md:flex"
            >
              {IDLE_SPECTRUM.map((val, idx) => (
                <span
                  key={idx}
                  className="flex-1 rounded-xs bg-slate-700/60"
                  style={{ height: `${Math.round(val * 100)}%` }}
                />
              ))}
            </div>
          </div>
        )}

        {/* Active Audio Transport + Live Spectrum + Interactive Scrubber */}
        {take && !isGenerating && !error && (
          <div>
            <div className="flex items-center gap-2.5 sm:gap-4">
              {/* Transport Controls */}
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={togglePlayback}
                  aria-label={isPlaying ? t.player.pauseAria : t.player.playAria}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-amber-500 text-slate-950 transition-colors hover:bg-amber-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
                >
                  {isPlaying ? (
                    <Pause className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Play className="h-4 w-4 translate-x-0.5" aria-hidden="true" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleReplay}
                  aria-label={t.player.restartAria}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-[#171B24] text-slate-200 transition-colors hover:bg-[#1E2430]"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              {/* Active Voice Metadata (Desktop) */}
              <div className="hidden min-w-[125px] shrink-0 xl:block">
                <p className="text-xs font-semibold text-slate-100">
                  {t.player.title}
                </p>
                <p
                  dir="ltr"
                  className="mt-0.5 font-mono-tabular text-[11px] text-slate-400"
                >
                  {take.voiceName} · 24kHz WAV
                </p>
              </div>

              {/* Live Web Audio Spectrum Analyzer (lg+) */}
              <div
                data-testid="live-spectrum"
                aria-label={t.player.liveSpectrum}
                dir="ltr"
                className="hidden h-10 w-36 shrink-0 items-end gap-[2px] rounded-lg border border-white/10 bg-[#0B0D11] px-2 py-1.5 lg:flex"
              >
                {spectrumBars.map((amp, idx) => (
                  <span
                    key={idx}
                    className={`flex-1 rounded-xs transition-[height,background-color] duration-75 ${
                      isPlaying
                        ? amp > 0.65
                          ? 'bg-amber-400'
                          : 'bg-amber-500/80'
                        : 'bg-slate-700/70'
                    }`}
                    style={{ height: `${Math.max(10, Math.round(amp * 100))}%` }}
                  />
                ))}
              </div>

              {/* Interactive Clickable Waveform Scrubber */}
              <div
                role="slider"
                aria-label={t.player.scrubberAria}
                aria-valuemin={0}
                aria-valuemax={Math.round(duration || take.durationSeconds || 1)}
                aria-valuenow={Math.round(currentTime)}
                dir="ltr"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (!audioRef.current) return;
                  if (e.key === 'ArrowRight') {
                    audioRef.current.currentTime = Math.min(
                      duration,
                      audioRef.current.currentTime + 1
                    );
                  } else if (e.key === 'ArrowLeft') {
                    audioRef.current.currentTime = Math.max(
                      0,
                      audioRef.current.currentTime - 1
                    );
                  }
                }}
                className="flex h-10 min-w-0 flex-1 items-center gap-[2px] overflow-hidden rounded-lg border border-white/10 bg-[#0B0D11] px-2 py-1.5 cursor-pointer sm:px-2.5"
              >
                {take.peaks.map((amp, index) => {
                  const barRatio = index / Math.max(1, take.peaks.length - 1);
                  const isPlayed = barRatio <= progressRatio && currentTime > 0;
                  return (
                    <button
                      key={index}
                      type="button"
                      aria-label={`Seek to ${Math.round(barRatio * 100)}%`}
                      onClick={() => handleSeekBar(index, take.peaks.length)}
                      className={`group h-full flex-1 items-center justify-center focus:outline-none ${
                        index % 2 === 1 ? 'hidden sm:flex' : 'flex'
                      }`}
                    >
                      <span
                        className={`w-full rounded-xs transition-colors duration-100 ${
                          isPlayed
                            ? 'bg-amber-500'
                            : 'bg-slate-600/80 group-hover:bg-slate-400'
                        }`}
                        style={{ height: `${Math.max(18, Math.round(amp * 100))}%` }}
                      />
                    </button>
                  );
                })}
              </div>

              {/* Timecode */}
              <div
                dir="ltr"
                className="shrink-0 font-mono-tabular text-xs font-medium text-slate-200"
              >
                <span>{formatTimecode(currentTime)}</span>
                <span className="text-slate-600"> / </span>
                <span className="text-slate-400">
                  {formatTimecode(duration || take.durationSeconds)}
                </span>
              </div>

              {/* Playback Speed & Download */}
              <div className="hidden items-center gap-2 shrink-0 md:flex">
                <div
                  role="group"
                  aria-label={t.player.speedGroupAria}
                  dir="ltr"
                  className="flex items-center rounded-lg border border-white/10 bg-[#0B0D11] p-0.5"
                >
                  {([0.85, 1, 1.15] as const).map((rate) => (
                    <button
                      key={rate}
                      type="button"
                      onClick={() => setPlaybackRate(rate)}
                      className={`rounded-md px-2 py-1 text-xs font-mono-tabular font-medium transition-colors whitespace-nowrap shrink-0 ${
                        playbackRate === rate
                          ? 'bg-[#1D2330] text-amber-400'
                          : 'text-slate-400 hover:text-slate-100'
                      }`}
                    >
                      {rate}x
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={handleDownload}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/10 bg-[#171B24] px-3 py-1.5 text-xs font-semibold text-slate-100 transition-colors hover:bg-[#1E2430] whitespace-nowrap shrink-0"
                >
                  <Download className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                  <span>{t.player.exportOpen}</span>
                </button>
              </div>

              {/* Mobile Compact Download Icon */}
              <button
                type="button"
                onClick={handleDownload}
                aria-label={t.player.exportOpen}
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-[#171B24] text-amber-400 hover:bg-[#1E2430] md:hidden"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
