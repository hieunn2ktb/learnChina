import React, { useEffect, useRef, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import {
  AiConfig,
  AiReadingPassage,
  evaluatePronunciation,
  explainChineseSentence,
  generateReadingPassage,
  PronunciationEval,
  SentenceExplanation,
} from './ai';
import { AiSetupBanner } from './AiSettings';
import { Word } from './content';
import { Recording } from './Practice';
import { Button, c, Chip, Heading, Icon, Notice, Speaker, ui } from './ui';

const starterPassages: AiReadingPassage[] = [
  {
    title: '我的一天',
    titlePinyin: 'Wǒ de yì tiān',
    titleMeaning: 'Một ngày của tôi',
    level: 1,
    topic: 'Sinh hoạt hằng ngày',
    sentences: [
      { hanzi: '我叫小明，我是学生。', pinyin: 'Wǒ jiào Xiǎomíng, wǒ shì xuésheng.', meaning: 'Tôi tên Tiểu Minh, tôi là học sinh.' },
      { hanzi: '今天是星期一，天气很好。', pinyin: 'Jīntiān shì xīngqīyī, tiānqì hěn hǎo.', meaning: 'Hôm nay là thứ Hai, thời tiết rất đẹp.' },
      { hanzi: '上午我去学校学习汉语。', pinyin: 'Shàngwǔ wǒ qù xuéxiào xuéxí Hànyǔ.', meaning: 'Buổi sáng tôi đến trường học tiếng Trung.' },
      { hanzi: '下午我和朋友一起喝茶、看电影。', pinyin: 'Xiàwǔ wǒ hé péngyou yìqǐ hē chá, kàn diànyǐng.', meaning: 'Buổi chiều tôi cùng bạn uống trà và xem phim.' },
    ],
    questions: [
      {
        question: 'Tiểu Minh làm nghề gì?',
        options: ['Giáo viên', 'Học sinh', 'Bác sĩ', 'Nhân viên quán'],
        answerIndex: 1,
        explanation: 'Câu đầu tiên nói “我是学生” (Tôi là học sinh).',
      },
      {
        question: 'Buổi chiều Tiểu Minh làm gì cùng bạn?',
        options: ['Đi mua sách', 'Đi sân bay', 'Uống trà và xem phim', 'Ở nhà ngủ'],
        answerIndex: 2,
        explanation: 'Câu cuối nói “喝茶、看电影” (uống trà và xem phim).',
      },
    ],
    words: [
      { hanzi: '汉语', pinyin: 'Hàn yǔ', meaning: 'tiếng Trung (Hán ngữ)', example: '我学习汉语。' },
      { hanzi: '上午', pinyin: 'shàng wǔ', meaning: 'buổi sáng', example: '上午我去学校。' },
      { hanzi: '朋友', pinyin: 'péng you', meaning: 'bạn bè', example: '我和朋友一起去。' },
    ],
  },
  {
    title: '去商店买水果',
    titlePinyin: 'Qù shāngdiàn mǎi shuǐguǒ',
    titleMeaning: 'Đi cửa hàng mua hoa quả',
    level: 2,
    topic: 'Mua sắm',
    sentences: [
      { hanzi: '周末，妈妈带我去商店买水果。', pinyin: 'Zhōumò, māma dài wǒ qù shāngdiàn mǎi shuǐguǒ.', meaning: 'Cuối tuần, mẹ đưa tôi đi cửa hàng mua hoa quả.' },
      { hanzi: '商店里的苹果又大又红。', pinyin: 'Shāngdiàn lǐ de píngguǒ yòu dà yòu hóng.', meaning: 'Táo trong cửa hàng vừa to vừa đỏ.' },
      { hanzi: '苹果五块钱一斤，我觉得很便宜。', pinyin: 'Píngguǒ wǔ kuài qián yì jīn, wǒ juéde hěn piányi.', meaning: 'Táo 5 tệ một cân, tôi thấy rất rẻ.' },
      { hanzi: '我们买了三斤苹果，高高兴兴地回家了。', pinyin: 'Wǒmen mǎi le sān jīn píngguǒ, gāogāoxìngxìng de huí jiā le.', meaning: 'Chúng tôi mua 3 cân táo rồi vui vẻ về nhà.' },
    ],
    questions: [
      {
        question: 'Táo trong cửa hàng có giá bao nhiêu một cân?',
        options: ['3 tệ', '5 tệ', '10 tệ', '15 tệ'],
        answerIndex: 1,
        explanation: 'Trong bài nêu rõ “苹果五块钱一斤” (5 tệ một cân).',
      },
      {
        question: 'Hai mẹ con đã mua bao nhiêu cân táo?',
        options: ['1 cân', '2 cân', '3 cân', '5 cân'],
        answerIndex: 2,
        explanation: 'Câu cuối: “我们买了三斤苹果” (Chúng tôi đã mua 3 cân táo).',
      },
    ],
    words: [
      { hanzi: '水果', pinyin: 'shuǐ guǒ', meaning: 'hoa quả', example: '我喜欢吃水果。' },
      { hanzi: '苹果', pinyin: 'píng guǒ', meaning: 'quả táo', example: '苹果很甜。' },
      { hanzi: '便宜', pinyin: 'pián yi', meaning: 'rẻ', example: '这个很便宜。' },
    ],
  },
];

const readingTopics = ['Sinh hoạt hằng ngày', 'Ẩm thực', 'Du lịch', 'Học tập', 'Công việc', 'Văn hóa Trung Hoa'];

export function Reading({ config, configured, saved, save, onPractice, openSettings }: {
  config: AiConfig;
  configured: boolean;
  saved: Record<string, unknown>;
  save: (word: Word) => void;
  onPractice: () => void;
  openSettings: () => void;
}) {
  const [level, setLevel] = useState(config.hskLevel);
  const [topic, setTopic] = useState(readingTopics[0]);
  const [customTopic, setCustomTopic] = useState('');
  const [passage, setPassage] = useState<AiReadingPassage>(starterPassages[0]);
  const [showPinyin, setShowPinyin] = useState(true);
  const [showMeaning, setShowMeaning] = useState(false);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const [selectedSentenceIdx, setSelectedSentenceIdx] = useState<number | null>(null);
  const [explaining, setExplaining] = useState(false);
  const [explanation, setExplanation] = useState<SentenceExplanation>();
  const [explainError, setExplainError] = useState('');

  const [readAloudIdx, setReadAloudIdx] = useState(0);
  const [pronEval, setPronEval] = useState<PronunciationEval>();
  const [evalBusy, setEvalBusy] = useState(false);
  const [evalError, setEvalError] = useState('');

  const reqRef = useRef<AbortController | null>(null);
  useEffect(() => () => reqRef.current?.abort(), []);
  useEffect(() => { setLevel(config.hskLevel); }, [config.hskLevel]);

  const selectPassage = (next: AiReadingPassage) => {
    setPassage(next);
    setAnswers({});
    setSelectedSentenceIdx(null);
    setExplanation(undefined);
    setExplainError('');
    setReadAloudIdx(0);
    setPronEval(undefined);
    setEvalError('');
  };

  const handleGenerate = async () => {
    if (busy) return;
    reqRef.current?.abort();
    const ctrl = new AbortController();
    reqRef.current = ctrl;
    setBusy(true);
    setError('');
    try {
      const targetTopic = customTopic.trim() || topic;
      const generated = await generateReadingPassage({ config, level, topic: targetTopic, signal: ctrl.signal });
      if (ctrl.signal.aborted) return;
      selectPassage(generated);
      onPractice();
    } catch (err) {
      if (!ctrl.signal.aborted) {
        setError(err instanceof Error ? err.message : 'Chưa tạo được bài đọc AI. Vui lòng thử lại.');
      }
    } finally {
      if (!ctrl.signal.aborted) setBusy(false);
    }
  };

  const handleExplainSentence = async (idx: number) => {
    const sentence = passage.sentences[idx];
    if (!sentence) return;
    setSelectedSentenceIdx(idx);
    setExplanation(undefined);
    setExplainError('');
    if (!configured) {
      setExplainError('Cần kết nối Google AI Studio để AI phân tích ngữ pháp chi tiết.');
      return;
    }
    setExplaining(true);
    try {
      const res = await explainChineseSentence({ config, sentence: sentence.hanzi });
      setExplanation(res);
      onPractice();
    } catch (err) {
      setExplainError(err instanceof Error ? err.message : 'Chưa phân tích được câu này.');
    } finally {
      setExplaining(false);
    }
  };

  const handleEvalReadAloud = async (uri: string) => {
    const target = passage.sentences[readAloudIdx];
    if (!target) return;
    setEvalBusy(true);
    setEvalError('');
    setPronEval(undefined);
    try {
      const res = await evaluatePronunciation({
        config,
        targetHanzi: target.hanzi,
        targetPinyin: target.pinyin,
        targetMeaning: target.meaning,
        audioUri: uri,
      });
      setPronEval(res);
      onPractice();
    } catch (err) {
      setEvalError(err instanceof Error ? err.message : 'Không chấm được bản đọc thành tiếng.');
    } finally {
      setEvalBusy(false);
    }
  };

  const fullText = passage.sentences.map(s => s.hanzi).join(' ');
  const readTarget = passage.sentences[readAloudIdx] ?? passage.sentences[0];

  return <View style={{ gap: 15 }}>
    <Heading
      title="Luyện đọc hiểu"
      subtitle="Đọc đoạn văn chuẩn HSK, bật/tắt Pinyin, hỏi AI tách ngữ pháp từng câu và chấm đọc thành tiếng."
      icon="reader-outline"
    />

    <AiSetupBanner configured={configured} openSettings={openSettings} />

    <View style={[ui.card, { gap: 13 }]}>
      <Text style={ui.h3}>Chọn bài mẫu hoặc tạo bài đọc mới bằng AI</Text>
      <View style={ui.wrap}>
        {starterPassages.map((item, idx) => (
          <Chip
            key={item.title}
            label={`Mẫu ${idx + 1}: ${item.titleMeaning}`}
            active={passage.title === item.title}
            onPress={() => selectPassage(item)}
          />
        ))}
      </View>
      <View style={ui.rule} />
      <Text style={ui.small}>Tạo bài đọc AI theo trình độ & chủ đề:</Text>
      <View style={ui.wrap}>
        {[1, 2, 3, 4, 5, 6].map(lv => (
          <Chip key={lv} label={`HSK ${lv}`} compact active={level === lv} onPress={() => setLevel(lv)} />
        ))}
      </View>
      <View style={ui.wrap}>
        {readingTopics.map(item => (
          <Chip key={item} label={item} compact active={!customTopic.trim() && topic === item} onPress={() => { setTopic(item); setCustomTopic(''); }} />
        ))}
      </View>
      <TextInput
        accessibilityLabel="Chủ đề bài đọc tự do"
        style={ui.input}
        placeholder="Hoặc nhập chủ đề bất kỳ (ví dụ: Đi phỏng vấn xin việc, Trà sữa…)"
        placeholderTextColor={c.faint}
        value={customTopic}
        onChangeText={setCustomTopic}
        maxLength={80}
      />
      <Button
        title={busy ? 'AI đang viết bài đọc…' : `Tạo bài đọc AI · HSK ${level}`}
        icon="sparkles-outline"
        disabled={busy || !configured}
        onPress={() => void handleGenerate()}
      />
      {Boolean(error) && <Text style={[ui.body, { color: c.red }]}>{error}</Text>}
    </View>

    <View style={[ui.card, { gap: 14 }]}>
      <View style={ui.between}>
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={ui.label}>HSK {passage.level} · {passage.topic.toUpperCase()}</Text>
          <Text style={ui.h2}>{passage.title}</Text>
          {showPinyin && Boolean(passage.titlePinyin) && <Text style={[ui.body, { color: c.green }]}>{passage.titlePinyin}</Text>}
          {showMeaning && Boolean(passage.titleMeaning) && <Text style={ui.small}>{passage.titleMeaning}</Text>}
        </View>
        <Speaker text={fullText} rate={0.85} />
      </View>

      <View style={ui.wrap}>
        <Chip label={showPinyin ? 'Ẩn Pinyin' : 'Hiện Pinyin'} active={showPinyin} onPress={() => setShowPinyin(v => !v)} />
        <Chip label={showMeaning ? 'Ẩn dịch Việt' : 'Hiện dịch Việt'} active={showMeaning} onPress={() => setShowMeaning(v => !v)} />
      </View>

      <Text style={ui.small}>Chạm vào từng câu để nghe riêng hoặc nhờ AI phân tích ngữ pháp:</Text>
      <View style={{ gap: 10 }}>
        {passage.sentences.map((sentence, idx) => {
          const active = selectedSentenceIdx === idx;
          return <Pressable
            key={idx}
            accessibilityRole="button"
            onPress={() => void handleExplainSentence(idx)}
            style={{
              padding: 13,
              borderRadius: 12,
              backgroundColor: active ? c.mint : c.pale,
              borderWidth: 1,
              borderColor: active ? '#88c9a4' : 'transparent',
              gap: 4,
            }}
          >
            <View style={ui.between}>
              <Text style={[ui.h3, { flex: 1, fontSize: 18, lineHeight: 26 }]}>{sentence.hanzi}</Text>
              <Speaker text={sentence.hanzi} rate={0.82} />
            </View>
            {showPinyin && <Text style={[ui.body, { color: c.green }]}>{sentence.pinyin}</Text>}
            {showMeaning && <Text style={ui.body}>{sentence.meaning}</Text>}
          </Pressable>;
        })}
      </View>

      {selectedSentenceIdx !== null && (
        <Notice>
          <View style={[ui.row, { gap: 8 }]}>
            <Icon name="sparkles" color={c.purple} size={17} />
            <Text style={ui.h3}>AI phân tích câu {selectedSentenceIdx + 1}</Text>
          </View>
          {explaining && <Text style={ui.body}>Gemini đang phân tích ngữ pháp và tách từ…</Text>}
          {Boolean(explainError) && <Text style={[ui.body, { color: c.red }]}>{explainError}</Text>}
          {explanation && <View style={{ gap: 8 }}>
            <Text style={[ui.body, { color: c.green }]}>{explanation.pinyin}</Text>
            <Text style={[ui.text, { fontWeight: '700' }]}>{explanation.meaning}</Text>
            {explanation.grammarPoints.map((point, idx) => (
              <Text key={idx} style={ui.body}>• {point}</Text>
            ))}
            {explanation.breakdown.length > 0 && (
              <View style={ui.wrap}>
                {explanation.breakdown.map(item => (
                  <Button
                    key={item.hanzi}
                    title={`${item.hanzi} (${item.pinyin}) · ${item.meaning}`}
                    icon={saved[item.hanzi] ? 'bookmark' : 'bookmark-outline'}
                    variant="secondary"
                    onPress={() => save(item)}
                  />
                ))}
              </View>
            )}
          </View>}
        </Notice>
      )}
    </View>

    {readTarget && (
      <View style={[ui.card, { gap: 12 }]}>
        <Text style={ui.h3}>Luyện đọc thành tiếng (AI chấm phát âm)</Text>
        <View style={ui.wrap}>
          {passage.sentences.map((_, idx) => (
            <Chip key={idx} label={`Câu ${idx + 1}`} compact active={readAloudIdx === idx} onPress={() => { setReadAloudIdx(idx); setPronEval(undefined); setEvalError(''); }} />
          ))}
        </View>
        <Notice>
          <View style={ui.between}>
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={[ui.h3, { fontSize: 18 }]}>{readTarget.hanzi}</Text>
              <Text style={[ui.body, { color: c.green }]}>{readTarget.pinyin}</Text>
              <Text style={ui.small}>{readTarget.meaning}</Text>
            </View>
            <Speaker text={readTarget.hanzi} rate={0.78} />
          </View>
        </Notice>
        <Recording
          key={`${passage.title}:${readAloudIdx}`}
          onPractice={onPractice}
          send={configured ? handleEvalReadAloud : undefined}
          sendLabel={evalBusy ? 'AI đang chấm phát âm…' : 'Gửi AI chấm đọc'}
        />
        {Boolean(evalError) && <Text style={[ui.body, { color: c.red }]}>{evalError}</Text>}
        {pronEval && (
          <Notice>
            <Text style={[ui.h3, { color: pronEval.score >= 75 ? c.green : c.orange }]}>
              Điểm đọc thành tiếng: {pronEval.score}/100
            </Text>
            {Boolean(pronEval.heardHanzi) && (
              <Text style={ui.text}>AI nghe được: {pronEval.heardHanzi} {pronEval.heardPinyin ? `(${pronEval.heardPinyin})` : ''}</Text>
            )}
            <Text style={ui.body}>{pronEval.toneFeedback}</Text>
            {Boolean(pronEval.tips) && <Text style={[ui.small, { color: c.deep }]}>Mẹo luyện: {pronEval.tips}</Text>}
          </Notice>
        )}
      </View>
    )}

    {passage.questions.length > 0 && (
      <View style={[ui.card, { gap: 14 }]}>
        <Text style={ui.h3}>Câu hỏi đọc hiểu</Text>
        {passage.questions.map((q, qIdx) => {
          const picked = answers[qIdx];
          const correct = picked === q.answerIndex;
          return <View key={qIdx} style={{ gap: 8 }}>
            <Text style={[ui.text, { fontWeight: '700' }]}>{qIdx + 1}. {q.question}</Text>
            <View style={ui.wrap}>
              {q.options.map((opt, optIdx) => (
                <Chip
                  key={optIdx}
                  label={opt}
                  active={picked === optIdx}
                  onPress={() => {
                    if (picked !== undefined) return;
                    setAnswers(prev => ({ ...prev, [qIdx]: optIdx }));
                    onPractice();
                  }}
                />
              ))}
            </View>
            {picked !== undefined && (
              <Text style={[ui.body, { color: correct ? c.green : c.red }]}>
                {correct ? 'Chính xác! ' : `Đáp án đúng: ${q.options[q.answerIndex]}. `}{q.explanation}
              </Text>
            )}
          </View>;
        })}
      </View>
    )}

    {passage.words.length > 0 && (
      <View style={[ui.card, { gap: 11 }]}>
        <Text style={ui.h3}>Từ vựng nổi bật trong bài</Text>
        <View style={ui.wrap}>
          {passage.words.map(word => (
            <Button
              key={word.hanzi}
              title={`${word.hanzi} (${word.pinyin}) · ${word.meaning}`}
              icon={saved[word.hanzi] ? 'bookmark' : 'bookmark-outline'}
              variant="secondary"
              onPress={() => save(word)}
            />
          ))}
        </View>
      </View>
    )}
  </View>;
}
