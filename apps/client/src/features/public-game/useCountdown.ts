import { useEffect, useMemo, useState } from 'react';

export interface CountdownValue {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  isExpired: boolean;
}

function calculateCountdown(deadline: string): CountdownValue {
  const remaining = Math.max(0, Date.parse(deadline) - Date.now());
  const totalSeconds = Math.floor(remaining / 1_000);
  return {
    days: Math.floor(totalSeconds / 86_400),
    hours: Math.floor((totalSeconds % 86_400) / 3_600),
    minutes: Math.floor((totalSeconds % 3_600) / 60),
    seconds: totalSeconds % 60,
    isExpired: remaining === 0,
  };
}

export function useCountdown(deadline: string): CountdownValue {
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => setTick((value) => value + 1), 1_000);
    return () => window.clearInterval(timer);
  }, [deadline]);

  return useMemo(() => calculateCountdown(deadline), [deadline, tick]);
}
