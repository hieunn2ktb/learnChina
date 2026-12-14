import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { Word } from './content';

const AI_CONFIG_KEY = 'hanzi.ai.config.v1';
const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta';

export const DEFAULT_GEMINI_MODEL = process.env.EXPO_PUBLIC_GEMINI_MODEL || 'gemini-2.5-flash';
export const PRESET_MODELS = [
  { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash (Khuyên dùng)' },
  { id: 'gemini-flash-latest', label: 'Gemini Flash Latest (Tự động mới nhất)' },
  { id: 'gemini-2.5-flash-lite', label: 'Gemini 2.5 Flash-Lite (Tiết kiệm quota)' },
  { id: 'gemini-3-flash-preview', label: 'Gemini 3 Flash Preview' },
];

const FALLBACK_MODELS = [
  'gemini-2.5-flash-lite',
  'gemini-2.5-flash',
  'gemini-flash-latest',
  'gemini-flash-lite-latest',
  'gemini-3-flash-preview',
];

const EXCLUDED_MODEL_PARTS = ['embedding', 'imagen', '-tts', '-image', 'customtools', 'veo', 'lyria', 'aqa', 'robotics', 'computer-use'];

class GeminiHttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function normalizeModelId(model: string): string {
  return model.trim().replace(/^models\//, '') || DEFAULT_GEMINI_MODEL;
}

export type AiConfig = {
  apiKey: string;
  model: string;
  serverUrl: string;
  hskLevel: number;
};

const envApiKey = process.env.EXPO_PUBLIC_GEMINI_API_KEY?.trim() ?? '';
const envServerUrl = process.env.EXPO_PUBLIC_TUTOR_URL?.trim().replace(/\/$/, '') ?? '';

export const initialAiConfig: AiConfig = {
  apiKey: envApiKey,
  model: DEFAULT_GEMINI_MODEL,
  serverUrl: envServerUrl,
  hskLevel: 1,
};

export function isAiConfigured(config: AiConfig): boolean {
  return Boolean(config.apiKey.trim() || config.serverUrl.trim());
}

export function useAiConfig() {
  const [config, setConfig] = useState<AiConfig>(initialAiConfig);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(AI_CONFIG_KEY)
      .then(raw => {
        if (!active || !raw) return;
        const parsed = JSON.parse(raw) as Partial<AiConfig>;
        setConfig({
          apiKey: parsed.apiKey ?? envApiKey,
          model: parsed.model || DEFAULT_GEMINI_MODEL,
          serverUrl: parsed.serverUrl ?? envServerUrl,
          hskLevel: typeof parsed.hskLevel === 'number' ? parsed.hskLevel : 1,
        });
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setReady(true);
      });
    return () => { active = false; };
  }, []);

  const saveConfig = useCallback(async (next: Partial<AiConfig>) => {
    setConfig(prev => {
      const merged: AiConfig = {
        ...prev,
        ...next,
        apiKey: (next.apiKey ?? prev.apiKey).trim(),
        model: (next.model ?? prev.model).trim() || DEFAULT_GEMINI_MODEL,
        serverUrl: (next.serverUrl ?? prev.serverUrl).trim().replace(/\/$/, ''),
      };
      void AsyncStorage.setItem(AI_CONFIG_KEY, JSON.stringify(merged)).catch(() => undefined);
      return merged;
    });
  }, []);

  return { config, ready, saveConfig, configured: isAiConfigured(config) };
}

type InlineAudio = { mimeType: string; data: string };

function normalizeAudioMime(rawType?: string): string {
  const clean = (rawType || '').split(';')[0].trim().toLowerCase();
  if (clean === 'audio/x-m4a' || clean === 'audio/m4a' || clean === 'audio/mp4') return 'audio/mp4';
  if (clean === 'audio/webm' || clean === 'video/webm') return 'audio/webm';
  if (clean === 'audio/ogg' || clean === 'audio/wav' || clean === 'audio/mpeg' || clean === 'audio/mp3') {
    return clean === 'audio/mp3' ? 'audio/mpeg' : clean;
  }
  return Platform.OS === 'web' ? 'audio/webm' : 'audio/mp4';
}

export async function audioUriToBase64(uri: string, signal?: AbortSignal): Promise<InlineAudio> {
  const response = await fetch(uri, { signal });
  const blob = await response.blob();
  const mimeType = normalizeAudioMime(blob.type);
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Không thể đọc dữ liệu âm thanh.'));
    };
    reader.onerror = () => reject(new Error('Lỗi khi chuyển đổi bản thu âm.'));
    reader.readAsDataURL(blob);
  });
  const comma = dataUrl.indexOf(',');
  if (comma === -1) throw new Error('Dữ liệu âm thanh không hợp lệ.');
  return { mimeType, data: dataUrl.slice(comma + 1) };
}

function parseJsonResponse<T>(raw: string): T {
  const trimmed = raw.trim();
  const fenced = trimmed.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  try {
    return JSON.parse(fenced) as T;
  } catch {
    const start = fenced.indexOf('{');
    const end = fenced.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(fenced.slice(start, end + 1)) as T;
    }
    throw new Error('Phản hồi AI không đúng định dạng JSON.');
  }
}

function formatGeminiError(status: number, detail?: string): string {
  const extra = detail ? ` (Chi tiết: ${detail})` : '';
  if (status === 401 || status === 403) {
    return `API Key Google AI Studio không hợp lệ hoặc chưa được cấp quyền.${extra}`;
  }
  if (status === 404) {
    return `Model AI hiện tại không tồn tại hoặc không khả dụng trên khóa này.${extra}`;
  }
  if (status === 429) {
    return `Đã chạm giới hạn tốc độ / hạn mức miễn phí (Rate Limit) của Google AI Studio.${extra}`;
  }
  if (status === 503) {
    return `Model đang quá tải tạm thời trên Google AI Studio (HTTP 503). Hãy thử lại sau vài giây hoặc chuyển sang gemini-2.5-flash-lite.${extra}`;
  }
  if (status === 400) {
    return `Yêu cầu gửi tới Google AI Studio không hợp lệ.${extra}`;
  }
  return detail || `Lỗi kết nối Google AI Studio (HTTP ${status}).`;
}

type GenerateOptions = {
  config: AiConfig;
  system: string;
  prompt: string;
  audioUri?: string;
  temperature?: number;
  signal?: AbortSignal;
};

async function callGeminiOnce<T>({ config, system, prompt, audio, temperature, signal, model }: {
  config: AiConfig;
  system: string;
  prompt: string;
  audio?: InlineAudio;
  temperature: number;
  signal?: AbortSignal;
  model: string;
}): Promise<T> {
  const server = config.serverUrl.trim().replace(/\/$/, '');
  const apiKey = config.apiKey.trim();

  if (server && !apiKey) {
    const res = await fetch(`${server}/ai`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        system,
        prompt,
        temperature,
        audioBase64: audio?.data,
        audioMimeType: audio?.mimeType,
      }),
      signal,
    });
    const payload = await res.json().catch(() => ({})) as { text?: string; error?: string };
    if (!res.ok) throw new GeminiHttpError(res.status, payload.error || formatGeminiError(res.status));
    if (!payload.text) throw new Error('Server AI trả về nội dung rỗng.');
    return parseJsonResponse<T>(payload.text);
  }

  if (!apiKey) {
    throw new Error('Chưa cấu hình Google AI Studio API Key. Hãy vào mục "Google AI Studio" để nhập khóa.');
  }

  const parts: Array<{ text: string } | { inlineData: InlineAudio }> = [{ text: prompt }];
  if (audio) parts.push({ inlineData: audio });

  const url = `${GEMINI_BASE}/models/${encodeURIComponent(model)}:generateContent`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
    },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts }],
      generationConfig: {
        temperature,
        responseMimeType: 'application/json',
      },
    }),
    signal,
  });

  const data = await res.json().catch(() => ({})) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    error?: { message?: string };
  };

  if (!res.ok) {
    throw new GeminiHttpError(res.status, formatGeminiError(res.status, data.error?.message));
  }

  const text = data.candidates?.[0]?.content?.parts?.map(part => part.text ?? '').join('').trim();
  if (!text) throw new Error('Gemini chưa trả về nội dung. Vui lòng thử lại.');
  return parseJsonResponse<T>(text);
}

async function callGeminiJson<T>({ config, system, prompt, audioUri, temperature = 0.65, signal }: GenerateOptions): Promise<T> {
  const audio = audioUri ? await audioUriToBase64(audioUri, signal) : undefined;
  const primaryModel = normalizeModelId(config.model);

  try {
    return await callGeminiOnce<T>({ config, system, prompt, audio, temperature, signal, model: primaryModel });
  } catch (err) {
    if (signal?.aborted) throw err;
    const retryable = err instanceof GeminiHttpError && [404, 429, 503].includes(err.status);
    if (!retryable) throw err;

    const fallbacks = FALLBACK_MODELS.filter(m => m !== primaryModel).slice(0, 3);
    for (const fallbackModel of fallbacks) {
      try {
        return await callGeminiOnce<T>({ config, system, prompt, audio, temperature, signal, model: fallbackModel });
      } catch (fallbackErr) {
        if (signal?.aborted) throw fallbackErr;
        if (fallbackErr instanceof GeminiHttpError && [401, 403].includes(fallbackErr.status)) {
          throw fallbackErr;
        }
      }
    }
    throw err;
  }
}

export async function listAvailableModels(config: AiConfig, signal?: AbortSignal): Promise<string[]> {
  const server = config.serverUrl.trim().replace(/\/$/, '');
  const apiKey = config.apiKey.trim();

  if (server && !apiKey) {
    const res = await fetch(`${server}/models`, { signal });
    const data = await res.json().catch(() => ({})) as { models?: string[]; error?: string };
    if (!res.ok) throw new Error(data.error || formatGeminiError(res.status));
    return data.models ?? [];
  }

  if (!apiKey) throw new Error('Vui lòng nhập API Key Google AI Studio trước khi kiểm tra.');

  const res = await fetch(`${GEMINI_BASE}/models?pageSize=100`, {
    headers: { 'x-goog-api-key': apiKey },
    signal,
  });
  const data = await res.json().catch(() => ({})) as {
    models?: Array<{ name?: string; supportedGenerationMethods?: string[] }>;
    error?: { message?: string };
  };
  if (!res.ok) throw new Error(formatGeminiError(res.status, data.error?.message));

  return (data.models ?? [])
    .filter(item => item.name?.includes('gemini') && item.supportedGenerationMethods?.includes('generateContent'))
    .map(item => item.name!.replace(/^models\//, ''))
    .filter(name => !EXCLUDED_MODEL_PARTS.some(part => name.toLowerCase().includes(part)))
    .sort((a, b) => {
      const score = (name: string) => (name.includes('2.5-flash') ? 0 : name.includes('flash') ? 1 : 2);
      return score(a) - score(b);
    });
}

export async function testAiConnection(config: AiConfig, signal?: AbortSignal): Promise<{
  ok: boolean;
  reply: string;
  usedModel: string;
  switchedFrom?: string;
}> {
  const requested = normalizeModelId(config.model);
  const runProbe = async (modelId: string) => callGeminiOnce<{ reply: string }>({
    config,
    model: modelId,
    system: 'Bạn là trợ lý tiếng Trung. Trả về JSON đúng mẫu {"reply": "..."}.',
    prompt: 'Hãy chào người học bằng tiếng Trung (kèm pinyin và tiếng Việt ngắn gọn).',
    temperature: 0.3,
    signal,
  });

  try {
    const result = await runProbe(requested);
    return {
      ok: true,
      reply: result.reply || '你好！(Nǐ hǎo!) Kết nối thành công!',
      usedModel: requested,
    };
  } catch (firstErr) {
    const retryable = firstErr instanceof GeminiHttpError && [404, 429, 503].includes(firstErr.status);
    if (!retryable) throw firstErr;

    const candidates = [...new Set(FALLBACK_MODELS.filter(m => m !== requested))];
    try {
      const available = await listAvailableModels(config, signal);
      for (const m of available) {
        if (m !== requested && !candidates.includes(m)) candidates.push(m);
      }
    } catch {
      // Keep built-in fallback list
    }

    for (const candidate of candidates.slice(0, 6)) {
      try {
        const result = await runProbe(candidate);
        return {
          ok: true,
          reply: result.reply || '你好！(Nǐ hǎo!) Kết nối thành công!',
          usedModel: candidate,
          switchedFrom: requested,
        };
      } catch (err) {
        if (err instanceof GeminiHttpError && [401, 403].includes(err.status)) throw err;
      }
    }
    throw firstErr;
  }
}

// ============================================================================
// 1. LUYỆN NÓI & HỘI THOẠI (SPEAKING)
// ============================================================================

export type SpeakingTurnResult = {
  transcript: string;
  transcriptPinyin?: string;
  reply: string;
  replyPinyin: string;
  meaning: string;
  feedback: string;
  pronunciationScore?: number;
  pronunciationFeedback?: string;
  exercise?: string;
  words: Word[];
};

export async function runSpeakingTurn(params: {
  config: AiConfig;
  topic: string;
  role: string;
  level: number;
  history: Array<{ role: 'user' | 'assistant'; text: string }>;
  text?: string;
  audioUri?: string;
  signal?: AbortSignal;
}): Promise<SpeakingTurnResult> {
  const historyText = params.history
    .slice(-8)
    .map(item => `${item.role === 'user' ? 'Người học' : 'Gia sư'}: ${item.text}`)
    .join('\n');

  const system = [
    'Bạn là gia sư tiếng Trung bản xứ thân thiện dạy người Việt.',
    'Luôn trả về JSON thuần hợp lệ theo đúng schema, không thêm text ngoài JSON.',
    'Mọi giải thích, nhận xét, nghĩa phải viết bằng tiếng Việt rõ ràng, dễ hiểu.',
    'Điều chỉnh từ vựng và ngữ pháp phù hợp cấp độ HSK của người học.',
  ].join(' ');

  const prompt = [
    `Chủ đề hội thoại: "${params.topic}" (Vai của bạn: ${params.role}).`,
    `Trình độ mục tiêu: HSK ${params.level}.`,
    historyText ? `Lịch sử hội thoại gần đây:\n${historyText}` : '',
    params.audioUri
      ? 'Người học vừa gửi bản ghi âm tiếng Trung. Hãy nghe kỹ audio, chép lại chính xác những gì họ nói (transcript), chấm điểm phát âm & thanh điệu (0-100), nhận xét lỗi thanh điệu/phụ âm/ngữ điệu, rồi đáp lại tự nhiên.'
      : `Người học vừa nhập: "${params.text ?? ''}". Hãy phản hồi tự nhiên bằng tiếng Trung và góp ý sửa lỗi nếu có.`,
    'Trả về JSON đúng cấu trúc:',
    JSON.stringify({
      transcript: 'Câu chữ Hán người học nói/viết',
      transcriptPinyin: 'Pinyin của câu người học',
      reply: 'Câu đáp lại tự nhiên bằng chữ Hán (1-2 câu ngắn)',
      replyPinyin: 'Pinyin đầy đủ thanh điệu của reply',
      meaning: 'Dịch nghĩa tiếng Việt của reply',
      feedback: 'Nhận xét ngữ pháp/cách diễn đạt bằng tiếng Việt (khen + gợi ý tự nhiên hơn nếu cần)',
      pronunciationScore: 85,
      pronunciationFeedback: 'Nhận xét phát âm & thanh điệu (nếu có audio, nếu chỉ gõ chữ thì để chuỗi rỗng)',
      exercise: 'Gợi ý 1 mẫu câu hoặc câu hỏi nhỏ để người học trả lời lượt tiếp theo',
      words: [{ hanzi: '谢谢', pinyin: 'xiè xie', meaning: 'cảm ơn' }],
    }),
  ].filter(Boolean).join('\n\n');

  const res = await callGeminiJson<SpeakingTurnResult>({
    config: params.config,
    system,
    prompt,
    audioUri: params.audioUri,
    temperature: 0.7,
    signal: params.signal,
  });

  return {
    transcript: res.transcript || params.text || '(Bản thu âm)',
    transcriptPinyin: res.transcriptPinyin || '',
    reply: res.reply || '很好！我们继续聊吧。',
    replyPinyin: res.replyPinyin || '',
    meaning: res.meaning || '',
    feedback: res.feedback || '',
    pronunciationScore: typeof res.pronunciationScore === 'number' ? Math.max(0, Math.min(100, Math.round(res.pronunciationScore))) : undefined,
    pronunciationFeedback: res.pronunciationFeedback || '',
    exercise: res.exercise || '',
    words: Array.isArray(res.words) ? res.words.filter(w => w?.hanzi && w?.meaning).slice(0, 4) : [],
  };
}

export type PronunciationEval = {
  score: number;
  heardHanzi: string;
  heardPinyin: string;
  toneFeedback: string;
  tips: string;
};

export async function evaluatePronunciation(params: {
  config: AiConfig;
  targetHanzi: string;
  targetPinyin: string;
  targetMeaning: string;
  audioUri: string;
  signal?: AbortSignal;
}): Promise<PronunciationEval> {
  const system = 'Bạn là chuyên gia huấn luyện phát âm tiếng Trung Quan thoại cho người Việt. Chỉ trả về JSON hợp lệ.';
  const prompt = [
    `Câu mẫu cần đọc: "${params.targetHanzi}" (${params.targetPinyin}) - Nghĩa: ${params.targetMeaning}.`,
    'Hãy nghe bản thu âm của người học, so sánh với câu mẫu, chấm điểm từ 0 đến 100, chỉ rõ âm/thanh điệu nào đọc tốt hoặc bị lệch (thanh 1/2/3/4, âm bật hơi, uốn lưỡi zh/ch/sh/r).',
    'Trả về JSON đúng cấu trúc:',
    JSON.stringify({
      score: 82,
      heardHanzi: 'Những gì bạn nghe được bằng chữ Hán',
      heardPinyin: 'Pinyin nghe được',
      toneFeedback: 'Nhận xét chi tiết từng từ/thanh điệu bị sai hoặc đúng bằng tiếng Việt',
      tips: '1-2 mẹo luyện miệng/hơi ngắn gọn để cải thiện ngay',
    }),
  ].join('\n\n');

  const res = await callGeminiJson<PronunciationEval>({
    config: params.config,
    system,
    prompt,
    audioUri: params.audioUri,
    temperature: 0.3,
    signal: params.signal,
  });

  return {
    score: typeof res.score === 'number' ? Math.max(0, Math.min(100, Math.round(res.score))) : 0,
    heardHanzi: res.heardHanzi || '',
    heardPinyin: res.heardPinyin || '',
    toneFeedback: res.toneFeedback || 'Chưa nhận diện rõ bản thu, hãy thử đọc chậm và rõ hơn.',
    tips: res.tips || '',
  };
}

// ============================================================================
// 2. LUYỆN NGHE (LISTENING)
// ============================================================================

export type ListeningLine = { speaker: string; hanzi: string; pinyin: string; meaning: string };
export type QuizQuestion = { question: string; options: string[]; answerIndex: number; explanation: string };

export type AiListeningLesson = {
  title: string;
  level: number;
  topic: string;
  lines: ListeningLine[];
  dictationSentence: { hanzi: string; pinyin: string; meaning: string };
  questions: QuizQuestion[];
  words: Word[];
};

export async function generateListeningLesson(params: {
  config: AiConfig;
  level: number;
  topic: string;
  signal?: AbortSignal;
}): Promise<AiListeningLesson> {
  const system = 'Bạn là giáo viên tiếng Trung biên soạn bài luyện nghe chuẩn HSK cho người Việt. Chỉ trả về JSON hợp lệ.';
  const prompt = [
    `Hãy tạo 1 bài luyện nghe tiếng Trung trình độ HSK ${params.level} về chủ đề "${params.topic}".`,
    'Yêu cầu: Hội thoại tự nhiên gồm 4-5 câu giữa A và B, 3 câu hỏi trắc nghiệm nghe hiểu (mỗi câu 4 đáp án bằng tiếng Việt, chỉ 1 đáp án đúng), 1 câu trích ra để luyện nghe chép chính tả, và 4 từ vựng trọng tâm.',
    'Trả về JSON đúng cấu trúc:',
    JSON.stringify({
      title: 'Tiêu đề ngắn tiếng Việt',
      level: params.level,
      topic: params.topic,
      lines: [{ speaker: 'A', hanzi: '你好！', pinyin: 'Nǐ hǎo!', meaning: 'Xin chào!' }],
      dictationSentence: { hanzi: '我想喝一杯热茶。', pinyin: 'Wǒ xiǎng hē yì bēi rè chá.', meaning: 'Tôi muốn uống một cốc trà nóng.' },
      questions: [{ question: 'Câu hỏi nghe hiểu?', options: ['A', 'B', 'C', 'D'], answerIndex: 0, explanation: 'Giải thích ngắn bằng tiếng Việt.' }],
      words: [{ hanzi: '热茶', pinyin: 'rè chá', meaning: 'trà nóng' }],
    }),
  ].join('\n\n');

  const res = await callGeminiJson<AiListeningLesson>({
    config: params.config,
    system,
    prompt,
    temperature: 0.85,
    signal: params.signal,
  });

  return {
    title: res.title || `Bài nghe ${params.topic}`,
    level: params.level,
    topic: params.topic,
    lines: Array.isArray(res.lines) ? res.lines.filter(l => l?.hanzi) : [],
    dictationSentence: res.dictationSentence?.hanzi
      ? res.dictationSentence
      : (res.lines?.[0] ?? { hanzi: '你好！', pinyin: 'Nǐ hǎo!', meaning: 'Xin chào!' }),
    questions: Array.isArray(res.questions) ? res.questions.filter(q => q?.question && Array.isArray(q.options)) : [],
    words: Array.isArray(res.words) ? res.words.filter(w => w?.hanzi && w?.meaning).slice(0, 6) : [],
  };
}

export type DictationGrade = {
  score: number;
  correct: boolean;
  feedback: string;
  tip: string;
};

export async function gradeDictation(params: {
  config: AiConfig;
  expectedHanzi: string;
  expectedPinyin: string;
  userInput: string;
  signal?: AbortSignal;
}): Promise<DictationGrade> {
  const system = 'Bạn là giáo viên tiếng Trung chấm bài nghe chép chính tả cho người Việt. Chỉ trả về JSON hợp lệ.';
  const prompt = [
    `Câu gốc: "${params.expectedHanzi}" (${params.expectedPinyin}).`,
    `Người học nghe và viết lại: "${params.userInput}".`,
    'Hãy chấm điểm 0-100 (chấp nhận cả gõ chữ Hán hoặc Pinyin nếu đúng âm, nhưng khuyến khích chữ Hán), chỉ ra chỗ thiếu/sai/nhầm đồng âm và mẹo phân biệt.',
    'Trả về JSON:',
    JSON.stringify({ score: 90, correct: true, feedback: 'Nhận xét chi tiết bằng tiếng Việt', tip: 'Mẹo ngắn để nhớ chữ hoặc phân biệt âm' }),
  ].join('\n\n');

  const res = await callGeminiJson<DictationGrade>({
    config: params.config,
    system,
    prompt,
    temperature: 0.25,
    signal: params.signal,
  });

  return {
    score: typeof res.score === 'number' ? Math.max(0, Math.min(100, Math.round(res.score))) : 0,
    correct: Boolean(res.correct),
    feedback: res.feedback || '',
    tip: res.tip || '',
  };
}

// ============================================================================
// 3. LUYỆN ĐỌC (READING)
// ============================================================================

export type ReadingSentence = { hanzi: string; pinyin: string; meaning: string };

export type AiReadingPassage = {
  title: string;
  titlePinyin: string;
  titleMeaning: string;
  level: number;
  topic: string;
  sentences: ReadingSentence[];
  questions: QuizQuestion[];
  words: Word[];
};

export async function generateReadingPassage(params: {
  config: AiConfig;
  level: number;
  topic: string;
  signal?: AbortSignal;
}): Promise<AiReadingPassage> {
  const system = 'Bạn là giáo viên tiếng Trung biên soạn bài luyện đọc hiểu HSK cho người Việt. Chỉ trả về JSON hợp lệ.';
  const prompt = [
    `Tạo 1 đoạn văn luyện đọc tiếng Trung chuẩn HSK ${params.level} về chủ đề "${params.topic}".`,
    'Đoạn văn dài 4-6 câu có mạch truyện rõ ràng, chia thành mảng sentences (mỗi câu gồm hanzi, pinyin chuẩn dấu thanh, meaning tiếng Việt).',
    'Kèm 3 câu hỏi đọc hiểu trắc nghiệm (4 đáp án, giải thích bằng tiếng Việt) và 5 từ vựng đáng chú ý.',
    'Trả về JSON đúng cấu trúc:',
    JSON.stringify({
      title: '周末的计划',
      titlePinyin: 'Zhōumò de jìhuà',
      titleMeaning: 'Kế hoạch cuối tuần',
      level: params.level,
      topic: params.topic,
      sentences: [{ hanzi: '今天天气很好。', pinyin: 'Jīntiān tiānqì hěn hǎo.', meaning: 'Hôm nay thời tiết rất đẹp.' }],
      questions: [{ question: 'Câu hỏi đọc hiểu?', options: ['A', 'B', 'C', 'D'], answerIndex: 0, explanation: 'Giải thích...' }],
      words: [{ hanzi: '计划', pinyin: 'jì huà', meaning: 'kế hoạch', example: '我有一个好计划。' }],
    }),
  ].join('\n\n');

  const res = await callGeminiJson<AiReadingPassage>({
    config: params.config,
    system,
    prompt,
    temperature: 0.85,
    signal: params.signal,
  });

  return {
    title: res.title || params.topic,
    titlePinyin: res.titlePinyin || '',
    titleMeaning: res.titleMeaning || params.topic,
    level: params.level,
    topic: params.topic,
    sentences: Array.isArray(res.sentences) ? res.sentences.filter(s => s?.hanzi) : [],
    questions: Array.isArray(res.questions) ? res.questions.filter(q => q?.question && Array.isArray(q.options)) : [],
    words: Array.isArray(res.words) ? res.words.filter(w => w?.hanzi && w?.meaning).slice(0, 6) : [],
  };
}

export type SentenceExplanation = {
  pinyin: string;
  meaning: string;
  grammarPoints: string[];
  breakdown: Array<{ hanzi: string; pinyin: string; meaning: string }>;
};

export async function explainChineseSentence(params: {
  config: AiConfig;
  sentence: string;
  signal?: AbortSignal;
}): Promise<SentenceExplanation> {
  const system = 'Bạn là giáo viên tiếng Trung giải thích ngữ pháp & tách từ chi tiết cho người Việt. Chỉ trả về JSON hợp lệ.';
  const prompt = [
    `Phân tích câu tiếng Trung sau: "${params.sentence}"`,
    'Trả về JSON đúng cấu trúc:',
    JSON.stringify({
      pinyin: 'Pinyin đầy đủ của câu',
      meaning: 'Dịch tự nhiên sang tiếng Việt',
      grammarPoints: ['Giải thích điểm ngữ pháp 1', 'Giải thích điểm ngữ pháp 2'],
      breakdown: [{ hanzi: '今天', pinyin: 'jīntiān', meaning: 'hôm nay' }],
    }),
  ].join('\n\n');

  const res = await callGeminiJson<SentenceExplanation>({
    config: params.config,
    system,
    prompt,
    temperature: 0.3,
    signal: params.signal,
  });

  return {
    pinyin: res.pinyin || '',
    meaning: res.meaning || '',
    grammarPoints: Array.isArray(res.grammarPoints) ? res.grammarPoints : [],
    breakdown: Array.isArray(res.breakdown) ? res.breakdown : [],
  };
}

// ============================================================================
// 4. LUYỆN VIẾT (WRITING)
// ============================================================================

export type AiWritingPrompt = {
  title: string;
  instruction: string;
  targetVietnamese?: string;
  keywords: Word[];
  grammarHint: string;
  sampleAnswer: string;
  samplePinyin: string;
};

export async function generateWritingPrompt(params: {
  config: AiConfig;
  level: number;
  mode: 'sentence' | 'paragraph' | 'translate';
  topic: string;
  signal?: AbortSignal;
}): Promise<AiWritingPrompt> {
  const modeDesc = params.mode === 'sentence'
    ? 'Đặt 1-2 câu hoàn chỉnh sử dụng các từ khóa cho sẵn'
    : params.mode === 'paragraph'
      ? 'Viết đoạn văn ngắn 3-5 câu về chủ đề'
      : 'Dịch 1-2 câu tiếng Việt sang tiếng Trung tự nhiên';

  const system = 'Bạn là giáo viên tiếng Trung ra đề luyện viết chuẩn HSK cho người Việt. Chỉ trả về JSON hợp lệ.';
  const prompt = [
    `Tạo 1 đề luyện viết tiếng Trung trình độ HSK ${params.level}, dạng "${modeDesc}", chủ đề "${params.topic}".`,
    'Trả về JSON đúng cấu trúc:',
    JSON.stringify({
      title: 'Tên bài viết ngắn gọn',
      instruction: 'Yêu cầu bài viết rõ ràng bằng tiếng Việt',
      targetVietnamese: 'Câu tiếng Việt cần dịch (chỉ điền nếu dạng dịch, dạng khác để chuỗi rỗng)',
      keywords: [{ hanzi: '喜欢', pinyin: 'xǐ huan', meaning: 'thích' }],
      grammarHint: 'Gợi ý cấu trúc ngữ pháp nên dùng',
      sampleAnswer: 'Đáp án mẫu bằng chữ Hán',
      samplePinyin: 'Pinyin của đáp án mẫu',
    }),
  ].join('\n\n');

  const res = await callGeminiJson<AiWritingPrompt>({
    config: params.config,
    system,
    prompt,
    temperature: 0.85,
    signal: params.signal,
  });

  return {
    title: res.title || `Luyện viết HSK ${params.level}`,
    instruction: res.instruction || 'Hãy viết câu tiếng Trung theo chủ đề.',
    targetVietnamese: res.targetVietnamese || '',
    keywords: Array.isArray(res.keywords) ? res.keywords.filter(w => w?.hanzi) : [],
    grammarHint: res.grammarHint || '',
    sampleAnswer: res.sampleAnswer || '',
    samplePinyin: res.samplePinyin || '',
  };
}

export type AiWritingFeedback = {
  score: number;
  corrected: string;
  correctedPinyin: string;
  meaning: string;
  praise: string;
  errors: Array<{ original: string; suggestion: string; reason: string }>;
  tips: string;
  words: Word[];
};

export async function gradeWritingSubmission(params: {
  config: AiConfig;
  level: number;
  promptTitle: string;
  instruction: string;
  submission: string;
  signal?: AbortSignal;
}): Promise<AiWritingFeedback> {
  const system = 'Bạn là giáo viên chấm bài viết tiếng Trung HSK rất tận tâm cho người Việt. Chỉ trả về JSON hợp lệ.';
  const prompt = [
    `Đề bài (HSK ${params.level}): ${params.promptTitle} — ${params.instruction}`,
    `Bài viết của người học:\n"${params.submission}"`,
    'Hãy chấm điểm 0-100, viết lại phiên bản chuẩn tự nhiên hơn (corrected + pinyin + nghĩa), liệt kê từng lỗi sai ngữ pháp/dùng từ/chính tả, khen điểm tốt, đưa mẹo cải thiện, và gợi ý 2-4 từ vựng hay nên lưu.',
    'Trả về JSON đúng cấu trúc:',
    JSON.stringify({
      score: 86,
      corrected: 'Phiên bản chữ Hán tự nhiên đã sửa',
      correctedPinyin: 'Pinyin của bản đã sửa',
      meaning: 'Nghĩa tiếng Việt của bản đã sửa',
      praise: 'Điểm làm tốt trong bài viết',
      errors: [{ original: 'Đoạn sai', suggestion: 'Cách sửa đúng', reason: 'Giải thích ngắn bằng tiếng Việt' }],
      tips: 'Mẹo ngữ pháp / diễn đạt để viết hay hơn',
      words: [{ hanzi: '周末', pinyin: 'zhōu mò', meaning: 'cuối tuần' }],
    }),
  ].join('\n\n');

  const res = await callGeminiJson<AiWritingFeedback>({
    config: params.config,
    system,
    prompt,
    temperature: 0.35,
    signal: params.signal,
  });

  return {
    score: typeof res.score === 'number' ? Math.max(0, Math.min(100, Math.round(res.score))) : 0,
    corrected: res.corrected || params.submission,
    correctedPinyin: res.correctedPinyin || '',
    meaning: res.meaning || '',
    praise: res.praise || '',
    errors: Array.isArray(res.errors) ? res.errors.filter(e => e?.original || e?.suggestion) : [],
    tips: res.tips || '',
    words: Array.isArray(res.words) ? res.words.filter(w => w?.hanzi && w?.meaning).slice(0, 4) : [],
  };
}

export type CharacterAnalysis = {
  hanzi: string;
  pinyin: string;
  meaning: string;
  radicals: string;
  mnemonic: string;
  strokeTip: string;
  compounds: Word[];
};

export async function analyzeHanziCharacter(params: {
  config: AiConfig;
  hanzi: string;
  signal?: AbortSignal;
}): Promise<CharacterAnalysis> {
  const system = 'Bạn là chuyên gia chiết tự chữ Hán dạy người Việt. Giải thích ngắn gọn, sinh động, dễ nhớ. Chỉ trả về JSON hợp lệ.';
  const prompt = [
    `Phân tích chữ Hán: "${params.hanzi.trim()}"`,
    'Nêu Pinyin, nghĩa tiếng Việt, bộ thủ & cấu tạo chữ, mẹo ghi nhớ hình ảnh (mnemonic), lưu ý thứ tự nét dễ nhầm, và 3 từ ghép thông dụng.',
    'Trả về JSON đúng cấu trúc:',
    JSON.stringify({
      hanzi: params.hanzi.trim(),
      pinyin: 'hǎo',
      meaning: 'tốt, khỏe',
      radicals: 'Bộ Nữ (女 - người phụ nữ) + Bộ Tử (子 - con trai)',
      mnemonic: 'Người mẹ ôm đứa con bên cạnh tượng trưng cho điều tốt đẹp.',
      strokeTip: 'Viết bộ 女 bên trái trước, sau đó viết bộ 子 bên phải từ trên xuống.',
      compounds: [{ hanzi: '你好', pinyin: 'nǐ hǎo', meaning: 'xin chào', example: '你好吗？' }],
    }),
  ].join('\n\n');

  const res = await callGeminiJson<CharacterAnalysis>({
    config: params.config,
    system,
    prompt,
    temperature: 0.4,
    signal: params.signal,
  });

  return {
    hanzi: res.hanzi || params.hanzi.trim(),
    pinyin: res.pinyin || '',
    meaning: res.meaning || '',
    radicals: res.radicals || '',
    mnemonic: res.mnemonic || '',
    strokeTip: res.strokeTip || '',
    compounds: Array.isArray(res.compounds) ? res.compounds.filter(w => w?.hanzi && w?.meaning).slice(0, 4) : [],
  };
}
