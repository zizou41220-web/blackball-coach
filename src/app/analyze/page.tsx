'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Upload,
  Camera,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Sparkles,
  Eye,
  Ruler,
  Save,
  RotateCcw,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  ArrowRight,
  Loader2,
} from 'lucide-react';
import { ScoreBadge } from '@/components/ScoreBadge';
import {
  evaluateCheckpoints,
  generatePersonalizedDrills,
} from '@/lib/drillGenerator';
import {
  analyzePoseSequence,
  captureAnnotatedKeyframes,
  drawPoseOverlay,
  extractPoseTimeline,
  findNearestPoseSample,
  initPoseLandmarker,
} from '@/lib/poseAnalysis';
import { DEFAULT_AIM_QUIZ_STATS, DEFAULT_PROFILE, getAimQuizStats, getProfile, saveSession } from '@/lib/storage';
import type {
  AimQuizStats,
  AnalysisSession,
  KeyframeCapture,
  MetricResult,
  PlayerProfile,
  PoseFrameSample,
} from '@/types';

const SPEED_OPTIONS = [0.25, 0.5, 1] as const;

export default function AnalyzePage() {
  const [profile, setProfile] = useState<PlayerProfile>(DEFAULT_PROFILE);
  const [aimStats, setAimStats] = useState<AimQuizStats>(DEFAULT_AIM_QUIZ_STATS);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string>('');
  const [duration, setDuration] = useState<number>(0);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [showSkeleton, setShowSkeleton] = useState<boolean>(true);
  const [showGuides, setShowGuides] = useState<boolean>(true);

  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [progress, setProgress] = useState<number>(0);
  const [progressLabel, setProgressLabel] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  const [samples, setSamples] = useState<PoseFrameSample[]>([]);
  const [analysis, setAnalysis] = useState<AnalysisSession | null>(null);
  const [keyframes, setKeyframes] = useState<KeyframeCapture[]>([]);
  const [saveKeyframes, setSaveKeyframes] = useState<boolean>(true);
  const [sessionLabel, setSessionLabel] = useState<string>('');
  const [savedNotice, setSavedNotice] = useState<{ trimmed: boolean } | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setProfile(getProfile());
    setAimStats(getAimQuizStats());
    const sync = () => {
      setProfile(getProfile());
      setAimStats(getAimQuizStats());
    };
    window.addEventListener('blackball-profile-updated', sync);
    return () => window.removeEventListener('blackball-profile-updated', sync);
  }, []);

  // Revoke object URL on unmount or when replaced to keep memory clean
  useEffect(() => {
    return () => {
      if (videoUrl) URL.revokeObjectURL(videoUrl);
    };
  }, [videoUrl]);

  const renderOverlayForTime = useCallback(
    (timeSec: number) => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas) return;

      const rect = video.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      if (canvas.width !== Math.round(rect.width) || canvas.height !== Math.round(rect.height)) {
        canvas.width = Math.round(rect.width);
        canvas.height = Math.round(rect.height);
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const sample = findNearestPoseSample(samples, timeSec);
      drawPoseOverlay(ctx, canvas.width, canvas.height, sample, profile, {
        showSkeleton,
        showGuides,
      });
    },
    [samples, profile, showSkeleton, showGuides]
  );

  useEffect(() => {
    renderOverlayForTime(currentTime);
  }, [currentTime, renderOverlayForTime]);

  useEffect(() => {
    const onResize = () => renderOverlayForTime(videoRef.current?.currentTime ?? currentTime);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [renderOverlayForTime, currentTime]);

  // Smooth RAF overlay sync while playing
  useEffect(() => {
    if (!isPlaying) return;
    let rafId = 0;
    const tick = () => {
      const video = videoRef.current;
      if (video) {
        setCurrentTime(video.currentTime);
        renderOverlayForTime(video.currentTime);
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [isPlaying, renderOverlayForTime]);

  const resetVideo = () => {
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    setVideoUrl(null);
    setFileName('');
    setDuration(0);
    setCurrentTime(0);
    setIsPlaying(false);
    setSamples([]);
    setAnalysis(null);
    setKeyframes([]);
    setSavedNotice(null);
    setError(null);
    setProgress(0);
    setProgressLabel('');
    setSessionLabel('');
  };

  const handleFileSelected = (file: File | null) => {
    if (!file) return;
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    const url = URL.createObjectURL(file);
    setVideoUrl(url);
    setFileName(file.name);
    setSamples([]);
    setAnalysis(null);
    setKeyframes([]);
    setSavedNotice(null);
    setError(null);
    setCurrentTime(0);
    setIsPlaying(false);
  };

  const handleLoadedMetadata = () => {
    const video = videoRef.current;
    if (!video) return;
    setDuration(video.duration || 0);
    video.playbackRate = playbackRate;
    renderOverlayForTime(0);
  };

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      void video.play();
    } else {
      video.pause();
    }
  };

  const changeSpeed = (rate: number) => {
    setPlaybackRate(rate);
    if (videoRef.current) videoRef.current.playbackRate = rate;
  };

  const stepFrame = (deltaFrames: number) => {
    const video = videoRef.current;
    if (!video) return;
    video.pause();
    const target = Math.max(0, Math.min(duration, video.currentTime + deltaFrames * (1 / 30)));
    video.currentTime = target;
    setCurrentTime(target);
    renderOverlayForTime(target);
  };

  const jumpTo = (sec: number) => {
    const video = videoRef.current;
    if (!video) return;
    video.pause();
    const target = Math.max(0, Math.min(duration, sec));
    video.currentTime = target;
    setCurrentTime(target);
    renderOverlayForTime(target);
  };

  const handleRunAnalysis = async () => {
    const video = videoRef.current;
    if (!video || isAnalyzing) return;

    setError(null);
    setSavedNotice(null);
    setIsAnalyzing(true);
    setProgress(0.04);
    setProgressLabel('Chargement du modèle IA MediaPipe…');

    try {
      const landmarker = await initPoseLandmarker();
      setProgress(0.14);
      setProgressLabel('Scan biomécanique image par image…');

      const timeline = await extractPoseTimeline(video, landmarker, (ratio, label) => {
        setProgress(0.14 + ratio * 0.72);
        setProgressLabel(label);
      });

      setProgressLabel('Calcul des métriques et du diagnostic…');
      setProgress(0.9);
      const result = analyzePoseSequence(timeline, profile, video.duration || duration);

      setProgressLabel('Capture des 3 instants clés annotés…');
      setProgress(0.95);
      const captures = await captureAnnotatedKeyframes(
        video,
        timeline,
        result.timestamps,
        profile
      );

      setSamples(timeline);
      setAnalysis(result);
      setKeyframes(captures);
      setProgress(1);
      setProgressLabel('Analyse terminée');

      // Jump video to the detected aim/pause frame
      jumpTo(result.timestamps.aimPauseSec);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Une erreur est survenue lors de l’analyse locale de la vidéo.'
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleSaveSession = () => {
    if (!analysis) return;
    const toSave: AnalysisSession = {
      ...analysis,
      label: sessionLabel.trim() || undefined,
      keyframes: saveKeyframes ? keyframes : [],
    };
    const { trimmedKeyframes } = saveSession(toSave);
    setSavedNotice({ trimmed: trimmedKeyframes });
  };

  const totalKeyframesKb =
    Math.round(keyframes.reduce((acc, kf) => acc + kf.approxKb, 0) * 10) / 10;

  const metricList: MetricResult[] = analysis
    ? [
        analysis.metrics.elbowStability,
        analysis.metrics.headTilt,
        analysis.metrics.pauseTempo,
        analysis.metrics.finalStatue,
      ]
    : [];

  const videoCheckpoints = analysis
    ? evaluateCheckpoints(profile, [analysis], aimStats).filter((c) => c.source === 'video')
    : [];
  const okVideoPoints = videoCheckpoints.filter((c) => c.status === 'ok');
  const workVideoPoints = videoCheckpoints.filter((c) => c.status !== 'ok');
  const generatedForVideo = analysis
    ? generatePersonalizedDrills(profile, [analysis], aimStats, 0).filter(
        (d) => d.priority === 'high' || d.priority === 'medium'
      )
    : [];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-cuegold-400">
            Vision par ordinateur côté client
          </p>
          <h1 className="mt-1 text-2xl font-bold text-white">Analyse Vidéo IA</h1>
        </div>
        <div className="inline-flex items-center gap-1.5 rounded-full border border-felt-700/80 bg-felt-950/80 px-3 py-1.5 text-xs text-emerald-300">
          <ShieldCheck className="h-4 w-4 shrink-0" />
          100 % local · Vidéo jamais envoyée ni stockée
        </div>
      </div>

      {/* Upload zone */}
      {!videoUrl && (
        <section className="card-felt p-6 sm:p-10 text-center">
          <input
            ref={fileInputRef}
            type="file"
            accept="video/mp4,video/quicktime,video/webm,video/*"
            className="hidden"
            onChange={(e) => handleFileSelected(e.target.files?.[0] ?? null)}
          />
          <input
            ref={cameraInputRef}
            type="file"
            accept="video/*"
            capture="environment"
            className="hidden"
            onChange={(e) => handleFileSelected(e.target.files?.[0] ?? null)}
          />

          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-cuegold-500/40 bg-felt-800/80 text-cuegold-400 shadow-glow">
            <Upload className="h-8 w-8" />
          </div>
          <h2 className="mt-4 text-lg font-bold text-white">
            Importez ou filmez votre coup de billard
          </h2>
          <p className="mx-auto mt-2 max-w-lg text-sm text-slate-300">
            Idéalement : filmez une séquence de 4 à 8 secondes de côté ou légèrement de 3/4 arrière
            (tête, épaules, coude et poignet arrière bien visibles), en gardant la position 2 s après l’impact.
          </p>

          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="btn-gold"
            >
              <Upload className="h-4 w-4" />
              Importer une vidéo (MP4 / MOV / WebM)
            </button>
            <button
              type="button"
              onClick={() => cameraInputRef.current?.click()}
              className="btn-secondary"
            >
              <Camera className="h-4 w-4" />
              Filmer depuis le téléphone
            </button>
          </div>
          <p className="mt-4 text-xs text-slate-400">
            Profil actif : Œil directeur{' '}
            <strong className="text-slate-200">
              {profile.dominantEye === 'left' ? 'gauche' : 'droit'}
            </strong>
            {' · '}Bras{' '}
            <strong className="text-slate-200">
              {profile.shootingHand === 'left' ? 'gaucher' : 'droitier'}
            </strong>
            {' · '}
            <Link href="/settings" className="text-cuegold-400 underline hover:text-cuegold-300">
              Modifier
            </Link>
          </p>
        </section>
      )}

      {/* Video Player + Canvas Overlay */}
      {videoUrl && (
        <section className="card-surface overflow-hidden p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="truncate text-xs font-medium text-slate-300">
              Vidéo en mémoire vive : <span className="text-white">{fileName}</span>
            </p>
            <button type="button" onClick={resetVideo} className="btn-secondary px-3 py-1.5 text-xs">
              <RotateCcw className="h-3.5 w-3.5" />
              Nouvelle vidéo
            </button>
          </div>

          <div className="relative mx-auto overflow-hidden rounded-xl border border-anthracite-700 bg-black">
            <video
              ref={videoRef}
              src={videoUrl}
              playsInline
              muted
              onLoadedMetadata={handleLoadedMetadata}
              onTimeUpdate={() => {
                if (videoRef.current && !isPlaying) {
                  setCurrentTime(videoRef.current.currentTime);
                }
              }}
              onPlay={() => setIsPlaying(true)}
              onPause={() => setIsPlaying(false)}
              onEnded={() => setIsPlaying(false)}
              className="max-h-[62vh] w-full object-contain"
            />
            <canvas
              ref={canvasRef}
              className="pointer-events-none absolute inset-0 h-full w-full"
            />
          </div>

          {/* Timeline + keyframe markers */}
          <div className="space-y-2">
            <div className="relative flex items-center">
              <input
                type="range"
                min={0}
                max={duration || 1}
                step={0.01}
                value={currentTime}
                onChange={(e) => jumpTo(Number(e.target.value))}
                className="cue-slider w-full"
                aria-label="Position de lecture"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
              <span className="tabular-nums">
                {currentTime.toFixed(2).replace('.', ',')} s /{' '}
                {duration.toFixed(2).replace('.', ',')} s
              </span>
              {analysis && (
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => jumpTo(analysis.timestamps.aimPauseSec)}
                    className="rounded-md border border-cuegold-500/40 bg-cuegold-500/10 px-2 py-0.5 text-[11px] font-medium text-cuegold-400 hover:bg-cuegold-500/20"
                  >
                    Pause ({analysis.timestamps.aimPauseSec.toFixed(1).replace('.', ',')} s)
                  </button>
                  <button
                    type="button"
                    onClick={() => jumpTo(analysis.timestamps.impactSec)}
                    className="rounded-md border border-rose-500/40 bg-rose-500/10 px-2 py-0.5 text-[11px] font-medium text-rose-300 hover:bg-rose-500/20"
                  >
                    Impact ({analysis.timestamps.impactSec.toFixed(1).replace('.', ',')} s)
                  </button>
                  <button
                    type="button"
                    onClick={() => jumpTo(analysis.timestamps.statueSec)}
                    className="rounded-md border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-300 hover:bg-emerald-500/20"
                  >
                    Statue ({analysis.timestamps.statueSec.toFixed(1).replace('.', ',')} s)
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Playback & overlay controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => stepFrame(-1)}
                className="btn-secondary px-2.5 py-2"
                title="Image précédente"
              >
                <SkipBack className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={togglePlay}
                className="btn-secondary px-4 py-2"
              >
                {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                <span>{isPlaying ? 'Pause' : 'Lire'}</span>
              </button>
              <button
                type="button"
                onClick={() => stepFrame(1)}
                className="btn-secondary px-2.5 py-2"
                title="Image suivante"
              >
                <SkipForward className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {SPEED_OPTIONS.map((rate) => (
                <button
                  key={rate}
                  type="button"
                  onClick={() => changeSpeed(rate)}
                  className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold tabular-nums transition ${
                    playbackRate === rate
                      ? 'border-cuegold-500 bg-felt-800 text-cuegold-400'
                      : 'border-anthracite-700 bg-anthracite-950 text-slate-400 hover:text-white'
                  }`}
                >
                  {rate}x
                </button>
              ))}
              <button
                type="button"
                onClick={() => setShowSkeleton((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                  showSkeleton
                    ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-300'
                    : 'border-anthracite-700 bg-anthracite-950 text-slate-400'
                }`}
              >
                <Eye className="h-3.5 w-3.5" />
                Squelette
              </button>
              <button
                type="button"
                onClick={() => setShowGuides((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                  showGuides
                    ? 'border-cuegold-500/60 bg-cuegold-500/15 text-cuegold-400'
                    : 'border-anthracite-700 bg-anthracite-950 text-slate-400'
                }`}
              >
                <Ruler className="h-3.5 w-3.5" />
                Repères
              </button>
            </div>
          </div>

          {/* Launch AI Analysis CTA */}
          <div className="border-t border-anthracite-700/70 pt-4">
            {isAnalyzing ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-300">
                  <span className="flex items-center gap-2">
                    <Loader2 className="h-4 w-4 animate-spin text-cuegold-400" />
                    {progressLabel}
                  </span>
                  <span className="font-semibold tabular-nums text-cuegold-400">
                    {Math.round(progress * 100)} %
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-anthracite-800">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-felt-600 via-emerald-400 to-cuegold-400 transition-all duration-200"
                    style={{ width: `${Math.round(progress * 100)}%` }}
                  />
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-slate-400">
                  {samples.length > 0
                    ? `${samples.length} postures extraites en mémoire vive.`
                    : 'Lancez la détection MediaPipe pour calculer votre score et vos 4 métriques.'}
                </p>
                <button
                  type="button"
                  onClick={handleRunAnalysis}
                  className="btn-gold"
                >
                  <Sparkles className="h-4 w-4" />
                  {analysis ? 'Relancer l’analyse IA' : 'Lancer l’analyse IA'}
                </button>
              </div>
            )}
          </div>

          {error && (
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-sm text-rose-200">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
              <p>{error}</p>
            </div>
          )}
        </section>
      )}

      {/* Diagnostic report */}
      {analysis && (
        <div className="space-y-6">
          {/* Global Score + OK / To-Work summary */}
          <section className="card-felt flex flex-col gap-5 p-5 sm:p-6">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-5">
                <ScoreBadge score={analysis.overallScore} size="lg" />
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-cuegold-400">
                    Validation par la vidéo
                  </p>
                  <h2 className="mt-1 text-xl font-bold text-white">
                    {okVideoPoints.length} point{okVideoPoints.length > 1 ? 's' : ''} OK ·{' '}
                    {workVideoPoints.length} à travailler
                  </h2>
                  <p className="mt-1 text-sm text-slate-300">
                    Analysé pour un joueur{' '}
                    {profile.shootingHand === 'left' ? 'gaucher' : 'droitier'} (œil directeur{' '}
                    {profile.dominantEye === 'left' ? 'gauche' : 'droit'}).
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {videoCheckpoints.map((cp) => {
                const isOk = cp.status === 'ok';
                const isImprove = cp.status === 'improve';
                return (
                  <div
                    key={cp.id}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${
                      isOk
                        ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                        : isImprove
                          ? 'border-amber-400/40 bg-amber-400/10 text-amber-200'
                          : 'border-rose-500/40 bg-rose-500/10 text-rose-200'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-white">{cp.shortLabel}</p>
                      {cp.isSelectedGoal && (
                        <p className="text-[10px] uppercase tracking-wide opacity-80">Objectif actif</p>
                      )}
                    </div>
                    <span className="shrink-0 font-bold">
                      {isOk ? 'OK' : isImprove ? 'À améliorer' : 'Non OK'}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>

          {/* 4 Metric cards */}
          <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {metricList.map((metric) => {
              const badgeClass =
                metric.status === 'good'
                  ? 'badge-good'
                  : metric.status === 'warning'
                    ? 'badge-warning'
                    : 'badge-critical';
              const statusText =
                metric.status === 'good'
                  ? 'Validé'
                  : metric.status === 'warning'
                    ? 'À améliorer'
                    : 'Critique';

              return (
                <article key={metric.key} className="card-surface p-5 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold text-white">{metric.label}</p>
                      <p className="mt-0.5 text-xs text-slate-400">
                        Cible recommandée : {metric.targetLabel}
                      </p>
                    </div>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${badgeClass}`}
                    >
                      {statusText}
                    </span>
                  </div>

                  <div className="flex items-baseline gap-3">
                    <span className="text-2xl font-bold tabular-nums text-white">
                      {metric.displayValue}
                    </span>
                    <span className="text-xs font-medium text-slate-400">
                      Score {metric.score}/100
                    </span>
                  </div>

                  <p className="text-xs leading-relaxed text-slate-300">{metric.summary}</p>
                  <p className="rounded-lg border border-anthracite-700/70 bg-anthracite-950/70 p-2.5 text-xs text-cuegold-400/95">
                    {metric.advice}
                  </p>
                </article>
              );
            })}
          </section>

          {/* Dynamically generated drills */}
          <section className="card-surface p-5 sm:p-6">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-lg font-bold text-white">
                  Exercices générés par l’application
                </h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  Créés automatiquement pour corriger les points non validés par cette vidéo.
                </p>
              </div>
              <Link href="/drills" className="btn-secondary px-3.5 py-2 text-xs">
                Ouvrir mon programme généré
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {generatedForVideo.length > 0 ? (
              <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                {generatedForVideo.map((drill) => (
                  <Link
                    key={drill.id}
                    href={drill.checkpoint === 'aiming' ? '/drills' : `/drills?fault=${drill.checkpoint}`}
                    className="group rounded-xl border border-anthracite-700/80 bg-anthracite-950/70 p-4 transition hover:border-cuegold-500/70"
                  >
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-cuegold-400">
                      {drill.badgeLabel} · {drill.durationMinutes} min
                    </p>
                    <h3 className="mt-1 text-sm font-bold text-white group-hover:text-cuegold-400 transition">
                      {drill.title}
                    </h3>
                    <p className="mt-1.5 text-xs text-slate-400 line-clamp-3">{drill.reason}</p>
                    <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-emerald-300">
                      Voir l’exercice généré <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </Link>
                ))}
              </div>
            ) : (
              <div className="mt-4 rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-4 text-sm text-emerald-200">
                Tous les points vidéo sont validés OK ! Retrouvez vos exercices de maintien dans l’onglet Exercices.
              </div>
            )}
          </section>

          {/* Save lightweight session + 3 keyframes */}
          <section className="card-surface p-5 sm:p-6 space-y-4">
            <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-lg font-bold text-white">Sauvegarder dans mon historique</h2>
                <p className="text-xs text-slate-400">
                  Seules les métriques chiffrées (JSON) et éventuellement les 3 captures annotées légères sont conservées.
                </p>
              </div>
              {keyframes.length > 0 && (
                <span className="text-xs font-medium text-emerald-300">
                  Poids des 3 captures : ~{totalKeyframesKb.toFixed(1).replace('.', ',')} Ko
                </span>
              )}
            </div>

            <div>
              <label htmlFor="session-label" className="block text-xs font-medium text-slate-300">
                Nom de la séance (optionnel)
              </label>
              <input
                id="session-label"
                type="text"
                value={sessionLabel}
                onChange={(e) => setSessionLabel(e.target.value)}
                placeholder="Ex. Travail pause 1 s — Coup droit bande"
                className="mt-1 w-full rounded-xl border border-anthracite-700 bg-anthracite-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-cuegold-500 focus:outline-none"
              />
            </div>

            {keyframes.length > 0 && (
              <div className="space-y-3">
                <label className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-200">
                  <input
                    type="checkbox"
                    checked={saveKeyframes}
                    onChange={(e) => setSaveKeyframes(e.target.checked)}
                    className="h-4 w-4 rounded border-anthracite-700 bg-anthracite-950 text-cuegold-500 focus:ring-cuegold-500"
                  />
                  <span>
                    Enregistrer les 3 captures clés annotées (Visée, Impact, Statue) pour la vue Avant / Après
                  </span>
                </label>

                <div
                  className={`grid grid-cols-1 gap-3 sm:grid-cols-3 transition ${
                    saveKeyframes ? 'opacity-100' : 'opacity-40'
                  }`}
                >
                  {keyframes.map((kf) => (
                    <div
                      key={kf.phase}
                      className="overflow-hidden rounded-xl border border-anthracite-700/80 bg-anthracite-950"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={kf.dataUrl}
                        alt={kf.label}
                        className="aspect-video w-full object-cover"
                      />
                      <div className="flex items-center justify-between px-2.5 py-1.5 text-[11px] text-slate-400">
                        <span className="font-semibold text-slate-200">{kf.label}</span>
                        <span>{kf.approxKb.toFixed(1).replace('.', ',')} Ko</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              {savedNotice ? (
                <div className="flex flex-wrap items-center gap-3 text-sm text-emerald-300">
                  <CheckCircle2 className="h-5 w-5" />
                  <span>
                    Séance enregistrée localement
                    {savedNotice.trimmed
                      ? ' (anciennes vignettes allégées pour libérer de l’espace).'
                      : ' !'}
                  </span>
                  <Link href="/" className="font-semibold text-cuegold-400 underline">
                    Voir le tableau de bord
                  </Link>
                </div>
              ) : (
                <button type="button" onClick={handleSaveSession} className="btn-gold">
                  <Save className="h-4 w-4" />
                  Enregistrer la séance
                </button>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
