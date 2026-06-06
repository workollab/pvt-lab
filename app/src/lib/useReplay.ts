/**
 * Progressive-reveal animation: reveals 1..length items over a duration (requestAnimationFrame).
 * Auto-plays whenever `length` or `deps` change, and exposes a manual `play()` for a replay button.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

export interface Replay {
  count: number; // items revealed so far (1..length when playing, length when idle)
  playing: boolean;
  play: () => void;
}

export function useReplay(length: number, durationMs = 1300, deps: unknown[] = []): Replay {
  const [count, setCount] = useState(length);
  const [playing, setPlaying] = useState(false);
  const raf = useRef<number | null>(null);
  const startT = useRef(0);

  const stop = useCallback(() => {
    if (raf.current != null) cancelAnimationFrame(raf.current);
    raf.current = null;
  }, []);

  const play = useCallback(() => {
    if (length <= 1) {
      setCount(length);
      return;
    }
    stop();
    setPlaying(true);
    startT.current = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - startT.current) / durationMs);
      // ease-out for a livelier sweep
      const eased = 1 - (1 - t) * (1 - t);
      setCount(Math.max(1, Math.round(eased * length)));
      if (t < 1) {
        raf.current = requestAnimationFrame(tick);
      } else {
        setCount(length);
        setPlaying(false);
        raf.current = null;
      }
    };
    raf.current = requestAnimationFrame(tick);
  }, [length, durationMs, stop]);

  // auto-play on first mount and whenever the data identity changes
  useEffect(() => {
    play();
    return stop;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [length, ...deps]);

  return { count, playing, play };
}
