import { AudioPlayer, createAudioPlayer } from 'expo-audio';
import { Platform } from 'react-native';

const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta';
const TTS_MODELS = ['gemini-2.5-flash-preview-tts', 'gemini-2.5-pro-preview-tts'];

export type VoiceOption = {
  id: string;
  label: string;
  gender: 'female' | 'male';
};

export const GEMINI_VOICES: VoiceOption[] = [
  { id: 'Aoede', label: 'Aoede (Nữ · Tự nhiên, giàu cảm xúc)', gender: 'female' },
  { id: 'Kore', label: 'Kore (Nữ · Ấm áp, rõ ràng)', gender: 'female' },
  { id: 'Leda', label: 'Leda (Nữ · Trẻ trung, nhẹ nhàng)', gender: 'female' },
  { id: 'Puck', label: 'Puck (Nam · Thân thiện, hoạt bát)', gender: 'male' },
  { id: 'Charon', label: 'Charon (Nam · Trầm ấm, chuẩn mực)', gender: 'male' },
  { id: 'Fenrir', label: 'Fenrir (Nam · Rõ ràng, dứt khoát)', gender: 'male' },
];

export type SpeechRuntimeConfig = {
  apiKey: string;
  serverUrl: string;
  naturalVoice: boolean;
  voiceName: string;
  ttsModel: string;
};

let runtimeConfig: SpeechRuntimeConfig = {
  apiKey: '',
  serverUrl: '',
  naturalVoice: true,
  voiceName: 'Aoede',
  ttsModel: TTS_MODELS[0],
};

export function setSpeechRuntimeConfig(next: SpeechRuntimeConfig) {
  runtimeConfig = { ...next };
}

export function isNaturalVoiceReady(): boolean {
  return Boolean(runtimeConfig.apiKey.trim() || runtimeConfig.serverUrl.trim());
}

export class TtsQuotaError extends Error {
  waitMinutes: number;
  waitSeconds: number;
  constructor(message: string, waitSeconds: number) {
    super(message);
    this.waitSeconds = waitSeconds;
    this.waitMinutes = Math.max(1, Math.ceil(waitSeconds / 60));
  }
}

let quotaBlockedUntil = 0;
let quotaDailyBlocked = false;

function formatQuotaMessage(waitSeconds: number, isDaily = false): string {
  if (isDaily) {
    return 'Hết token AI trong ngày (Google AI Studio). Vui lòng đợi chu kỳ ngày mới hồi lại hoặc đổi API Key khác.';
  }
  const secs = Math.max(15, Math.ceil(waitSeconds));
  const mins = Math.max(1, Math.ceil(secs / 60));
  if (secs <= 60) {
    return `Hết token AI, vui lòng đợi khoảng 1 phút nữa (${secs} giây) để hồi lại.`;
  }
  return `Hết token AI, vui lòng đợi khoảng ${mins} phút nữa để hồi lại.`;
}

function extractRetrySeconds(retryAfterHeader: string | null, errObj?: { message?: string; details?: Array<{ retryDelay?: string }> }): { seconds: number; isDaily: boolean } {
  const msg = errObj?.message || '';
  const isDaily = /per[\s_]?day|daily|PerDay/i.test(msg);

  if (retryAfterHeader) {
    const parsed = Number(retryAfterHeader);
    if (!Number.isNaN(parsed) && parsed > 0) return { seconds: parsed, isDaily };
  }

  if (Array.isArray(errObj?.details)) {
    for (const detail of errObj.details) {
      if (typeof detail?.retryDelay === 'string') {
        const match = detail.retryDelay.match(/(\d+(?:\.\d+)?)/);
        if (match) return { seconds: Number(match[1]), isDaily };
      }
    }
  }

  const secMatch = msg.match(/retry\s+in\s+(\d+(?:\.\d+)?)\s*s/i);
  if (secMatch) return { seconds: Number(secMatch[1]), isDaily };

  const minMatch = msg.match(/(\d+(?:\.\d+)?)\s*min/i);
  if (minMatch) return { seconds: Number(minMatch[1]) * 60, isDaily };

  return { seconds: 60, isDaily };
}

// ============================================================================
// PCM (24kHz, 16-bit, mono) -> WAV conversion (works on Web & React Native)
// ============================================================================

const B64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function base64ToBytes(b64: string): Uint8Array {
  const clean = b64.replace(/[^A-Za-z0-9+/=]/g, '');
  if (typeof atob === 'function') {
    const bin = atob(clean);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  const len = clean.length;
  const pad = clean.endsWith('==') ? 2 : clean.endsWith('=') ? 1 : 0;
  const out = new Uint8Array((len * 3) / 4 - pad);
  let p = 0;
  for (let i = 0; i < len; i += 4) {
    const a = B64_CHARS.indexOf(clean[i]);
    const b = B64_CHARS.indexOf(clean[i + 1]);
    const c = B64_CHARS.indexOf(clean[i + 2]);
    const d = B64_CHARS.indexOf(clean[i + 3]);
    out[p++] = (a << 2) | (b >> 4);
    if (clean[i + 2] !== '=') out[p++] = ((b & 15) << 4) | (c >> 2);
    if (clean[i + 3] !== '=') out[p++] = ((c & 3) << 6) | d;
  }
  return out;
}

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof btoa === 'function') {
    let bin = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
    }
    return btoa(bin);
  }
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    out += B64_CHARS[a >> 2];
    out += B64_CHARS[((a & 3) << 4) | (b >> 4)];
    out += i + 1 < bytes.length ? B64_CHARS[((b & 15) << 2) | (c >> 6)] : '=';
    out += i + 2 < bytes.length ? B64_CHARS[c & 63] : '=';
  }
  return out;
}

function pcmToWavBytes(pcm: Uint8Array, sampleRate = 24000, channels = 1, bitsPerSample = 16): Uint8Array {
  const header = new Uint8Array(44);
  const view = new DataView(header.buffer);
  const byteRate = (sampleRate * channels * bitsPerSample) / 8;
  const blockAlign = (channels * bitsPerSample) / 8;
  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + pcm.byteLength, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeStr(36, 'data');
  view.setUint32(40, pcm.byteLength, true);

  const wav = new Uint8Array(44 + pcm.byteLength);
  wav.set(header, 0);
  wav.set(pcm, 44);
  return wav;
}

function toPlayableAudioUrl(base64Data: string, mimeType: string): string {
  const lower = (mimeType || '').toLowerCase();
  const isPcm = lower.includes('pcm') || lower.includes('l16') || !lower;
  let bytes: Uint8Array;
  let finalMime = 'audio/wav';

  if (isPcm) {
    const rateMatch = lower.match(/rate=(\d+)/);
    const sampleRate = rateMatch ? Number(rateMatch[1]) : 24000;
    bytes = pcmToWavBytes(base64ToBytes(base64Data), sampleRate || 24000);
  } else {
    bytes = base64ToBytes(base64Data);
    finalMime = lower.split(';')[0] || 'audio/wav';
  }

  if (Platform.OS === 'web' && typeof URL !== 'undefined' && typeof Blob !== 'undefined') {
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    return URL.createObjectURL(new Blob([copy.buffer], { type: finalMime }));
  }
  return `data:${finalMime};base64,${bytesToBase64(bytes)}`;
}

// ============================================================================
// LRU Audio Cache & In-flight Deduplication
// ============================================================================

const MAX_CACHE = 60;
const audioCache = new Map<string, string>();
const inFlight = new Map<string, Promise<string>>();

function getCachedUrl(key: string): string | undefined {
  const hit = audioCache.get(key);
  if (!hit) return undefined;
  audioCache.delete(key);
  audioCache.set(key, hit);
  return hit;
}

function putCachedUrl(key: string, url: string) {
  if (audioCache.size >= MAX_CACHE) {
    const oldest = audioCache.keys().next().value;
    if (oldest) {
      const oldUrl = audioCache.get(oldest);
      audioCache.delete(oldest);
      if (Platform.OS === 'web' && oldUrl?.startsWith('blob:')) {
        try { URL.revokeObjectURL(oldUrl); } catch { /* ignore */ }
      }
    }
  }
  audioCache.set(key, url);
}

// ============================================================================
// Gemini Expressive TTS Network Call
// ============================================================================

type TtsPayload = {
  text: string;
  voiceName?: string;
  speakers?: Array<{ speaker: string; voiceName: string }>;
};

async function requestGeminiTts(payload: TtsPayload): Promise<{ data: string; mimeType: string }> {
  const now = Date.now();
  if (quotaDailyBlocked) {
    throw new TtsQuotaError(formatQuotaMessage(3600, true), 3600);
  }
  if (quotaBlockedUntil > now) {
    const remainSec = Math.ceil((quotaBlockedUntil - now) / 1000);
    throw new TtsQuotaError(formatQuotaMessage(remainSec, false), remainSec);
  }

  const apiKey = runtimeConfig.apiKey.trim();
  const server = runtimeConfig.serverUrl.trim().replace(/\/$/, '');
  const primaryModel = runtimeConfig.ttsModel.trim() || TTS_MODELS[0];

  if (!apiKey && !server) {
    throw new Error('Chưa kết nối Google AI Studio. Hãy nhập API Key trong mục Google AI Studio để dùng giọng đọc thật.');
  }

  const speechConfig = payload.speakers && payload.speakers.length === 2
    ? {
        multiSpeakerVoiceConfig: {
          speakerVoiceConfigs: payload.speakers.map(item => ({
            speaker: item.speaker,
            voiceConfig: { prebuiltVoiceConfig: { voiceName: item.voiceName } },
          })),
        },
      }
    : {
        voiceConfig: {
          prebuiltVoiceConfig: {
            voiceName: payload.voiceName || runtimeConfig.voiceName || 'Aoede',
          },
        },
      };

  const modelsToTry = [primaryModel, ...TTS_MODELS.filter(m => m !== primaryModel)];

  let lastErr: Error = new Error('Không tạo được giọng đọc AI.');
  let sawQuota: TtsQuotaError | undefined;

  for (const model of modelsToTry) {
    try {
      if (server && !apiKey) {
        const res = await fetch(`${server}/tts`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ model, text: payload.text, speechConfig }),
        });
        const data = await res.json().catch(() => ({})) as { data?: string; mimeType?: string; error?: string; retryAfter?: number };
        if (!res.ok || !data.data) {
          if (res.status === 429) {
            const { seconds, isDaily } = extractRetrySeconds(res.headers.get('retry-after'), { message: data.error });
            const secs = typeof data.retryAfter === 'number' && data.retryAfter > 0 ? data.retryAfter : seconds;
            sawQuota = new TtsQuotaError(formatQuotaMessage(secs, isDaily), secs);
            lastErr = sawQuota;
            continue;
          }
          lastErr = new Error(data.error || `Lỗi server giọng đọc AI (HTTP ${res.status}).`);
          if (![404, 503].includes(res.status)) throw lastErr;
          continue;
        }
        return { data: data.data, mimeType: data.mimeType || 'audio/L16;codec=pcm;rate=24000' };
      }

      const url = `${GEMINI_BASE}/models/${encodeURIComponent(model)}:generateContent`;
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: payload.text }] }],
          generationConfig: {
            responseModalities: ['AUDIO'],
            speechConfig,
          },
        }),
      });

      const json = await res.json().catch(() => ({})) as {
        candidates?: Array<{
          content?: {
            parts?: Array<{
              inlineData?: { data?: string; mimeType?: string };
            }>;
          };
        }>;
        error?: { message?: string; details?: Array<{ retryDelay?: string }> };
      };

      if (!res.ok) {
        if (res.status === 429) {
          const { seconds, isDaily } = extractRetrySeconds(res.headers.get('retry-after'), json.error);
          sawQuota = new TtsQuotaError(formatQuotaMessage(seconds, isDaily), seconds);
          lastErr = sawQuota;
          continue;
        }
        if (res.status === 401 || res.status === 403) {
          throw new Error('API Key Google AI Studio không hợp lệ hoặc chưa có quyền tạo giọng đọc AI.');
        }
        if (res.status === 503) {
          lastErr = new Error('Máy chủ giọng đọc AI đang quá tải tạm thời, vui lòng đợi khoảng 1 phút nữa rồi thử lại.');
          continue;
        }
        lastErr = new Error(json.error?.message || `Lỗi giọng đọc AI (HTTP ${res.status}).`);
        if (res.status !== 404) throw lastErr;
        continue;
      }

      const inline = json.candidates?.[0]?.content?.parts?.find(p => p.inlineData?.data)?.inlineData;
      if (!inline?.data) {
        lastErr = new Error('Gemini TTS không trả về dữ liệu âm thanh.');
        continue;
      }
      quotaBlockedUntil = 0;
      quotaDailyBlocked = false;
      return { data: inline.data, mimeType: inline.mimeType || 'audio/L16;codec=pcm;rate=24000' };
    } catch (err) {
      if (err instanceof TtsQuotaError) {
        sawQuota = err;
        lastErr = err;
        continue;
      }
      lastErr = err instanceof Error ? err : new Error('Không kết nối được tới máy chủ giọng đọc AI.');
      if (lastErr.message.includes('API Key')) throw lastErr;
    }
  }

  if (sawQuota) {
    if (sawQuota.message.includes('trong ngày')) {
      quotaDailyBlocked = true;
    } else {
      quotaBlockedUntil = Date.now() + sawQuota.waitSeconds * 1000;
    }
    throw sawQuota;
  }
  throw lastErr;
}

export async function synthesizeChineseSpeech(text: string, voiceOverride?: string): Promise<string> {
  const voice = voiceOverride || runtimeConfig.voiceName || 'Aoede';
  const cacheKey = `single:${voice}:${text.trim()}`;
  const cached = getCachedUrl(cacheKey);
  if (cached) return cached;

  const existing = inFlight.get(cacheKey);
  if (existing) return existing;

  const directive = text.trim().length <= 4
    ? `Hãy đọc từ tiếng Trung sau thật rõ ràng, chuẩn thanh điệu Bắc Kinh tự nhiên như người bản xứ (chỉ đọc đúng chữ Hán bên dưới, không thêm lời):\n${text.trim()}`
    : `Hãy đọc câu tiếng Trung sau bằng giọng người bản xứ tự nhiên, có nhấn nhá theo ngữ điệu, ngắt nghỉ và cảm xúc sinh động, giữ chuẩn 4 thanh điệu Quan thoại (chỉ đọc đúng nội dung tiếng Trung bên dưới, không thêm lời giải thích):\n${text.trim()}`;

  const job = requestGeminiTts({ text: directive, voiceName: voice })
    .then(({ data, mimeType }) => {
      const url = toPlayableAudioUrl(data, mimeType);
      putCachedUrl(cacheKey, url);
      return url;
    })
    .finally(() => {
      inFlight.delete(cacheKey);
    });

  inFlight.set(cacheKey, job);
  return job;
}

export async function synthesizeDialogueSpeech(
  lines: Array<{ speaker: string; hanzi: string }>,
  femaleVoice = 'Aoede',
  maleVoice = 'Puck',
): Promise<string> {
  const uniqueSpeakers: string[] = [];
  for (const line of lines) {
    const name = (line.speaker || 'A').trim();
    if (!uniqueSpeakers.includes(name)) uniqueSpeakers.push(name);
  }
  const speakerA = uniqueSpeakers[0] || 'A';
  const speakerB = uniqueSpeakers[1] || 'B';

  const scriptLines = lines.map(line => {
    const sp = (line.speaker || speakerA).trim();
    const mapped = sp === speakerA ? speakerA : speakerB;
    return `${mapped}: ${line.hanzi.trim()}`;
  });
  const script = scriptLines.join('\n');
  const cacheKey = `dialogue:${femaleVoice}:${maleVoice}:${script}`;
  const cached = getCachedUrl(cacheKey);
  if (cached) return cached;

  const existing = inFlight.get(cacheKey);
  if (existing) return existing;

  const directive = [
    'Hãy diễn đọc đoạn hội thoại tiếng Trung sau bằng giọng người Trung Quốc bản xứ thật tự nhiên, có nhấn nhá ngữ điệu, cảm xúc đời thường và chuẩn thanh điệu Quan thoại (chỉ đọc đúng lời thoại tiếng Trung):',
    '',
    script,
  ].join('\n');

  const speakers = uniqueSpeakers.length >= 2
    ? [
        { speaker: speakerA, voiceName: femaleVoice },
        { speaker: speakerB, voiceName: maleVoice },
      ]
    : undefined;

  const job = requestGeminiTts({ text: directive, voiceName: femaleVoice, speakers })
    .then(({ data, mimeType }) => {
      const url = toPlayableAudioUrl(data, mimeType);
      putCachedUrl(cacheKey, url);
      return url;
    })
    .finally(() => {
      inFlight.delete(cacheKey);
    });

  inFlight.set(cacheKey, job);
  return job;
}

// ============================================================================
// Cross-platform Audio Playback Controller (Web HTMLAudioElement + Expo Audio)
// ============================================================================

let webAudio: HTMLAudioElement | null = null;
let nativePlayer: AudioPlayer | null = null;
let playbackToken = 0;

export function stopNaturalAudio() {
  playbackToken++;
  if (Platform.OS === 'web' && webAudio) {
    try {
      webAudio.onended = null;
      webAudio.onerror = null;
      webAudio.pause();
      webAudio.currentTime = 0;
    } catch { /* ignore */ }
    webAudio = null;
  }
  if (nativePlayer) {
    try { nativePlayer.pause(); } catch { /* ignore */ }
  }
}

export function playAudioUrl(
  url: string,
  rate = 1,
  callbacks?: { onDone?: () => void; onError?: () => void },
): number {
  stopNaturalAudio();
  const token = ++playbackToken;

  if (Platform.OS === 'web' && typeof Audio !== 'undefined') {
    const audio = new Audio(url);
    audio.playbackRate = Math.max(0.5, Math.min(2, rate));
    audio.onended = () => {
      if (token === playbackToken) callbacks?.onDone?.();
    };
    audio.onerror = () => {
      if (token === playbackToken) callbacks?.onError?.();
    };
    webAudio = audio;
    void audio.play().catch(() => {
      if (token === playbackToken) callbacks?.onError?.();
    });
    return token;
  }

  try {
    nativePlayer ??= createAudioPlayer();
    nativePlayer.replace(url);
    try { nativePlayer.setPlaybackRate(Math.max(0.5, Math.min(2, rate))); } catch { /* ignore */ }
    nativePlayer.play();
    const sub = nativePlayer.addListener('playbackStatusUpdate', status => {
      if (status.didJustFinish) {
        sub.remove();
        if (token === playbackToken) callbacks?.onDone?.();
      }
    });
  } catch {
    callbacks?.onError?.();
  }
  return token;
}

export function isPlaybackActive(token: number): boolean {
  return token === playbackToken;
}
