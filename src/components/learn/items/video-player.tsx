"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { PlayCircle } from "lucide-react";
import { formatClock } from "@/lib/time";
import { registerVideo } from "@/lib/video-notes";
import { saveVideoProgress } from "@/server/actions/learn";
import { useToast } from "@/components/ui/toast";

type Provider = "youtube" | "jwplayer";
type Props = {
  activityId: string;
  provider: Provider;
  mediaId: string;
  startAt: number;
  /** a time from one of their notes: start there, and don't offer to resume */
  jumpTo?: number | null;
  initialPercent: number;
  durationHint: number | null;
  completed: boolean;
  completionPercent: number;
  onCompleted?: () => void;
  /** trainer preview: plays without saving progress */
  preview?: boolean;
};

/* Minimal typings for the two player APIs we use. */
type YTPlayer = { getCurrentTime(): number; getDuration(): number; seekTo(s: number, allow: boolean): void; destroy(): void };
type JWPlayer = { getPosition(): number; getDuration(): number; seek(s: number): void; remove(): void; on(e: string, cb: () => void): void };
declare global {
  interface Window {
    YT?: { Player: new (el: HTMLElement, opts: unknown) => YTPlayer; PlayerState: { PAUSED: number; ENDED: number; PLAYING: number } };
    onYouTubeIframeAPIReady?: () => void;
    jwplayer?: (el: HTMLElement) => { setup(o: unknown): JWPlayer };
  }
}

function loadScript(src: string) {
  return new Promise<void>((resolve, reject) => {
    if (document.querySelector(`script[src="${src}"]`)) return resolve();
    const el = document.createElement("script");
    el.src = src;
    el.async = true;
    el.onload = () => resolve();
    el.onerror = () => reject(new Error("Couldn't load the video player."));
    document.head.appendChild(el);
  });
}

/** YouTube's error codes in plain words: https://developers.google.com/youtube/iframe_api_reference#onError */
function youtubeError(code: number) {
  if (code === 100) return "The video was removed or is private.";
  if (code === 101 || code === 150) return "Its owner doesn't allow it to play here.";
  if (code === 2) return "The video link isn't valid.";
  return "The player ran into a problem.";
}

const QUEUE_KEY = "lms:video-progress-queue";
type Pending = { activityId: string; pos: number; furthest: number; dur: number };

function queue(p: Pending) {
  try {
    const all = JSON.parse(localStorage.getItem(QUEUE_KEY) ?? "{}") as Record<string, Pending>;
    all[p.activityId] = p;
    localStorage.setItem(QUEUE_KEY, JSON.stringify(all));
  } catch {}
}

/**
 * VideoPlayer (Handoff §4.3, §8). Saves position every 10 s and on pause or leave; marks complete
 * at the configured watch percent. Seeking ahead does not count as watching: the furthest point
 * only advances during normal playback. Offline progress is queued and sent on reconnect.
 */
export function VideoPlayer({ activityId, provider, mediaId, startAt: savedAt, jumpTo = null, initialPercent, durationHint, completed, completionPercent, onCompleted, preview = false }: Props) {
  // kept from the first render: a page refresh (say, when the video completes) must not restart it
  const [startAt] = useState(jumpTo ?? savedAt);
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<{ time: () => number; duration: () => number; seek: (s: number) => void } | null>(null);
  const furthest = useRef(((initialPercent || 0) / 100) * (durationHint ?? 0));
  const last = useRef(startAt);
  const lastSent = useRef({ pos: -1, furthest: -1 });
  const done = useRef(completed);
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const [resume, setResume] = useState(jumpTo == null && savedAt > 5 && !completed ? savedAt : 0);
  const { toast } = useToast();

  const send = useCallback(async () => {
    const a = api.current;
    if (!a || preview) return;
    const pos = a.time();
    const dur = a.duration() || durationHint || 0;
    if (!dur) return;
    if (Math.abs(pos - lastSent.current.pos) < 1 && furthest.current === lastSent.current.furthest) return;
    lastSent.current = { pos, furthest: furthest.current };
    const p = { activityId, pos, furthest: furthest.current, dur };
    if (!navigator.onLine) return queue(p);
    try {
      const r = await saveVideoProgress(activityId, pos, furthest.current, dur);
      if (r.completed && !done.current) {
        done.current = true;
        toast({ tone: "success", message: "Lecture complete. Your progress is updated." });
        onCompleted?.();
        window.dispatchEvent(new CustomEvent("novatr:item-complete", { detail: activityId }));
      }
    } catch {
      queue(p);
    }
  }, [activityId, durationHint, onCompleted, toast, preview]);

  // Flush anything queued while offline.
  useEffect(() => {
    const flush = async () => {
      try {
        const all = JSON.parse(localStorage.getItem(QUEUE_KEY) ?? "{}") as Record<string, Pending>;
        for (const p of Object.values(all)) await saveVideoProgress(p.activityId, p.pos, p.furthest, p.dur).catch(() => {});
        localStorage.removeItem(QUEUE_KEY);
      } catch {}
    };
    void flush();
    window.addEventListener("online", flush);
    return () => window.removeEventListener("online", flush);
  }, []);

  useEffect(() => {
    let destroyed = false;
    let cleanup = () => {};
    const unregister = registerVideo(activityId, {
      time: () => api.current?.time() ?? startAt,
      seek: (s) => {
        api.current?.seek(s);
        setResume(0);
        host.current?.scrollIntoView({ block: "nearest" });
      },
    });
    const el = document.createElement("div");
    host.current?.appendChild(el);

    (async () => {
      try {
        if (provider === "youtube") {
          await loadScript("https://www.youtube.com/iframe_api");
          await new Promise<void>((r) => (window.YT?.Player ? r() : (window.onYouTubeIframeAPIReady = () => r())));
          if (destroyed) return;
          const yt = new window.YT!.Player(el, {
            videoId: mediaId,
            width: "100%",
            height: "100%",
            playerVars: { start: Math.floor(startAt), rel: 0, modestbranding: 1, cc_load_policy: 0, playsinline: 1 },
            events: {
              onError: (e: { data: number }) => !destroyed && setError(youtubeError(e.data)),
              onStateChange: (e: { data: number }) => {
                if (e.data === window.YT!.PlayerState.PAUSED || e.data === window.YT!.PlayerState.ENDED) void send();
              },
            },
          });
          api.current = { time: () => yt.getCurrentTime?.() ?? 0, duration: () => yt.getDuration?.() ?? 0, seek: (s) => yt.seekTo(s, true) };
          cleanup = () => yt.destroy?.();
        } else {
          const lib = process.env.NEXT_PUBLIC_JWPLAYER_LIBRARY;
          if (!lib) throw new Error("JW Player is not configured yet.");
          await loadScript(`https://cdn.jwplayer.com/libraries/${lib}.js`);
          if (destroyed) return;
          const jw = window.jwplayer!(el).setup({ playlist: `https://cdn.jwplayer.com/v2/media/${mediaId}`, width: "100%", aspectratio: "16:9", playbackRateControls: true });
          const failed = () => !destroyed && setError("The player ran into a problem.");
          jw.on("setupError", failed);
          jw.on("error", failed);
          jw.on("ready", () => startAt && jw.seek(startAt));
          jw.on("pause", () => void send());
          jw.on("complete", () => void send());
          api.current = { time: () => jw.getPosition(), duration: () => jw.getDuration(), seek: (s) => jw.seek(s) };
          cleanup = () => jw.remove();
        }
      } catch (e) {
        setError((e as Error).message);
      }
    })();

    // Track the furthest point reached by normal playback (ignore seeks).
    const tick = setInterval(() => {
      const a = api.current;
      if (!a) return;
      const t = a.time();
      const delta = t - last.current;
      if (delta > 0 && delta < 3 && t > furthest.current) furthest.current = t;
      last.current = t;
    }, 1000);
    const save = setInterval(() => void send(), 10_000);
    const onHide = () => document.visibilityState === "hidden" && void send();
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onHide);

    return () => {
      destroyed = true;
      unregister();
      void send();
      clearInterval(tick);
      clearInterval(save);
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onHide);
      cleanup();
      el.remove();
    };
  }, [activityId, provider, mediaId, startAt, send, tries]);

  return (
    <div className="overflow-hidden rounded-xl bg-[#0c111d]">
      <div className="relative aspect-video max-h-[max(16rem,calc(100dvh-29.5rem))] w-full [&_iframe]:absolute [&_iframe]:inset-0 [&_iframe]:size-full" ref={host}>
        {error && (
          <div role="alert" className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-[#0c111d] p-6 text-center text-white">
            <PlayCircle className="size-8 opacity-60" aria-hidden />
            <p className="text-body-strong font-semibold">This video can&apos;t play right now</p>
            <p className="text-caption text-white/70">
              {error} {preview ? "Check the link and that the video allows embedding: trainees see this message too." : "Try again, or use Raise a query to tell your trainer."}
            </p>
            <button
              type="button"
              className="mt-2 rounded-md border border-white/40 px-4 py-2 text-body font-semibold hover:bg-white/10"
              onClick={() => {
                setError(null);
                setTries((n) => n + 1);
              }}
            >
              Try again
            </button>
          </div>
        )}
      </div>
      {resume > 0 && (
        <div className="flex items-center justify-between gap-3 bg-brand-950 px-4 py-2.5 text-body text-white">
          <span>You stopped at {formatClock(resume)}.</span>
          <span className="flex gap-3">
            <button type="button" className="font-semibold underline-offset-2 hover:underline" onClick={() => { api.current?.seek(resume); setResume(0); }}>
              Resume at {formatClock(resume)}
            </button>
            <button type="button" className="text-white/70 hover:text-white" onClick={() => { api.current?.seek(0); setResume(0); }}>
              Start over
            </button>
          </span>
        </div>
      )}
      <span className="sr-only">Completes at {completionPercent}% watched</span>
    </div>
  );
}
