import React, { useEffect, useRef, useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { AiConfig, evaluatePronunciation, PronunciationEval, runSpeakingTurn } from './ai';
import { AiSetupBanner } from './AiSettings';
import { lessons, Word } from './content';
import { Recording } from './Practice';
import { Button, c, Chip, Heading, Notice, Speaker, Tile, ui } from './ui';

type Turn = { line: string; pinyin: string; meaning: string; answer: string; hint: string; word: Word };
const topics: { name: string; role: string; turns: Turn[] }[] = [
  { name: 'Ăn uống', role: 'Nhân viên quán', turns: [
    { line: '你想喝什么？', pinyin: 'Nǐ xiǎng hē shénme?', meaning: 'Bạn muốn uống gì?', answer: '我想喝茶', hint: 'Dùng mẫu 我想喝 + đồ uống.', word: { hanzi: '喝茶', pinyin: 'hē chá', meaning: 'uống trà' } },
    { line: '你还想吃什么？', pinyin: 'Nǐ hái xiǎng chī shénme?', meaning: 'Bạn còn muốn ăn gì?', answer: '我想吃米饭', hint: 'Dùng mẫu 我想吃 + món ăn.', word: { hanzi: '米饭', pinyin: 'mǐ fàn', meaning: 'cơm' } },
  ] },
  { name: 'Mua sắm', role: 'Người bán hàng', turns: [
    { line: '你好！你想买什么？', pinyin: 'Nǐ hǎo! Nǐ xiǎng mǎi shénme?', meaning: 'Xin chào! Bạn muốn mua gì?', answer: '我想买书', hint: 'Dùng mẫu 我想买 + món hàng.', word: { hanzi: '买书', pinyin: 'mǎi shū', meaning: 'mua sách' } },
    { line: '这本书很新。', pinyin: 'Zhè běn shū hěn xīn.', meaning: 'Cuốn sách này rất mới.', answer: '这本书多少钱', hint: 'Dùng 多少钱 để hỏi giá cuốn sách.', word: { hanzi: '多少钱', pinyin: 'duō shao qián', meaning: 'bao nhiêu tiền' } },
  ] },
  { name: 'Du lịch', role: 'Người chỉ đường', turns: [
    { line: '请问，你要去哪儿？', pinyin: 'Qǐngwèn, nǐ yào qù nǎr?', meaning: 'Xin hỏi, bạn muốn đi đâu?', answer: '我要去机场', hint: 'Dùng mẫu 我要去 + địa điểm.', word: { hanzi: '机场', pinyin: 'jī chǎng', meaning: 'sân bay' } },
    { line: '你想坐地铁吗？', pinyin: 'Nǐ xiǎng zuò dìtiě ma?', meaning: 'Bạn có muốn đi tàu điện ngầm không?', answer: '我想坐地铁', hint: 'Dùng mẫu 我想坐 + phương tiện.', word: { hanzi: '地铁', pinyin: 'dì tiě', meaning: 'tàu điện ngầm' } },
  ] },
  { name: 'Làm quen', role: 'Bạn mới người Trung Quốc', turns: [
    { line: '你好！你叫什么名字？', pinyin: 'Nǐ hǎo! Nǐ jiào shénme míngzi?', meaning: 'Xin chào! Bạn tên gì?', answer: '我叫小明', hint: 'Dùng mẫu 我叫 + tên của bạn.', word: { hanzi: '名字', pinyin: 'míng zi', meaning: 'tên' } },
    { line: '你喜欢做什么？', pinyin: 'Nǐ xǐhuan zuò shénme?', meaning: 'Bạn thích làm gì?', answer: '我喜欢看电影', hint: 'Dùng mẫu 我喜欢 + sở thích.', word: { hanzi: '喜欢', pinyin: 'xǐ huan', meaning: 'thích' } },
  ] },
];

type Message = {
  role: 'user' | 'assistant';
  text: string;
  pinyin?: string;
  meaning?: string;
  feedback?: string;
  pronunciationScore?: number;
  pronunciationFeedback?: string;
  exercise?: string;
  words?: Word[];
};

const clean = (text: string) => text.normalize('NFC').replace(/[\p{P}\s]/gu, '');

export function Chat({ config, configured, saved, save, onPractice, openSettings }: {
  config: AiConfig;
  configured: boolean;
  saved: Record<string, unknown>;
  save: (word: Word) => void;
  onPractice: () => void;
  openSettings: () => void;
}) {
  const [mode, setMode] = useState<'ai' | 'pronounce' | 'sample'>(configured ? 'ai' : 'sample');
  const [selected, setSelected] = useState(0);
  const [level, setLevel] = useState(config.hskLevel);
  const [customTopic, setCustomTopic] = useState('');
  const [reset, setReset] = useState(0);

  useEffect(() => { setLevel(config.hskLevel); }, [config.hskLevel]);

  const activeTopic = customTopic.trim() && mode === 'ai'
    ? {
        name: customTopic.trim(),
        role: 'Gia sư AI tiếng Trung',
        turns: [{
          line: '你好！今天我们聊聊这个话题吧。',
          pinyin: 'Nǐ hǎo! Jīntiān wǒmen liáoliao zhège huàtí ba.',
          meaning: `Xin chào! Hôm nay mình cùng trò chuyện về chủ đề "${customTopic.trim()}" nhé.`,
          answer: '你好！好的。',
          hint: 'Hãy nói hoặc nhập câu mở đầu bằng tiếng Trung.',
          word: { hanzi: '话题', pinyin: 'huà tí', meaning: 'chủ đề' },
        }],
      }
    : topics[selected];

  return <View style={{ gap: 15 }}>
    <Heading
      title="Luyện nói & Hội thoại"
      subtitle="Trò chuyện nhập vai bằng giọng nói với Google AI Studio, chấm điểm phát âm & thanh điệu trực tiếp."
      icon="chatbubbles-outline"
    />

    <View style={ui.wrap}>
      <Chip label="Gia sư AI (Hội thoại)" active={mode === 'ai'} onPress={() => setMode('ai')} />
      <Chip label="AI chấm phát âm" active={mode === 'pronounce'} onPress={() => setMode('pronounce')} />
      <Chip label="Hội thoại mẫu (Offline)" active={mode === 'sample'} onPress={() => setMode('sample')} />
    </View>

    {(mode === 'ai' || mode === 'pronounce') && <AiSetupBanner configured={configured} openSettings={openSettings} />}

    {mode === 'pronounce' ? (
      <PronunciationCoach config={config} configured={configured} onPractice={onPractice} />
    ) : <>
      <View style={ui.wrap}>
        {topics.map((topic, index) => (
          <Chip
            key={topic.name}
            label={topic.name}
            active={!customTopic.trim() && selected === index}
            onPress={() => { setSelected(index); setCustomTopic(''); }}
          />
        ))}
      </View>

      {mode === 'ai' && (
        <View style={[ui.card, { gap: 10 }]}>
          <View style={ui.wrap}>
            {[1, 2, 3, 4, 5, 6].map(lv => (
              <Chip key={lv} label={`HSK ${lv}`} compact active={level === lv} onPress={() => setLevel(lv)} />
            ))}
          </View>
          <TextInput
            accessibilityLabel="Chủ đề hội thoại tự do"
            style={ui.input}
            placeholder="Hoặc nhập tình huống muốn luyện nói (ví dụ: Đặt phòng khách sạn, Khám bệnh…)"
            placeholderTextColor={c.faint}
            value={customTopic}
            onChangeText={setCustomTopic}
            maxLength={80}
          />
        </View>
      )}

      <Conversation
        key={[mode, activeTopic.name, level, reset].join(':')}
        topic={activeTopic}
        live={mode === 'ai'}
        level={level}
        config={config}
        configured={configured}
        saved={saved}
        save={save}
        onPractice={onPractice}
        reset={() => setReset(value => value + 1)}
      />
    </>}
  </View>;
}

function Conversation({ topic, live, level, config, configured, saved, save, onPractice, reset }: {
  topic: typeof topics[number];
  live: boolean;
  level: number;
  config: AiConfig;
  configured: boolean;
  saved: Record<string, unknown>;
  save: (word: Word) => void;
  onPractice: () => void;
  reset: () => void;
}) {
  const opening = topic.turns[0];
  const [messages, setMessages] = useState<Message[]>([{
    role: 'assistant',
    text: opening.line,
    pinyin: opening.pinyin,
    meaning: opening.meaning,
    words: [opening.word],
  }]);
  const [position, setPosition] = useState(0);
  const [reply, setReply] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const turn = topic.turns[position];
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  const ask = async (text: string, audio?: string) => {
    if ((!text && !audio) || request.current) return;
    if (live && !configured) {
      setError('Vui lòng cấu hình Google AI Studio API Key trong mục Cài đặt AI để dùng Gia sư AI.');
      return;
    }
    const current = new AbortController();
    request.current = current;
    setBusy(true);
    setError('');
    try {
      if (!live) {
        if (!turn) return;
        const exact = clean(text) === clean(turn.answer);
        const follow = topic.turns[position + 1];
        setMessages(value => [...value, { role: 'user', text }, {
          role: 'assistant',
          text: follow?.line ?? '说得好！再见！',
          pinyin: follow?.pinyin ?? 'Shuō de hǎo! Zàijiàn!',
          meaning: follow?.meaning ?? 'Bạn đã hoàn thành tình huống. Hẹn gặp lại!',
          words: follow ? [follow.word] : [],
          feedback: exact ? 'Bạn đã dùng đúng mẫu câu.' : 'Bạn có thể thử câu mẫu: ' + turn.answer + '。 ' + turn.hint,
        }]);
        setPosition(value => value + 1);
      } else {
        const result = await runSpeakingTurn({
          config,
          topic: topic.name,
          role: topic.role,
          level,
          history: messages.map(m => ({ role: m.role, text: m.text })),
          text: text || undefined,
          audioUri: audio,
          signal: current.signal,
        });
        if (current.signal.aborted) return;
        setMessages(value => [...value, {
          role: 'user',
          text: result.transcript,
          pinyin: result.transcriptPinyin,
          pronunciationScore: audio ? result.pronunciationScore : undefined,
          pronunciationFeedback: audio ? result.pronunciationFeedback : undefined,
        }, {
          role: 'assistant',
          text: result.reply,
          pinyin: result.replyPinyin,
          meaning: result.meaning,
          feedback: result.feedback,
          words: result.words,
          exercise: result.exercise,
        }]);
      }
      setReply('');
      onPractice();
    } catch (err) {
      if (!current.signal.aborted) {
        setError(err instanceof Error ? err.message : 'Chưa nhận được phản hồi từ gia sư AI.');
      }
    } finally {
      if (!current.signal.aborted) setBusy(false);
      request.current = null;
    }
  };

  return <View style={[ui.card, { gap: 15 }]}>
    <View style={[ui.between]}>
      <View style={[ui.row, { gap: 10, flex: 1 }]}>
        <Tile name="chatbubble-ellipses-outline" />
        <View style={{ flex: 1 }}>
          <Text style={ui.h3}>{topic.role}</Text>
          <Text style={ui.small}>
            {live ? `Google AI Studio · HSK ${level} · Thu âm trực tiếp hoặc gõ tiếng Trung.` : 'Hội thoại mẫu · Luyện theo các lượt có gợi ý.'}
          </Text>
        </View>
      </View>
      {live && <Button title="Làm mới" icon="refresh" variant="plain" onPress={reset} />}
    </View>

    {messages.map((message, index) => <View key={index} style={message.role === 'assistant' ? { gap: 7 } : { alignItems: 'flex-end', gap: 5 }}>
      {message.role === 'assistant' ? <View style={[ui.between, { padding: 12, borderRadius: 12, backgroundColor: c.pale }]}>
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={ui.h3}>{message.text}</Text>
          {Boolean(message.pinyin) && <Text style={[ui.small, { color: c.green }]}>{message.pinyin}</Text>}
          {Boolean(message.meaning) && <Text style={ui.body}>{message.meaning}</Text>}
        </View>
        <Speaker text={message.text} />
      </View> : <View style={{ padding: 11, borderRadius: 11, backgroundColor: c.mint, maxWidth: '88%', gap: 3 }}>
        <Text style={[ui.text, { fontWeight: '600' }]}>{message.text}</Text>
        {Boolean(message.pinyin) && <Text style={[ui.small, { color: c.deep }]}>{message.pinyin}</Text>}
        {message.pronunciationScore !== undefined && (
          <Text style={[ui.small, { color: message.pronunciationScore >= 75 ? c.green : c.orange, fontWeight: '800' }]}>
            Phát âm & thanh điệu: {message.pronunciationScore}/100
          </Text>
        )}
        {Boolean(message.pronunciationFeedback) && <Text style={ui.small}>{message.pronunciationFeedback}</Text>}
      </View>}
      {Boolean(message.feedback) && <Text style={[ui.body, { color: c.green }]}>{message.feedback}</Text>}
      {Boolean(message.exercise) && <Notice><Text style={ui.h3}>Gợi ý lượt tiếp theo</Text><Text style={ui.body}>{message.exercise}</Text></Notice>}
      {!!message.words?.length && <View style={ui.wrap}>
        {message.words.map(word => (
          <Button
            key={word.hanzi}
            title={`${word.hanzi} (${word.pinyin}) · ${word.meaning}`}
            icon={saved[word.hanzi] ? 'bookmark' : 'bookmark-outline'}
            variant="secondary"
            onPress={() => save(word)}
          />
        ))}
      </View>}
    </View>)}

    {!live && !turn ? <Button title="Bắt đầu lại" icon="refresh" onPress={reset} /> : <>
      {!live && <Text style={ui.small}>{turn?.hint}</Text>}
      <TextInput
        accessibilityLabel="Câu trả lời tiếng Trung"
        style={ui.input}
        placeholder="Nhập câu trả lời bằng tiếng Trung (hoặc thu âm bên dưới)"
        placeholderTextColor={c.faint}
        value={reply}
        onChangeText={setReply}
        onSubmitEditing={() => void ask(reply.trim())}
        editable={!busy}
        maxLength={500}
        returnKeyType="send"
      />
      {!live && turn && <Button title={'Dùng câu mẫu · ' + turn.answer} variant="plain" onPress={() => setReply(turn.answer)} />}
      <Button
        title={busy ? 'Gemini đang phản hồi…' : 'Gửi câu trả lời'}
        icon="send-outline"
        disabled={busy || !reply.trim() || (live && !configured)}
        onPress={() => void ask(reply.trim())}
      />
      {live && configured && (
        <Recording
          send={uri => ask('', uri)}
          sendLabel={busy ? 'Gemini đang nghe…' : 'Gửi giọng nói cho AI'}
        />
      )}
    </>}
    {Boolean(error) && <Text accessibilityLiveRegion="polite" style={[ui.body, { color: c.red }]}>{error}</Text>}
  </View>;
}

const sampleSentences = lessons.slice(0, 8).map(item => item.dialogue[0]);

function PronunciationCoach({ config, configured, onPractice }: {
  config: AiConfig;
  configured: boolean;
  onPractice: () => void;
}) {
  const [idx, setIdx] = useState(0);
  const [customText, setCustomText] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<PronunciationEval>();
  const [error, setError] = useState('');

  const target = customText.trim()
    ? { hanzi: customText.trim(), pinyin: '', meaning: 'Câu tự nhập' }
    : sampleSentences[idx];

  const handleEvaluate = async (uri: string) => {
    setBusy(true);
    setError('');
    setResult(undefined);
    try {
      const res = await evaluatePronunciation({
        config,
        targetHanzi: target.hanzi,
        targetPinyin: target.pinyin,
        targetMeaning: target.meaning,
        audioUri: uri,
      });
      setResult(res);
      onPractice();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chưa chấm được phát âm.');
    } finally {
      setBusy(false);
    }
  };

  return <View style={[ui.card, { gap: 14 }]}>
    <Text style={ui.h3}>Luyện phát âm & chấm thanh điệu bằng Google AI Studio</Text>
    <View style={ui.wrap}>
      {sampleSentences.map((item, i) => (
        <Chip
          key={item.hanzi}
          label={`Câu ${i + 1}`}
          compact
          active={!customText.trim() && idx === i}
          onPress={() => { setIdx(i); setCustomText(''); setResult(undefined); setError(''); }}
        />
      ))}
    </View>
    <TextInput
      accessibilityLabel="Câu tiếng Trung muốn luyện đọc"
      style={ui.input}
      placeholder="Hoặc nhập câu chữ Hán bất kỳ để AI chấm phát âm…"
      placeholderTextColor={c.faint}
      value={customText}
      onChangeText={val => { setCustomText(val); setResult(undefined); }}
      maxLength={120}
    />
    <Notice>
      <View style={ui.between}>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={[ui.h2, { fontSize: 22 }]}>{target.hanzi}</Text>
          {Boolean(target.pinyin) && <Text style={[ui.body, { color: c.green }]}>{target.pinyin}</Text>}
          <Text style={ui.small}>{target.meaning}</Text>
        </View>
        <Speaker text={target.hanzi} rate={0.78} />
      </View>
    </Notice>
    <Recording
      key={target.hanzi}
      onPractice={onPractice}
      send={configured ? handleEvaluate : undefined}
      sendLabel={busy ? 'Gemini đang phân tích giọng…' : 'Gửi AI chấm phát âm'}
    />
    {Boolean(error) && <Text style={[ui.body, { color: c.red }]}>{error}</Text>}
    {result && <Notice>
      <Text style={[ui.h2, { color: result.score >= 75 ? c.green : c.orange }]}>
        Điểm phát âm: {result.score}/100
      </Text>
      {Boolean(result.heardHanzi) && (
        <Text style={ui.text}>AI nghe được: {result.heardHanzi} {result.heardPinyin ? `(${result.heardPinyin})` : ''}</Text>
      )}
      <Text style={ui.body}>{result.toneFeedback}</Text>
      {Boolean(result.tips) && <Text style={[ui.small, { color: c.deep }]}>Mẹo cải thiện: {result.tips}</Text>}
    </Notice>}
  </View>;
}
