import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Mic,
  Square,
  Pause,
  Play,
  Upload,
  Trash2,
  RotateCcw,
  Sparkles,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  AlertTriangle,
  HardDrive,
  CheckCircle2
} from 'lucide-react';

const MAX_DURATION_SEC = 300; // 5 minutos
const MAX_AUDIO_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB
const VU_BAR_COUNT = 16;

const EXEMPLOS_CLINICOS = [
  {
    titulo: 'Achados dinâmicos (fora da foto)',
    texto: '“Lama biliar móvel à mudança de decúbito, peristaltismo intestinal reduzido em jejuno.”'
  },
  {
    titulo: 'Órgãos não fotografados',
    texto: '“Adrenais não visualizadas por intensa interposição gasosa; pâncreas com discreta dor à palpação.”'
  },
  {
    titulo: 'Suspeita clínica & paciente',
    texto: '“Paciente Thor, macho castrado há 2 anos, histórico de vômitos há 3 dias, suspeita de pancreatite.”'
  }
];

function formatTime(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

function formatSize(bytes) {
  if (!bytes) return '0 KB';
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function pickSupportedAudioMime() {
  if (typeof window === 'undefined' || typeof window.MediaRecorder === 'undefined') {
    return '';
  }
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus'
  ];
  for (const mime of candidates) {
    if (window.MediaRecorder.isTypeSupported && window.MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return '';
}

function extensionForMime(mime) {
  const m = String(mime || '').toLowerCase();
  if (m.includes('mp4') || m.includes('m4a')) return 'm4a';
  if (m.includes('ogg')) return 'ogg';
  if (m.includes('wav')) return 'wav';
  if (m.includes('mpeg') || m.includes('mp3')) return 'mp3';
  return 'webm';
}

export default function AudioRecorderInput({
  darkMode = true,
  audioFile = null,
  audioMeta = null,
  disabled = false,
  onChangeAudio,
  onStartTour,
  onToast
}) {
  // 'idle' | 'recording' | 'paused'
  const [recState, setRecState] = useState('idle');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [vuLevels, setVuLevels] = useState(() => Array(VU_BAR_COUNT).fill(0.14));
  const [silenceWarning, setSilenceWarning] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [examplesOpen, setExamplesOpen] = useState(false);

  // Mini player state
  const [audioUrl, setAudioUrl] = useState('');
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(audioMeta?.durationSec || 0);
  const [playbackRate, setPlaybackRate] = useState(1);

  const fileInputRef = useRef(null);
  const audioElRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const mediaStreamRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);
  const audioCtxRef = useRef(null);
  const analyserRef = useRef(null);
  const rafRef = useRef(null);
  const silenceSinceRef = useRef(null);
  const elapsedRef = useRef(0);
  const startedAtRef = useRef(0);
  const accumulatedMsRef = useRef(0);
  const lastVuUpdateRef = useRef(0);
  const discardingRef = useRef(false);

  // Sync object URL whenever audioFile changes
  useEffect(() => {
    if (!audioFile) {
      setAudioUrl('');
      setIsPlaying(false);
      setCurrentTime(0);
      setDuration(0);
      return undefined;
    }
    const url = URL.createObjectURL(audioFile);
    setAudioUrl(url);
    if (audioMeta?.durationSec) {
      setDuration(audioMeta.durationSec);
    }
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [audioFile, audioMeta?.durationSec]);

  const cleanupRecordingResources = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    if (audioCtxRef.current) {
      try {
        audioCtxRef.current.close();
      } catch (_) {}
      audioCtxRef.current = null;
      analyserRef.current = null;
    }
    mediaRecorderRef.current = null;
    silenceSinceRef.current = null;
    setSilenceWarning(false);
    setVuLevels(Array(VU_BAR_COUNT).fill(0.14));
  }, []);

  useEffect(() => {
    return () => cleanupRecordingResources();
  }, [cleanupRecordingResources]);

  const stopRecording = useCallback((discard = false) => {
    discardingRef.current = discard;
    const mr = mediaRecorderRef.current;
    if (mr && mr.state !== 'inactive') {
      try {
        mr.stop();
      } catch (_) {
        cleanupRecordingResources();
        setRecState('idle');
      }
    } else {
      cleanupRecordingResources();
      setRecState('idle');
    }
  }, [cleanupRecordingResources]);

  const startVuLoop = useCallback((analyser) => {
    const data = new Uint8Array(analyser.frequencyBinCount);
    lastVuUpdateRef.current = 0;
    const tick = (now) => {
      if (!analyserRef.current) return;
      // Throttle de ~65ms (~15fps) para poupar CPU/bateria no celular sem perder fluidez visual
      if (now - lastVuUpdateRef.current >= 65) {
        lastVuUpdateRef.current = now;
        analyser.getByteFrequencyData(data);
        const step = Math.max(1, Math.floor(data.length / VU_BAR_COUNT));
        let sum = 0;
        const bars = [];
        for (let i = 0; i < VU_BAR_COUNT; i += 1) {
          const val = data[i * step] || 0;
          sum += val;
          bars.push(Math.max(0.14, Math.min(1, val / 190)));
        }
        const avg = sum / VU_BAR_COUNT;
        setVuLevels(bars);

        // Alerta gentil se o microfone ficar mudo por > 4s durante gravação ativa
        if (mediaRecorderRef.current?.state === 'recording') {
          if (avg < 5) {
            if (!silenceSinceRef.current) silenceSinceRef.current = Date.now();
            else if (Date.now() - silenceSinceRef.current > 4000) {
              setSilenceWarning(true);
            }
          } else {
            silenceSinceRef.current = null;
            setSilenceWarning(false);
          }
        }
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  }, []);

  const startRecording = useCallback(async () => {
    if (disabled) return;
    setErrorMsg('');
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof window.MediaRecorder === 'undefined') {
      setErrorMsg('Seu navegador não suporta gravação direta. Use o botão "Enviar arquivo" ao lado.');
      return;
    }
    if (audioElRef.current && !audioElRef.current.paused) {
      audioElRef.current.pause();
      setIsPlaying(false);
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      const mime = pickSupportedAudioMime();
      const options = mime ? { mimeType: mime } : undefined;
      const recorder = new window.MediaRecorder(stream, options);
      mediaRecorderRef.current = recorder;
      chunksRef.current = [];
      discardingRef.current = false;
      accumulatedMsRef.current = 0;
      startedAtRef.current = Date.now();
      elapsedRef.current = 0;
      setElapsedSec(0);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const wasDiscarded = discardingRef.current;
        const totalMs =
          accumulatedMsRef.current + (startedAtRef.current ? Math.max(0, Date.now() - startedAtRef.current) : 0);
        const finalDuration = Math.max(elapsedRef.current, Math.round(totalMs / 1000));
        startedAtRef.current = 0;
        accumulatedMsRef.current = 0;
        const resolvedMime = recorder.mimeType || mime || 'audio/webm';
        const chunks = [...chunksRef.current];
        cleanupRecordingResources();
        setRecState('idle');

        if (wasDiscarded || chunks.length === 0) return;

        const blob = new Blob(chunks, { type: resolvedMime });
        if (blob.size > MAX_AUDIO_SIZE_BYTES) {
          setErrorMsg('A gravação excedeu 15 MB. Grave um resumo mais curto (até 5 min).');
          return;
        }
        const ext = extensionForMime(resolvedMime);
        const fileName = `resumo_clinico_${Date.now()}.${ext}`;
        const file = new File([blob], fileName, {
          type: resolvedMime,
          lastModified: Date.now()
        });
        if (onChangeAudio) {
          onChangeAudio(file, {
            durationSec: finalDuration,
            source: 'mic',
            savedOffline: false
          });
        }
        if (onToast) onToast('Áudio clínico anexado ao exame.');
      };

      // Web Audio API VU meter
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          const src = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 64;
          src.connect(analyser);
          audioCtxRef.current = ctx;
          analyserRef.current = analyser;
          startVuLoop(analyser);
        }
      } catch (_) {}

      recorder.start(250);
      setRecState('recording');

      timerRef.current = setInterval(() => {
        if (mediaRecorderRef.current?.state === 'recording') {
          const totalMs =
            accumulatedMsRef.current + (startedAtRef.current ? Math.max(0, Date.now() - startedAtRef.current) : 0);
          const sec = Math.floor(totalMs / 1000);
          elapsedRef.current = sec;
          setElapsedSec(sec);
          if (sec >= MAX_DURATION_SEC) {
            stopRecording(false);
          }
        }
      }, 250);
    } catch (err) {
      cleanupRecordingResources();
      if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
        setErrorMsg('Permissão de microfone bloqueada. Libere o microfone no navegador ou envie um arquivo de áudio.');
      } else {
        setErrorMsg('Não foi possível acessar o microfone. Verifique o dispositivo ou envie um arquivo de áudio.');
      }
    }
  }, [disabled, cleanupRecordingResources, onChangeAudio, onToast, startVuLoop, stopRecording]);

  const togglePauseRecording = useCallback(() => {
    const mr = mediaRecorderRef.current;
    if (!mr) return;
    if (mr.state === 'recording' && typeof mr.pause === 'function') {
      if (startedAtRef.current) {
        accumulatedMsRef.current += Math.max(0, Date.now() - startedAtRef.current);
        startedAtRef.current = 0;
      }
      mr.pause();
      setRecState('paused');
    } else if (mr.state === 'paused' && typeof mr.resume === 'function') {
      startedAtRef.current = Date.now();
      mr.resume();
      setRecState('recording');
    }
  }, []);

  // Atalho de teclado Alt + R para iniciar/concluir gravação
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (disabled) return;
      if (e.altKey && (e.key === 'r' || e.key === 'R')) {
        const tag = (e.target?.tagName || '').toLowerCase();
        if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
        e.preventDefault();
        if (recState === 'idle') {
          startRecording();
        } else {
          stopRecording(false);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [disabled, recState, startRecording, stopRecording]);

  const handleFileUpload = (e) => {
    setErrorMsg('');
    const file = e.target.files?.[0];
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (!file) return;
    if (file.size > MAX_AUDIO_SIZE_BYTES) {
      setErrorMsg('O arquivo excede o limite de 15 MB. Selecione um áudio menor.');
      return;
    }
    if (onChangeAudio) {
      onChangeAudio(file, {
        durationSec: 0,
        source: 'upload',
        savedOffline: false
      });
    }
    if (onToast) onToast('Arquivo de áudio anexado ao exame.');
  };

  const handleRemoveAudio = () => {
    setErrorMsg('');
    if (audioElRef.current) {
      audioElRef.current.pause();
    }
    setIsPlaying(false);
    setCurrentTime(0);
    if (onChangeAudio) onChangeAudio(null, null);
  };

  const togglePlay = () => {
    const el = audioElRef.current;
    if (!el) return;
    if (el.paused) {
      el.playbackRate = playbackRate;
      el.play().then(() => setIsPlaying(true)).catch(() => {});
    } else {
      el.pause();
      setIsPlaying(false);
    }
  };

  const cyclePlaybackRate = () => {
    const next = playbackRate === 1 ? 1.5 : playbackRate === 1.5 ? 2 : 1;
    setPlaybackRate(next);
    if (audioElRef.current) {
      audioElRef.current.playbackRate = next;
    }
  };

  const isRecording = recState === 'recording' || recState === 'paused';
  const hasAudio = Boolean(audioFile) && !isRecording;

  return (
    <div
      data-tour="audio-card"
      className={`relative z-10 mt-4 rounded-2xl border p-3.5 sm:p-4 transition-all ${
        isRecording
          ? darkMode
            ? 'bg-[#121D27] border-rose-500/45 shadow-lg shadow-rose-950/20'
            : 'bg-rose-50/60 border-rose-300 shadow-sm'
          : hasAudio
          ? darkMode
            ? 'bg-[#0C1B25] border-[#00D296]/40 shadow-sm'
            : 'bg-emerald-50/50 border-[#0D5C56]/30 shadow-sm'
          : darkMode
          ? 'bg-[#0B1620]/95 border-[#1E3545] hover:border-[#2C4B61]'
          : 'bg-[#F5F9FA] border-slate-200 hover:border-slate-300'
      }`}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="audio/*,.mp3,.m4a,.mp4,.wav,.ogg,.opus,.webm,.aac"
        onChange={handleFileUpload}
        className="hidden"
      />

      {/* Cabeçalho explicativo */}
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="flex items-start gap-2.5 min-w-0 flex-1">
          <div
            className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
              isRecording
                ? 'bg-rose-500/15 text-rose-400 animate-pulse'
                : hasAudio
                ? darkMode
                  ? 'bg-[#00D296]/15 text-[#00D296]'
                  : 'bg-[#0D5C56]/10 text-[#0D5C56]'
                : darkMode
                ? 'bg-[#00D296]/12 text-[#00D296]'
                : 'bg-[#0D5C56]/10 text-[#0D5C56]'
            }`}
          >
            <Mic className="w-4 h-4" />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`text-xs sm:text-[13px] font-extrabold tracking-tight ${
                  darkMode ? 'text-white' : 'text-[#0A141D]'
                }`}
              >
                Áudio clínico auxiliar
              </span>
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                  darkMode
                    ? 'bg-[#00D296]/15 text-[#00D296] border border-[#00D296]/25'
                    : 'bg-[#0D5C56]/10 text-[#0D5C56] border border-[#0D5C56]/20'
                }`}
              >
                <Sparkles className="w-2.5 h-2.5" />
                Laudo mais preciso
              </span>
              <span
                className={`text-[10px] font-semibold ${
                  darkMode ? 'text-slate-400' : 'text-[#637692]'
                }`}
              >
                Opcional · ~30s
              </span>
            </div>

            <p
              className={`text-[11px] sm:text-xs mt-1 leading-relaxed ${
                darkMode ? 'text-slate-300/85' : 'text-[#52657A]'
              }`}
            >
              Não precisa ditar o laudo inteiro — fale apenas{' '}
              <strong className={darkMode ? 'text-slate-100' : 'text-[#0A141D]'}>
                achados dinâmicos, suspeita clínica ou órgãos sem foto
              </strong>{' '}
              para a IA cruzar com as capturas acima.
            </p>
          </div>
        </div>

        {/* Ações rápidas do cabeçalho (exemplos + tour) */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            data-tour="audio-examples"
            onClick={() => setExamplesOpen((v) => !v)}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition ${
              examplesOpen
                ? darkMode
                  ? 'bg-[#00D296]/15 border-[#00D296]/40 text-[#00D296]'
                  : 'bg-[#0D5C56]/10 border-[#0D5C56]/30 text-[#0D5C56]'
                : darkMode
                ? 'bg-[#0F1C26] border-[#1E3545] text-slate-300 hover:text-white hover:border-slate-600'
                : 'bg-white border-slate-200 text-[#52657A] hover:text-[#0A141D]'
            }`}
          >
            <span>O que falar?</span>
            {examplesOpen ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>

          {typeof onStartTour === 'function' && (
            <button
              type="button"
              onClick={onStartTour}
              title="Ver passo a passo de como usar o áudio clínico"
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition ${
                darkMode
                  ? 'bg-[#0F1C26] border-[#1E3545] text-slate-300 hover:text-[#00D296] hover:border-[#00D296]/40'
                  : 'bg-white border-slate-200 text-[#52657A] hover:text-[#0D5C56] hover:border-[#0D5C56]/30'
              }`}
            >
              <HelpCircle className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Passo a passo</span>
            </button>
          )}
        </div>
      </div>

      {/* Gaveta colapsável: "O que falar no áudio?" */}
      {examplesOpen && (
        <div
          className={`mt-3 grid grid-cols-1 sm:grid-cols-3 gap-2 pt-3 border-t ${
            darkMode ? 'border-[#1E3545]' : 'border-slate-200'
          }`}
        >
          {EXEMPLOS_CLINICOS.map((ex) => (
            <div
              key={ex.titulo}
              className={`rounded-xl p-2.5 border text-[11px] leading-relaxed ${
                darkMode
                  ? 'bg-[#0F1C26] border-[#1E3545] text-slate-300'
                  : 'bg-white border-slate-200 text-[#52657A]'
              }`}
            >
              <p
                className={`font-extrabold mb-0.5 ${
                  darkMode ? 'text-[#00D296]' : 'text-[#0D5C56]'
                }`}
              >
                {ex.titulo}
              </p>
              <p className="italic">{ex.texto}</p>
            </div>
          ))}
        </div>
      )}

      {/* ESTADO 1: IDLE (sem áudio anexado) */}
      {!isRecording && !hasAudio && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={disabled}
              onClick={startRecording}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-extrabold transition shadow-sm ${
                disabled
                  ? 'opacity-50 cursor-not-allowed bg-slate-700 text-slate-400'
                  : darkMode
                  ? 'bg-[#00D296] text-[#052925] hover:brightness-110'
                  : 'bg-[#0D5C56] text-white hover:brightness-110'
              }`}
            >
              <Mic className="w-3.5 h-3.5" />
              <span>Gravar resumo</span>
              <kbd
                className={`hidden sm:inline-block px-1.5 py-0.5 rounded text-[9px] font-bold ${
                  darkMode ? 'bg-[#052925]/20 text-[#052925]' : 'bg-white/20 text-white'
                }`}
              >
                Alt+R
              </kbd>
            </button>

            <button
              type="button"
              disabled={disabled}
              onClick={() => fileInputRef.current?.click()}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition ${
                disabled
                  ? 'opacity-50 cursor-not-allowed'
                  : darkMode
                  ? 'bg-[#0F1C26] border-[#1E3545] text-slate-200 hover:border-[#00D296]/50 hover:text-white'
                  : 'bg-white border-slate-200 text-[#0A141D] hover:border-[#0D5C56]/40'
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Enviar arquivo</span>
            </button>
          </div>

          <span
            className={`text-[10px] font-medium ${
              darkMode ? 'text-slate-400' : 'text-[#637692]'
            }`}
          >
            MP3, M4A, MP4, WAV, OGG, OPUS ou WEBM • até 5 min (15 MB)
          </span>
        </div>
      )}

      {/* ESTADO 2: GRAVANDO / PAUSADO */}
      {isRecording && (
        <div className="mt-3 space-y-2.5">
          <div
            className={`flex flex-wrap items-center justify-between gap-3 rounded-xl px-3 py-2.5 border ${
              darkMode
                ? 'bg-[#0A141D] border-rose-500/35'
                : 'bg-white border-rose-200'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <span
                className={`w-2.5 h-2.5 rounded-full ${
                  recState === 'paused' ? 'bg-amber-400' : 'bg-rose-500 animate-ping'
                }`}
              />
              <span
                className={`text-xs font-extrabold tabular-nums ${
                  darkMode ? 'text-white' : 'text-[#0A141D]'
                }`}
              >
                {formatTime(elapsedSec)}
                <span className="opacity-50 font-semibold"> / {formatTime(MAX_DURATION_SEC)}</span>
              </span>
              <span
                className={`text-[11px] font-bold ${
                  recState === 'paused' ? 'text-amber-400' : 'text-rose-400'
                }`}
              >
                {recState === 'paused' ? 'Pausado' : 'Gravando...'}
              </span>
            </div>

            {/* Medidor VU em tempo real */}
            <div className="flex items-end gap-1 h-5 flex-1 max-w-[180px] justify-center" aria-hidden="true">
              {vuLevels.map((lvl, idx) => (
                <span
                  key={idx}
                  style={{ height: `${Math.round(lvl * 100)}%` }}
                  className={`w-1 rounded-full transition-all duration-75 ${
                    recState === 'paused'
                      ? 'bg-slate-500/50'
                      : darkMode
                      ? 'bg-[#00D296]'
                      : 'bg-[#0D5C56]'
                  }`}
                />
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={togglePauseRecording}
                title={recState === 'paused' ? 'Retomar gravação' : 'Pausar gravação'}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border inline-flex items-center gap-1 transition ${
                  darkMode
                    ? 'bg-[#0F1C26] border-[#1E3545] text-slate-200 hover:text-white'
                    : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {recState === 'paused' ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                <span className="hidden sm:inline">{recState === 'paused' ? 'Retomar' : 'Pausar'}</span>
              </button>

              <button
                type="button"
                onClick={() => stopRecording(true)}
                title="Descartar gravação"
                className={`px-2 py-1.5 rounded-lg text-xs font-bold border inline-flex items-center gap-1 transition ${
                  darkMode
                    ? 'border-rose-500/30 text-rose-300 hover:bg-rose-500/15'
                    : 'border-rose-200 text-rose-600 hover:bg-rose-50'
                }`}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => stopRecording(false)}
                className="px-3 py-1.5 rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5 bg-[#00D296] text-[#052925] hover:brightness-110 transition"
              >
                <Square className="w-3 h-3 fill-current" />
                <span>Concluir</span>
              </button>
            </div>
          </div>

          {silenceWarning && (
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-amber-500/10 border border-amber-500/30 text-amber-300">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>Microfone muito baixo ou mudo — verifique se o dispositivo correto está selecionado.</span>
            </div>
          )}
        </div>
      )}

      {/* ESTADO 3: ÁUDIO ANEXADO (Mini Player) */}
      {hasAudio && (
        <div
          className={`mt-3 rounded-xl px-3 py-2.5 border flex flex-wrap items-center gap-2.5 ${
            darkMode
              ? 'bg-[#0A141D] border-[#00D296]/35'
              : 'bg-white border-[#0D5C56]/25'
          }`}
        >
          <audio
            ref={audioElRef}
            src={audioUrl}
            onLoadedMetadata={(e) => {
              const d = e.currentTarget.duration;
              if (Number.isFinite(d) && d > 0) setDuration(d);
            }}
            onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime || 0)}
            onEnded={() => setIsPlaying(false)}
            className="hidden"
          />

          <button
            type="button"
            onClick={togglePlay}
            className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition ${
              darkMode
                ? 'bg-[#00D296] text-[#052925] hover:brightness-110'
                : 'bg-[#0D5C56] text-white hover:brightness-110'
            }`}
            title={isPlaying ? 'Pausar áudio' : 'Ouvir áudio anexado'}
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
          </button>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <div className="flex items-center gap-1.5 min-w-0">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#00D296] shrink-0" />
                <span
                  className={`font-bold truncate max-w-[180px] sm:max-w-[260px] ${
                    darkMode ? 'text-white' : 'text-[#0A141D]'
                  }`}
                >
                  {audioFile.name}
                </span>
                <span className={darkMode ? 'text-slate-400' : 'text-[#637692]'}>
                  ({formatSize(audioFile.size)})
                </span>
              </div>

              <div className="flex items-center gap-2">
                {audioMeta?.savedOffline && (
                  <span
                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold ${
                      darkMode
                        ? 'bg-[#00D296]/12 text-[#00D296]'
                        : 'bg-emerald-50 text-[#0D5C56]'
                    }`}
                  >
                    <HardDrive className="w-2.5 h-2.5" />
                    Salvo offline
                  </span>
                )}
                <span className={`tabular-nums font-bold ${darkMode ? 'text-slate-300' : 'text-slate-600'}`}>
                  {formatTime(currentTime)} / {formatTime(duration)}
                </span>
              </div>
            </div>

            {/* Barra de progresso clicável */}
            <div
              onClick={(e) => {
                if (!audioElRef.current || !duration) return;
                const rect = e.currentTarget.getBoundingClientRect();
                const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                audioElRef.current.currentTime = pct * duration;
                setCurrentTime(pct * duration);
              }}
              className={`mt-1.5 h-1.5 w-full rounded-full overflow-hidden cursor-pointer ${
                darkMode ? 'bg-slate-800' : 'bg-slate-200'
              }`}
            >
              <div
                style={{ width: duration > 0 ? `${Math.min(100, (currentTime / duration) * 100)}%` : '0%' }}
                className={`h-full rounded-full transition-all ${
                  darkMode ? 'bg-[#00D296]' : 'bg-[#0D5C56]'
                }`}
              />
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={cyclePlaybackRate}
              title="Alterar velocidade de reprodução"
              className={`px-2 py-1 rounded-lg text-[10px] font-extrabold border transition ${
                darkMode
                  ? 'bg-[#0F1C26] border-[#1E3545] text-slate-200 hover:text-[#00D296]'
                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:text-[#0D5C56]'
              }`}
            >
              {playbackRate}x
            </button>

            <button
              type="button"
              disabled={disabled}
              onClick={startRecording}
              title="Regravar áudio (substitui somente ao concluir)"
              className={`p-1.5 rounded-lg border transition ${
                darkMode
                  ? 'bg-[#0F1C26] border-[#1E3545] text-slate-300 hover:text-white'
                  : 'bg-slate-50 border-slate-200 text-slate-600 hover:text-[#0A141D]'
              }`}
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              disabled={disabled}
              onClick={handleRemoveAudio}
              title="Remover áudio anexado"
              className={`p-1.5 rounded-lg border transition ${
                darkMode
                  ? 'border-rose-500/30 text-rose-300 hover:bg-rose-500/15'
                  : 'border-rose-200 text-rose-600 hover:bg-rose-50'
              }`}
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="mt-2.5 flex items-center gap-2 px-3 py-2 rounded-xl text-[11px] font-semibold bg-rose-500/10 border border-rose-500/30 text-rose-300">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}
    </div>
  );
}
