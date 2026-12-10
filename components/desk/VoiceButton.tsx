"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, PhoneOff, Volume2, Loader2 } from "lucide-react";
import type { Lang } from "@/lib/i18n";
import { useT } from "./LangContext";

type VoiceState = "idle" | "connecting" | "listening" | "speaking" | "ended" | "error" | "reading";

interface CallLike {
  on(event: string, cb: (...args: never[]) => void): unknown;
  start(): Promise<void>;
  stop(): Promise<void>;
}

/** "Ask by voice" through Bolna. Falls back to the browser reading the summary aloud. */
export function VoiceButton({
  sessionId,
  readAloudText,
  compact = false,
}: {
  sessionId: string;
  readAloudText: string;
  compact?: boolean;
}) {
  const { t, lang } = useT();
  const [state, setState] = useState<VoiceState>("idle");
  const [level, setLevel] = useState(0);
  const callRef = useRef<CallLike | null>(null);

  useEffect(() => () => {
    void callRef.current?.stop();
    if (typeof window !== "undefined") window.speechSynthesis?.cancel();
  }, []);

  function readAloud(text: string, l: Lang) {
    if (typeof window === "undefined" || !window.speechSynthesis || !text) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = l === "hi" ? "hi-IN" : "en-IN";
    u.onend = () => setState("idle");
    setState("reading");
    window.speechSynthesis.speak(u);
  }

  async function start() {
    if (state === "listening" || state === "speaking" || state === "connecting") {
      await callRef.current?.stop();
      setState("ended");
      return;
    }
    if (state === "error") {
      readAloud(readAloudText, lang);
      return;
    }
    if (state === "reading") {
      window.speechSynthesis.cancel();
      setState("idle");
      return;
    }
    setState("connecting");
    try {
      const { BolnaWebCall } = await import("@bolna/web-call");
      const call = new BolnaWebCall({
        sessionUrl: `/api/bolna/session?sessionId=${encodeURIComponent(sessionId)}&lang=${lang}`,
        userData: { session_id: sessionId, language: lang === "hi" ? "Hindi" : "English" },
      }) as unknown as CallLike;
      callRef.current = call;
      call.on("call-start", () => setState("listening"));
      call.on("call-end", () => {
        setState("ended");
        setLevel(0);
      });
      call.on("error", () => setState("error"));
      call.on("volume-level", ((v: number) => {
        setLevel(v);
        setState((s) => (s === "listening" || s === "speaking" ? (v > 0.08 ? "speaking" : "listening") : s));
      }) as never);
      await call.start();
    } catch {
      setState("error");
    }
  }

  const live = state === "listening" || state === "speaking";
  const label =
    state === "connecting" ? t.voice.connecting
      : state === "listening" ? t.voice.listening
      : state === "speaking" ? t.voice.speaking
      : state === "reading" ? t.voice.readAloud
      : state === "error" ? t.voice.error
      : t.voice.idle;

  const bars = [0.55, 1, 0.75, 0.9, 0.6];

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={start}
        aria-pressed={live}
        className={`press inline-flex h-11 items-center gap-2 rounded-full px-4 text-[14px] font-semibold ${
          live ? "bg-stamp text-white" : state === "error" ? "border border-rule bg-leaf text-pencil" : "border border-stamp/40 bg-leaf text-stamp hover:bg-stamp-wash"
        } ${compact ? "h-12 w-12 justify-center px-0 shadow-[var(--shadow-float)]" : ""}`}
        aria-label={live ? t.voice.stop : label}
      >
        {state === "connecting" ? (
          <Loader2 size={17} className="animate-spin" aria-hidden />
        ) : live ? (
          <span className="flex h-4 items-center gap-[2px]" aria-hidden>
            {bars.map((b, i) => (
              <span
                key={i}
                className="w-[3px] rounded-full bg-white transition-transform duration-100"
                style={{ height: 16, transform: `scaleY(${Math.max(0.2, Math.min(1, level * 3 * b))})` }}
              />
            ))}
          </span>
        ) : state === "reading" ? (
          <Volume2 size={17} aria-hidden />
        ) : (
          <Mic size={17} aria-hidden />
        )}
        {!compact && <span>{live ? t.voice.stop : label}</span>}
        {live && !compact && <PhoneOff size={15} aria-hidden />}
      </button>
      {state === "error" && !compact && (
        <button
          type="button"
          onClick={() => readAloud(readAloudText, lang)}
          className="press inline-flex h-11 items-center gap-1.5 rounded-full px-3 text-[14px] font-semibold text-stamp hover:bg-stamp-wash"
        >
          <Volume2 size={16} aria-hidden />
          {t.voice.readAloud}
        </button>
      )}
      <span className="sr-only" aria-live="polite">
        {label}
      </span>
    </div>
  );
}
