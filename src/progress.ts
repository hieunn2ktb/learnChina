import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';
import { Word } from './content';

const KEY = 'hanzi.progress.v1';
export type Review = { word: Word; due: string; interval: number };
export type Day = { xp: number; sessions: number };
export type Progress = {
  pinyinReady: boolean;
  lessons: Record<string, number>;
  reviews: Record<string, Review>;
  days: Record<string, Day>;
};

const initial: Progress = { pinyinReady: false, lessons: {}, reviews: {}, days: {} };

export function dayKey(date = new Date(), offset = 0): string {
  const local = new Date(date);
  local.setDate(local.getDate() + offset);
  const pad = (number: number) => String(number).padStart(2, '0');
  return `${local.getFullYear()}-${pad(local.getMonth() + 1)}-${pad(local.getDate())}`;
}

export function streak(days: Progress['days'], today = new Date()) {
  let offset = days[dayKey(today)] ? 0 : -1;
  let total = 0;
  while (days[dayKey(today, offset--)]?.sessions > 0) total++;
  return total;
}

export function activity(progress: Progress, xp: number): Progress {
  const key = dayKey();
  const before = progress.days[key] ?? { xp: 0, sessions: 0 };
  return { ...progress, days: { ...progress.days, [key]: { xp: before.xp + xp, sessions: before.sessions + 1 } } };
}

export function addWord(progress: Progress, word: Word): Progress {
  if (progress.reviews[word.hanzi]) return progress;
  return { ...progress, reviews: { ...progress.reviews, [word.hanzi]: { word, interval: 0, due: dayKey() } } };
}

export function finishLesson(progress: Progress, id: string, score: number, words: Word[]): Progress {
  if (progress.lessons[id] >= score) return activity(progress, 0);
  const first = progress.lessons[id] === undefined;
  const updated = words.reduce(addWord, progress);
  return activity({ ...updated, lessons: { ...updated.lessons, [id]: score } }, first ? 20 : 5);
}

export function gradeWord(progress: Progress, hanzi: string, remembered: boolean): Progress {
  const entry = progress.reviews[hanzi];
  if (!entry || entry.due > dayKey()) return progress;
  const interval = remembered ? Math.min(90, Math.max(1, entry.interval * 2)) : 1;
  return activity({ ...progress, reviews: { ...progress.reviews, [hanzi]: { ...entry, interval: remembered ? interval : 0, due: dayKey(new Date(), interval) } } }, 2);
}

export function useProgress() {
  const [progress, setProgress] = useState(initial);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(KEY).then(data => {
      if (!active || !data) return;
      const saved = JSON.parse(data) as Partial<Progress>;
      setProgress({ ...initial, ...saved });
    }).catch(() => {
      if (active) setError('Chưa đọc được tiến độ đã lưu.');
    }).finally(() => {
      if (active) setReady(true);
    });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (!ready || revision === 0) return;
    writes = writes.catch(() => undefined).then(() => AsyncStorage.setItem(KEY, JSON.stringify(progress)));
    let active = true;
    writes.then(() => { if (active) setError(''); }).catch(() => {
      if (active) setError('Chưa lưu được tiến độ trên thiết bị.');
    });
    return () => { active = false; };
  }, [progress, ready, revision]);
  const update = useCallback((change: (value: Progress) => Progress) => {
    if (!ready) return;
    setProgress(change);
    setRevision(value => value + 1);
  }, [ready]);
  return { progress, update, error, ready };
}

let writes: Promise<void> = Promise.resolve();
