"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, Square, Loader2 } from "lucide-react";
import { LocaleCode } from "@/domain/locales";

interface VoiceRecorderButtonProps {
  locale: LocaleCode;
  label: string;
  stopLabel: string;
  disabled?: boolean;
  variant?: "primary" | "secondary";
  fullWidth?: boolean;
  onTranscript: (text: string) => void;
  onError?: (message: string) => void;
}

/**
 * Consent-first push-to-talk recorder (<= 28 seconds).
 * Microphone opens strictly on deliberate button tap and stops immediately on stop or unmount.
 */
export function VoiceRecorderButton({
  locale,
  label,
  stopLabel,
  disabled,
  variant = "secondary",
  fullWidth = false,
  onTranscript,
  onError,
}: VoiceRecorderButtonProps) {
  const [status, setStatus] = useState<"idle" | "recording" | "transcribing">("idle");
  const [elapsedSec, setElapsedSec] = useState(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const cleanupMedia = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    recorderRef.current = null;
  };

  useEffect(() => {
    return () => {
      cleanupMedia();
    };
  }, []);

  const stopRecording = () => {
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
  };

  const startRecording = async () => {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      onError?.("Microphone recording is not supported in this browser. Please type your text instead.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      setElapsedSec(0);

      const mimeType = MediaRecorder.isTypeSupported("audio/webm")
        ? "audio/webm"
        : "audio/mp4";
      const recorder = new MediaRecorder(stream, { mimeType });
      recorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        const blob = new Blob(chunksRef.current, { type: mimeType });
        cleanupMedia();

        if (blob.size < 200) {
          setStatus("idle");
          onError?.("Recording was too short. Hold or speak for a couple of seconds.");
          return;
        }

        setStatus("transcribing");
        try {
          const form = new FormData();
          form.append("file", blob, mimeType.includes("webm") ? "goal.webm" : "goal.m4a");
          form.append("language_code", locale);
          form.append("mode", "transcribe");

          const res = await fetch("/api/speech/transcribe", {
            method: "POST",
            body: form,
          });
          const data = (await res.json()) as { transcript?: string; error?: string };
          if (!res.ok) {
            onError?.(data.error || "Could not transcribe voice. You can type instead.");
          } else if (data.transcript) {
            onTranscript(data.transcript);
          } else {
            onError?.("No speech detected. Try speaking clearly or type your goal.");
          }
        } catch {
          onError?.("Network error during transcription. Text mode works anytime.");
        } finally {
          setStatus("idle");
        }
      };

      recorder.start();
      setStatus("recording");

      let seconds = 0;
      timerRef.current = setInterval(() => {
        seconds += 1;
        setElapsedSec(seconds);
        if (seconds >= 28) {
          stopRecording();
        }
      }, 1000);
    } catch {
      cleanupMedia();
      setStatus("idle");
      onError?.("Microphone permission was denied. You can continue comfortably in text mode.");
    }
  };

  if (status === "recording") {
    return (
      <button
        type="button"
        onClick={stopRecording}
        className="inline-flex items-center justify-center gap-2 rounded-[var(--radius-md)] border border-[var(--status-fail)] bg-[var(--status-fail-soft)] px-4 py-2.5 text-sm font-semibold text-[var(--status-fail)] min-h-[48px] cursor-pointer"
        aria-label={stopLabel}
      >
        <Square className="h-4 w-4 fill-current" aria-hidden="true" />
        <span>
          {stopLabel} ({elapsedSec}s)
        </span>
      </button>
    );
  }

  if (status === "transcribing") {
    return (
      <button
        type="button"
        disabled
        className="btn-secondary inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold"
      >
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        <span>Transcribing…</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={startRecording}
      className={`${
        variant === "primary" ? "btn-primary" : "btn-secondary"
      } inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold cursor-pointer ${
        fullWidth ? "w-full" : ""
      }`}
      title="Tap once to start recording (max 28s). Audio is never recorded without your tap."
    >
      <Mic
        className={`h-4 w-4 ${
          variant === "primary" ? "text-[var(--ink-inverse)]" : "text-[var(--accent-primary)]"
        }`}
        aria-hidden="true"
      />
      <span>{label}</span>
    </button>
  );
}
