import { createServer } from 'node:http';

const GEMINI_API_KEY = process.env.GEMINI_API_KEY?.trim() || '';
const DEFAULT_MODEL = process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash';
const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta';

const port = Number(process.env.TUTOR_PORT ?? process.env.PORT ?? 8787);
const host = process.env.TUTOR_HOST ?? '127.0.0.1';
const allowedOrigins = new Set(
  (process.env.TUTOR_WEB_ORIGIN ?? 'http://localhost:8081,http://127.0.0.1:8081')
    .split(',')
    .map(item => item.trim())
    .filter(Boolean),
);
const maxBytes = 15 * 1024 * 1024;
const recent = new Map();

function applyCors(request, response) {
  const reqOrigin = request.headers.origin;
  if (!reqOrigin) return true;
  if (allowedOrigins.has('*')) {
    response.setHeader('Access-Control-Allow-Origin', '*');
  } else if (allowedOrigins.has(reqOrigin)) {
    response.setHeader('Access-Control-Allow-Origin', reqOrigin);
  } else {
    return false;
  }
  response.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  response.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  return true;
}

async function readBody(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > maxBytes) {
      request.resume();
      throw Object.assign(new Error('Dữ liệu gửi lên vượt quá 15MB.'), { status: 413 });
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function callGemini({ model, system, prompt, audioBase64, audioMimeType, temperature = 0.65 }) {
  if (!GEMINI_API_KEY) {
    throw Object.assign(new Error('Thiếu GEMINI_API_KEY trong tệp .env của server.'), { status: 500 });
  }
  const parts = [{ text: prompt }];
  if (audioBase64 && audioMimeType) {
    parts.push({ inlineData: { mimeType: audioMimeType, data: audioBase64 } });
  }
  const targetModel = (model || DEFAULT_MODEL).trim().replace(/^models\//, '');
  const url = `${GEMINI_BASE}/models/${encodeURIComponent(targetModel)}:generateContent`;
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': GEMINI_API_KEY,
    },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts }],
      generationConfig: {
        temperature,
        responseMimeType: 'application/json',
      },
    }),
    signal: AbortSignal.timeout(45000),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const msg = data?.error?.message || `Google AI Studio HTTP ${response.status}`;
    throw Object.assign(new Error(msg), { status: response.status });
  }

  const text = data?.candidates?.[0]?.content?.parts?.map(part => part.text ?? '').join('').trim();
  if (!text) throw Object.assign(new Error('Gemini trả về nội dung rỗng.'), { status: 502 });
  return text;
}

function parseJson(raw) {
  const fenced = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  try {
    return JSON.parse(fenced);
  } catch {
    const start = fenced.indexOf('{');
    const end = fenced.lastIndexOf('}');
    if (start !== -1 && end > start) return JSON.parse(fenced.slice(start, end + 1));
    throw Object.assign(new Error('Phản hồi AI không đúng JSON.'), { status: 502 });
  }
}

const server = createServer(async (request, response) => {
  const send = (status, body) => {
    response.statusCode = status;
    response.setHeader('Content-Type', 'application/json; charset=utf-8');
    response.end(body ? JSON.stringify(body) : undefined);
  };

  if (!applyCors(request, response)) return send(403, { error: 'Origin not allowed' });
  if (request.method === 'OPTIONS') return send(204);

  const pathname = new URL(request.url || '/', `http://${host}:${port}`).pathname;

  if (request.method === 'GET' && pathname === '/health') {
    return send(200, { ok: true, configured: Boolean(GEMINI_API_KEY), model: DEFAULT_MODEL });
  }

  // Rate limit per client IP (25 requests / minute)
  const now = Date.now();
  const address = request.socket.remoteAddress ?? '';
  for (const [name, bucket] of recent) if (now - bucket.start >= 60000) recent.delete(name);
  const bucket = recent.get(address) ?? { start: now, count: 0 };
  if (++bucket.count > 25) return send(429, { error: 'Gửi quá nhiều yêu cầu, vui lòng thử lại sau ít giây.' });
  recent.set(address, bucket);

  try {
    if (request.method === 'GET' && pathname === '/models') {
      if (!GEMINI_API_KEY) return send(500, { error: 'Thiếu GEMINI_API_KEY trong tệp .env.' });
      const res = await fetch(`${GEMINI_BASE}/models?pageSize=100`, {
        headers: { 'x-goog-api-key': GEMINI_API_KEY },
        signal: AbortSignal.timeout(20000),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return send(res.status, { error: data?.error?.message || 'Không tải được danh sách model.' });
      const excluded = ['embedding', 'imagen', '-tts', '-image', 'customtools', 'veo', 'lyria', 'aqa', 'robotics', 'computer-use'];
      const models = (data.models || [])
        .filter(item => item.name?.includes('gemini') && item.supportedGenerationMethods?.includes('generateContent'))
        .map(item => item.name.replace(/^models\//, ''))
        .filter(name => !excluded.some(part => name.toLowerCase().includes(part)));
      return send(200, { models });
    }

    if (request.method === 'POST' && pathname === '/tts') {
      if (!GEMINI_API_KEY) return send(500, { error: 'Thiếu GEMINI_API_KEY trong tệp .env.' });
      const raw = await readBody(request);
      let body;
      try { body = JSON.parse(raw.toString('utf8')); }
      catch { return send(400, { error: 'JSON không hợp lệ.' }); }

      const targetModel = (typeof body.model === 'string' && body.model.trim() ? body.model.trim() : 'gemini-2.5-flash-preview-tts').replace(/^models\//, '');
      const url = `${GEMINI_BASE}/models/${encodeURIComponent(targetModel)}:generateContent`;
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': GEMINI_API_KEY,
        },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: String(body.text || '') }] }],
          generationConfig: {
            responseModalities: ['AUDIO'],
            speechConfig: body.speechConfig || {
              voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Aoede' } },
            },
          },
        }),
        signal: AbortSignal.timeout(45000),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) return send(res.status, { error: json?.error?.message || `Gemini TTS HTTP ${res.status}` });
      const inline = json?.candidates?.[0]?.content?.parts?.find(p => p.inlineData?.data)?.inlineData;
      if (!inline?.data) return send(502, { error: 'Gemini TTS không trả về dữ liệu âm thanh.' });
      return send(200, { data: inline.data, mimeType: inline.mimeType || 'audio/L16;codec=pcm;rate=24000' });
    }

    if (request.method === 'POST' && pathname === '/ai') {
      const raw = await readBody(request);
      let body;
      try { body = JSON.parse(raw.toString('utf8')); }
      catch { return send(400, { error: 'JSON không hợp lệ.' }); }

      const text = await callGemini({
        model: typeof body.model === 'string' ? body.model : DEFAULT_MODEL,
        system: typeof body.system === 'string' ? body.system : 'Bạn là gia sư tiếng Trung dạy người Việt. Chỉ trả về JSON hợp lệ.',
        prompt: typeof body.prompt === 'string' ? body.prompt : '',
        audioBase64: typeof body.audioBase64 === 'string' ? body.audioBase64 : undefined,
        audioMimeType: typeof body.audioMimeType === 'string' ? body.audioMimeType : undefined,
        temperature: typeof body.temperature === 'number' ? body.temperature : 0.65,
      });
      return send(200, { text });
    }

    if (request.method === 'POST' && pathname === '/tutor') {
      const contentType = request.headers['content-type'] ?? '';
      const raw = await readBody(request);
      let topic = 'Giao tiếp';
      let message = '';
      let history = [];
      let audioBase64;
      let audioMimeType;

      if (contentType.includes('multipart/form-data')) {
        const formReq = new Request('http://localhost/tutor', {
          method: 'POST',
          headers: { 'content-type': contentType },
          body: raw,
        });
        const form = await formReq.formData();
        topic = String(form.get('topic') ?? topic).slice(0, 100);
        message = String(form.get('text') ?? '').trim().slice(0, 500);
        try { history = JSON.parse(String(form.get('history') ?? '[]')); } catch { history = []; }
        const audio = form.get('audio');
        if (audio instanceof File && audio.size) {
          const buf = Buffer.from(await audio.arrayBuffer());
          audioBase64 = buf.toString('base64');
          audioMimeType = (audio.type || 'audio/mp4').split(';')[0];
        }
      } else {
        const body = JSON.parse(raw.toString('utf8'));
        topic = String(body.topic ?? topic).slice(0, 100);
        message = String(body.text ?? '').trim().slice(0, 500);
        history = Array.isArray(body.history) ? body.history : [];
        audioBase64 = body.audioBase64;
        audioMimeType = body.audioMimeType;
      }

      if (!message && !audioBase64) return send(400, { error: 'Thiếu nội dung hoặc bản thu âm.' });
      const historyLines = (Array.isArray(history) ? history : [])
        .filter(item => item && ['user', 'assistant'].includes(item.role))
        .slice(-10)
        .map(item => `${item.role === 'user' ? 'Người học' : 'Gia sư'}: ${String(item.content ?? item.text ?? '').slice(0, 500)}`)
        .join('\n');

      const prompt = [
        `Chủ đề hội thoại: "${topic}".`,
        historyLines ? `Lịch sử gần đây:\n${historyLines}` : '',
        audioBase64
          ? 'Người học gửi bản thu âm tiếng Trung. Hãy nghe, chép lại transcript, chấm phát âm (0-100), nhận xét thanh điệu và phản hồi tự nhiên.'
          : `Người học nhập: "${message}". Hãy phản hồi tự nhiên và góp ý sửa lỗi nếu có.`,
        'Trả về JSON: {"transcript":"","transcriptPinyin":"","reply":"","replyPinyin":"","meaning":"","feedback":"","pronunciationScore":85,"pronunciationFeedback":"","exercise":"","words":[{"hanzi":"","pinyin":"","meaning":""}]}',
      ].filter(Boolean).join('\n\n');

      const text = await callGemini({
        model: DEFAULT_MODEL,
        system: 'Bạn là gia sư tiếng Trung bản xứ dạy người Việt. Chỉ trả về JSON hợp lệ.',
        prompt,
        audioBase64,
        audioMimeType,
      });
      return send(200, parseJson(text));
    }

    return send(404, { error: 'Endpoint không tồn tại.' });
  } catch (error) {
    console.error('Hanzi AI server error:', error.message);
    return send(error.status ?? 502, { error: error.message || 'Gia sư AI tạm thời không khả dụng.' });
  }
});

server.listen(port, host, () => {
  const status = GEMINI_API_KEY ? 'đã nạp GEMINI_API_KEY' : 'CHƯA có GEMINI_API_KEY';
  console.log(`Hanzi Google AI Studio server listening on http://${host}:${port} (${status}, model: ${DEFAULT_MODEL})`);
});
