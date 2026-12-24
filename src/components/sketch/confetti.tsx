"use client";

import { useEffect, useRef } from "react";

const COLOURS = ["#ffd400", "#5925dc", "#2fbf3a", "#f0569a", "#ff7a1a"];

/** One burst of confetti, then it's gone. Small diamonds, like the mark on Sketch's hat. Not shown to people who ask for less motion. */
export function Confetti() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    const g = c?.getContext("2d");
    if (!c || !g || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const scale = Math.min(2, window.devicePixelRatio || 1);
    const w = (c.width = window.innerWidth * scale);
    const h = (c.height = window.innerHeight * scale);
    const bits = Array.from({ length: 110 }, (_, i) => {
      const left = i % 2 === 0;
      return { x: left ? 0 : w, y: h * 0.75, vx: (left ? 1 : -1) * (4 + Math.random() * 11) * scale, vy: -(9 + Math.random() * 13) * scale, r: (4 + Math.random() * 5) * scale, a: Math.random() * 6, s: (Math.random() - 0.5) * 0.3, c: COLOURS[i % COLOURS.length], d: i % 3 !== 0 };
    });
    let frame = 0;
    let last = 0;
    const started = performance.now();
    const draw = (t: number) => {
      const step = last ? Math.min(3, (t - last) / 16.7) : 1;
      last = t;
      g.clearRect(0, 0, w, h);
      g.globalAlpha = Math.max(0, Math.min(1, (3200 - (t - started)) / 600));
      for (const b of bits) {
        b.vy += 0.34 * scale * step;
        b.vx *= 0.985 ** step;
        b.x += b.vx * step;
        b.y += b.vy * step;
        b.a += b.s * step;
        g.save();
        g.translate(b.x, b.y);
        g.rotate(b.a);
        g.fillStyle = b.c;
        if (b.d) g.fillRect(-b.r / 2, -b.r / 2, b.r, b.r);
        else g.fillRect(-b.r / 4, -b.r, b.r / 2, b.r * 2);
        g.restore();
      }
      if (t - started < 3200) frame = requestAnimationFrame(draw);
      else g.clearRect(0, 0, w, h);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, []);
  return <canvas ref={ref} aria-hidden className="pointer-events-none fixed inset-0 z-[80] size-full" />;
}
