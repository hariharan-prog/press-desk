"use client";

import { useCallback, useEffect, useState } from "react";
import { Pause, Play, Square, Volume2 } from "lucide-react";
import type { BriefBullet } from "@/lib/indiaPulse";

interface MorningAudioBriefProps {
  bullets: BriefBullet[];
  editionDate: string | null;
  onSelectCluster: (clusterId: string) => void;
}

export function MorningAudioBrief({
  bullets,
  editionDate,
  onSelectCluster,
}: MorningAudioBriefProps) {
  const [status, setStatus] = useState<"idle" | "playing" | "paused">("idle");
  const [supported, setSupported] = useState(true);

  useEffect(() => {
    setSupported(typeof window !== "undefined" && "speechSynthesis" in window);
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const handlePlay = useCallback(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window) || bullets.length === 0) {
      return;
    }
    if (status === "paused") {
      window.speechSynthesis.resume();
      setStatus("playing");
      return;
    }

    window.speechSynthesis.cancel();
    const script = [
      `Good morning. Here is your India Pulse brief${editionDate ? ` for ${editionDate}` : ""}.`,
      ...bullets.map(
        (b) => `Story ${b.index}, ${b.category}. ${b.headline}. ${b.takeaway}`
      ),
      "That concludes your two-minute morning brief.",
    ].join(" ");

    const utterance = new SpeechSynthesisUtterance(script);
    utterance.lang = "en-IN";
    utterance.rate = 0.98;
    utterance.onend = () => setStatus("idle");
    utterance.onerror = () => setStatus("idle");
    setStatus("playing");
    window.speechSynthesis.speak(utterance);
  }, [bullets, editionDate, status]);

  const handlePause = useCallback(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    window.speechSynthesis.pause();
    setStatus("paused");
  }, []);

  const handleStop = useCallback(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    setStatus("idle");
  }, []);

  if (bullets.length === 0) return null;

  return (
    <section className="rounded-2xl border border-[var(--ink-border)] bg-gradient-to-br from-[#14202e] to-[#1e334a] p-5 text-[#f6f3ed] shadow-sm dark:from-[#162230] dark:to-[#111924]">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-amber-300">
            <Volume2 className="h-3 w-3" />
            2-Min Audio Morning Brief
          </div>
          <h2 className="mt-2 font-editorial text-xl font-bold sm:text-2xl">
            Today&apos;s Top {bullets.length} Stories Across India
          </h2>
          <p className="mt-1 text-xs text-slate-300">
            Zero-cost browser speech synthesis · {editionDate ? `Edition: ${editionDate}` : "Latest available edition"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {supported ? (
            <>
              {status !== "playing" ? (
                <button
                  type="button"
                  onClick={handlePlay}
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#f6f3ed] px-4 text-xs font-bold text-[#14202e] hover:bg-white"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  {status === "paused" ? "Resume Brief" : "Play Brief"}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handlePause}
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-amber-400 px-4 text-xs font-bold text-[#14202e] hover:bg-amber-300"
                >
                  <Pause className="h-3.5 w-3.5 fill-current" />
                  Pause
                </button>
              )}
              {status !== "idle" && (
                <button
                  type="button"
                  onClick={handleStop}
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-3 text-xs font-semibold text-white hover:bg-white/20"
                >
                  <Square className="h-3.5 w-3.5 fill-current" />
                  Stop
                </button>
              )}
            </>
          ) : (
            <span className="text-xs text-slate-300">
              Speech playback not supported in this browser.
            </span>
          )}
        </div>
      </div>

      <ol className="mt-4 grid grid-cols-1 gap-2.5 md:grid-cols-2 lg:grid-cols-5">
        {bullets.map((bullet) => (
          <li key={bullet.clusterId}>
            <button
              type="button"
              onClick={() => onSelectCluster(bullet.clusterId)}
              className="flex h-full w-full flex-col items-start rounded-xl border border-white/10 bg-white/5 p-3 text-left transition-colors hover:bg-white/10"
            >
              <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                0{bullet.index} · {bullet.category}
              </span>
              <span className="mt-1 line-clamp-2 text-xs font-semibold leading-snug text-white">
                {bullet.headline}
              </span>
              <span className="mt-auto pt-2 text-[10px] text-slate-300">
                {bullet.sourcesLabel}
              </span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}
