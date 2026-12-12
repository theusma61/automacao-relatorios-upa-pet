import React, { useState, useEffect, useRef } from 'react';
import { Mic, MicOff } from 'lucide-react';

function getSpeechRecognitionCtor() {
  if (typeof window === 'undefined') return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

export default function VoiceDictationButton({
  onTranscript,
  darkMode = true,
  compact = false,
  label = 'Ditar',
  lang = 'pt-BR',
  title = 'Ditar por voz (Web Speech API)'
}) {
  const [supported] = useState(() => Boolean(getSpeechRecognitionCtor()));
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef(null);
  const onTranscriptRef = useRef(onTranscript);

  useEffect(() => {
    onTranscriptRef.current = onTranscript;
  }, [onTranscript]);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.onend = null;
          recognitionRef.current.stop();
        } catch (_) {}
        recognitionRef.current = null;
      }
    };
  }, []);

  if (!supported) return null;

  const toggleListening = () => {
    if (listening && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch (_) {}
      setListening(false);
      return;
    }

    const SpeechRecognition = getSpeechRecognitionCtor();
    if (!SpeechRecognition) return;

    try {
      const recognition = new SpeechRecognition();
      recognition.lang = lang;
      recognition.continuous = true;
      recognition.interimResults = false;

      recognition.onresult = (event) => {
        let finalChunk = '';
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const result = event.results[i];
          if (result && result.isFinal && result[0]?.transcript) {
            finalChunk += (finalChunk ? ' ' : '') + result[0].transcript.trim();
          }
        }
        if (finalChunk && typeof onTranscriptRef.current === 'function') {
          onTranscriptRef.current(finalChunk);
        }
      };

      recognition.onerror = () => {
        setListening(false);
      };

      recognition.onend = () => {
        setListening(false);
        recognitionRef.current = null;
      };

      recognitionRef.current = recognition;
      recognition.start();
      setListening(true);
    } catch (_) {
      setListening(false);
    }
  };

  return (
    <button
      type="button"
      onClick={toggleListening}
      title={listening ? 'Parar ditado por voz' : title}
      className={`inline-flex items-center gap-1.5 rounded-lg border font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vetaro-accent ${
        compact ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1 text-xs'
      } ${
        listening
          ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/40'
          : 'bg-vetaro-surface text-vetaro-accent border-vetaro-border hover:border-vetaro-accent hover:bg-vetaro-accent-soft'
      }`}
    >
      {listening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
      <span>{listening ? 'Ouvindo...' : label}</span>
    </button>
  );
}
