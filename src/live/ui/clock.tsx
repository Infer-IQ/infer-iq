"use client";
import { useEffect, useState } from "react";
export function Clock({ end, now }: { end: number; now: number }) {
  const [left, setLeft] = useState(Math.max(0, Math.ceil((end - now) / 1000)));
  useEffect(() => {
    const offset = now - Date.now(),
      update = () =>
        setLeft(Math.max(0, Math.ceil((end - Date.now() - offset) / 1000)));
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [end, now]);
  return (
    <time className="clock" aria-label="Time remaining" aria-live="off">
      {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}
    </time>
  );
}
