import React, { useEffect, useRef, useState } from 'react';
import { GestureResponderEvent, Platform, StyleSheet, Text, TextInput, View, ViewStyle } from 'react-native';
import Svg, { G, Line, Path, Polyline } from 'react-native-svg';
import {
  AiConfig,
  AiWritingFeedback,
  AiWritingPrompt,
  analyzeHanziCharacter,
  CharacterAnalysis,
  generateWritingPrompt,
  gradeWritingSubmission,
} from './ai';
import { AiSetupBanner } from './AiSettings';
import { Word } from './content';
import { Button, c, Chip, Heading, Notice, Speaker, ui } from './ui';

type Point = [number, number];
type Shape = { strokes: string[]; medians: Point[][] };
const characters: { text: string; pinyin: string; meaning: string; shape: Shape }[] = [
  { text: '人', pinyin: 'rén', meaning: 'người', shape: require('hanzi-writer-data/人.json') },
  { text: '口', pinyin: 'kǒu', meaning: 'miệng', shape: require('hanzi-writer-data/口.json') },
  { text: '中', pinyin: 'zhōng', meaning: 'giữa, Trung', shape: require('hanzi-writer-data/中.json') },
  { text: '水', pinyin: 'shuǐ', meaning: 'nước', shape: require('hanzi-writer-data/水.json') },
  { text: '木', pinyin: 'mù', meaning: 'gỗ, cây', shape: require('hanzi-writer-data/木.json') },
  { text: '你', pinyin: 'nǐ', meaning: 'bạn', shape: require('hanzi-writer-data/你.json') },
  { text: '好', pinyin: 'hǎo', meaning: 'tốt', shape: require('hanzi-writer-data/好.json') },
  { text: '我', pinyin: 'wǒ', meaning: 'tôi', shape: require('hanzi-writer-data/我.json') },
];

const writingTopics = ['Đời sống hằng ngày', 'Gia đình', 'Ẩm thực', 'Du lịch', 'Học tập', 'Công việc'];

const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const boardPoint = ([x, y]: Point): Point => [x, 900 - y];
const polyline = (points: Point[]) => points.map(point => point.join(',')).join(' ');

function resample(points: Point[], count = 13): Point[] {
  const lengths = points.slice(1).reduce((sum, point, index) => [...sum, sum[index] + distance(points[index], point)], [0]);
  const total = lengths[lengths.length - 1];
  let segment = 1;
  return Array.from({ length: count }, (_, index) => {
    const target = total * index / (count - 1);
    while (segment < lengths.length - 1 && lengths[segment] < target) segment++;
    const fraction = (target - lengths[segment - 1]) / (lengths[segment] - lengths[segment - 1] || 1);
    const [x1, y1] = points[segment - 1], [x2, y2] = points[segment];
    return [x1 + (x2 - x1) * fraction, y1 + (y2 - y1) * fraction];
  });
}

function matches(user: Point[], model: Point[]) {
  if (user.length < 2) return false;
  const guide = resample(model);
  const input = resample(user);
  const start = distance(input[0], guide[0]);
  const end = distance(input[input.length - 1], guide[guide.length - 1]);
  const average = input.reduce((sum, point, index) => sum + distance(point, guide[index]), 0) / input.length;
  return start < 155 && end < 160 && average < 122;
}

export function Writing({ config, configured, saved, save, onPractice, openSettings }: {
  config: AiConfig;
  configured: boolean;
  saved: Record<string, unknown>;
  save: (word: Word) => void;
  onPractice: () => void;
  openSettings: () => void;
}) {
  const [tab, setTab] = useState<'stroke' | 'compose' | 'analyze'>('stroke');
  const [selected, setSelected] = useState(0);

  return <View style={{ gap: 15 }}>
    <Heading
      title="Luyện viết tiếng Trung"
      subtitle="Tập viết đúng thứ tự nét, luyện đặt câu / viết đoạn văn có Google AI Studio chấm sửa chi tiết và chiết tự chữ Hán."
      icon="brush-outline"
    />

    <View style={ui.wrap}>
      <Chip label="Viết theo nét" active={tab === 'stroke'} onPress={() => setTab('stroke')} />
      <Chip label="Viết câu & đoạn (AI chấm)" active={tab === 'compose'} onPress={() => setTab('compose')} />
      <Chip label="AI chiết tự chữ Hán" active={tab === 'analyze'} onPress={() => setTab('analyze')} />
    </View>

    {tab === 'stroke' && <>
      <View style={ui.wrap}>
        {characters.map((character, index) => (
          <Chip key={character.text} label={character.text} active={selected === index} onPress={() => setSelected(index)} />
        ))}
      </View>
      <Board
        key={selected}
        character={characters[selected]}
        config={config}
        configured={configured}
        saved={saved}
        save={save}
        onPractice={onPractice}
      />
    </>}

    {tab === 'compose' && (
      <AiCompositionCoach
        config={config}
        configured={configured}
        saved={saved}
        save={save}
        onPractice={onPractice}
        openSettings={openSettings}
      />
    )}

    {tab === 'analyze' && (
      <AiCharacterBreakdown
        config={config}
        configured={configured}
        saved={saved}
        save={save}
        onPractice={onPractice}
        openSettings={openSettings}
      />
    )}
  </View>;
}

function Board({ character, config, configured, saved, save, onPractice }: {
  character: typeof characters[number];
  config: AiConfig;
  configured: boolean;
  saved: Record<string, unknown>;
  save: (word: Word) => void;
  onPractice: () => void;
}) {
  const [size, setSize] = useState(300);
  const [draft, setDraft] = useState<Point[]>([]);
  const current = useRef<Point[]>([]);
  const [written, setWritten] = useState<Point[][]>([]);
  const [hint, setHint] = useState(false);
  const [animation, setAnimation] = useState<number | null>(null);
  const [message, setMessage] = useState('');

  const [analysis, setAnalysis] = useState<CharacterAnalysis>();
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState('');

  const model = character.shape;
  const stepsPerStroke = 12;
  const done = written.length === model.strokes.length;
  const animating = animation !== null;
  const animStroke = Math.floor((animation ?? 0) / stepsPerStroke);
  const guidePoints = model.medians[written.length]?.map(boardPoint);

  useEffect(() => {
    if (!animating) return;
    const timer = setInterval(() => setAnimation(step => step === null || step + 1 >= model.strokes.length * stepsPerStroke ? null : step + 1), 45);
    return () => clearInterval(timer);
  }, [animating, model.strokes.length]);

  const pointFrom = (event: GestureResponderEvent): Point => [event.nativeEvent.locationX * 1024 / size, event.nativeEvent.locationY * 1024 / size];
  const move = (event: GestureResponderEvent) => {
    const point = pointFrom(event);
    const previous = current.current.at(-1);
    if (!previous || distance(previous, point) < 6) return;
    current.current = [...current.current, point];
    setDraft(current.current);
  };
  const clear = () => { current.current = []; setDraft([]); };
  const status = animating ? ['Mẫu · nét ', animStroke + 1, '/', model.strokes.length].join('')
    : message || ['Đã viết ', written.length, '/', model.strokes.length, ' nét'].join('');

  const handleAnalyze = async () => {
    setAnalyzing(true);
    setAnalyzeError('');
    try {
      const res = await analyzeHanziCharacter({ config, hanzi: character.text });
      setAnalysis(res);
      onPractice();
    } catch (err) {
      setAnalyzeError(err instanceof Error ? err.message : 'Không thể phân tích chữ Hán này.');
    } finally {
      setAnalyzing(false);
    }
  };

  return <View style={[ui.card, { gap: 13, alignItems: 'center' }]}>
    <View style={[ui.between, { width: '100%' }]}>
      <View><Text style={ui.h2}>{character.text} · {character.pinyin}</Text><Text style={ui.body}>{character.meaning} · {model.strokes.length} nét</Text></View>
      <Speaker text={character.text} />
    </View>
    <View accessibilityLabel={'Ô viết chữ ' + character.text} onLayout={event => setSize(event.nativeEvent.layout.width)}
      style={[styles.board, Platform.OS === 'web' && ({ touchAction: 'none' } as ViewStyle)]} onStartShouldSetResponder={() => !done && !animating}
      onResponderTerminationRequest={() => false}
      onResponderGrant={event => { current.current = [pointFrom(event)]; setDraft(current.current); }}
      onResponderMove={move} onResponderTerminate={clear}
      onResponderRelease={event => {
        const trace = [...current.current, pointFrom(event)];
        clear();
        if (!guidePoints || !matches(trace, guidePoints)) {
          setHint(true);
          setMessage('Thử lại nét ' + (written.length + 1) + '. Bắt đầu ở chấm xanh và đi theo đường gợi ý.');
          return;
        }
        setWritten([...written, trace]);
        setHint(false);
        if (written.length + 1 === model.strokes.length) {
          setMessage('Bạn đã viết đúng thứ tự các nét!');
          onPractice();
        } else setMessage('');
      }}>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Svg width="100%" height="100%" viewBox="0 0 1024 1024">
          <Line x1={0} y1={512} x2={1024} y2={512} stroke="#c7dbcd" strokeWidth={4} strokeDasharray="16 14" />
          <Line x1={512} y1={0} x2={512} y2={1024} stroke="#c7dbcd" strokeWidth={4} strokeDasharray="16 14" />
          <Line x1={0} y1={0} x2={1024} y2={1024} stroke="#e0ebe2" strokeWidth={4} strokeDasharray="16 14" />
          <Line x1={1024} y1={0} x2={0} y2={1024} stroke="#e0ebe2" strokeWidth={4} strokeDasharray="16 14" />
          <G transform="translate(0, 900) scale(1, -1)">
            {model.strokes.map((path, index) => <Path key={index} d={path} fill={index < (animating ? animStroke : written.length) ? c.green : '#dbe9df'} />)}
          </G>
          {animating && <Polyline points={polyline(resample(model.medians[animStroke].map(boardPoint), stepsPerStroke).slice(0, (animation ?? 0) % stepsPerStroke + 1))}
            fill="none" stroke={c.green} strokeWidth={54} strokeLinejoin="round" strokeLinecap="round" />}
          {!animating && hint && guidePoints && <>
            <Polyline points={polyline(guidePoints)} fill="none" stroke="#69b58b" strokeWidth={22} strokeDasharray="23 18" strokeLinejoin="round" />
            <Line x1={guidePoints[0][0]} y1={guidePoints[0][1]} x2={guidePoints[0][0] + 1} y2={guidePoints[0][1]} stroke={c.green} strokeWidth={44} strokeLinecap="round" />
          </>}
          {draft.length > 1 && <Polyline points={polyline(draft)} fill="none" stroke="#215c46" strokeWidth={35} strokeLinejoin="round" strokeLinecap="round" />}
        </Svg>
      </View>
    </View>
    <Text accessibilityLiveRegion="polite" style={ui.body}>{status}</Text>
    <View style={[ui.wrap, { justifyContent: 'center' }]}>
      <Button title="Xem nét mẫu" icon="play" disabled={animating} onPress={() => setAnimation(0)} />
      <Button title="Gợi ý nét" icon="bulb-outline" variant="secondary" disabled={done || animating} onPress={() => setHint(value => !value)} />
      <Button title="Viết lại" icon="refresh" variant="plain" onPress={() => { clear(); setWritten([]); setHint(false); setMessage(''); setAnimation(null); }} />
      {configured && (
        <Button
          title={analyzing ? 'AI đang chiết tự…' : 'AI mẹo nhớ chữ này'}
          icon="sparkles-outline"
          variant="secondary"
          disabled={analyzing}
          onPress={() => void handleAnalyze()}
        />
      )}
    </View>
    {Boolean(analyzeError) && <Text style={[ui.body, { color: c.red }]}>{analyzeError}</Text>}
    {analysis && (
      <View style={{ width: '100%' }}>
        <CharacterAnalysisCard analysis={analysis} saved={saved} save={save} />
      </View>
    )}
  </View>;
}

function AiCompositionCoach({ config, configured, saved, save, onPractice, openSettings }: {
  config: AiConfig;
  configured: boolean;
  saved: Record<string, unknown>;
  save: (word: Word) => void;
  onPractice: () => void;
  openSettings: () => void;
}) {
  const [level, setLevel] = useState(config.hskLevel);
  const [mode, setMode] = useState<'sentence' | 'paragraph' | 'translate'>('sentence');
  const [topic, setTopic] = useState(writingTopics[0]);
  const [promptData, setPromptData] = useState<AiWritingPrompt>();
  const [showSample, setShowSample] = useState(false);
  const [submission, setSubmission] = useState('');
  const [feedback, setFeedback] = useState<AiWritingFeedback>();
  const [genBusy, setGenBusy] = useState(false);
  const [gradeBusy, setGradeBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => { setLevel(config.hskLevel); }, [config.hskLevel]);

  const handleGenerate = async () => {
    setGenBusy(true);
    setError('');
    setFeedback(undefined);
    setShowSample(false);
    try {
      const res = await generateWritingPrompt({ config, level, mode, topic });
      setPromptData(res);
      setSubmission('');
      onPractice();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chưa tạo được đề luyện viết.');
    } finally {
      setGenBusy(false);
    }
  };

  const handleGrade = async () => {
    if (!submission.trim()) return;
    setGradeBusy(true);
    setError('');
    setFeedback(undefined);
    try {
      const res = await gradeWritingSubmission({
        config,
        level,
        promptTitle: promptData?.title || `Viết tự do HSK ${level}`,
        instruction: promptData?.instruction || 'Người học tự viết câu/đoạn văn tiếng Trung, hãy chấm và sửa lỗi chi tiết.',
        submission: submission.trim(),
      });
      setFeedback(res);
      onPractice();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chưa chấm được bài viết.');
    } finally {
      setGradeBusy(false);
    }
  };

  return <View style={{ gap: 15 }}>
    <AiSetupBanner configured={configured} openSettings={openSettings} />

    <View style={[ui.card, { gap: 13 }]}>
      <Text style={ui.h3}>Tạo đề luyện viết bằng Google AI Studio</Text>
      <View style={ui.wrap}>
        {[1, 2, 3, 4, 5, 6].map(lv => (
          <Chip key={lv} label={`HSK ${lv}`} compact active={level === lv} onPress={() => setLevel(lv)} />
        ))}
      </View>
      <View style={ui.wrap}>
        <Chip label="Đặt câu theo từ khóa" active={mode === 'sentence'} onPress={() => setMode('sentence')} />
        <Chip label="Viết đoạn văn ngắn" active={mode === 'paragraph'} onPress={() => setMode('paragraph')} />
        <Chip label="Dịch Việt → Trung" active={mode === 'translate'} onPress={() => setMode('translate')} />
      </View>
      <View style={ui.wrap}>
        {writingTopics.map(item => (
          <Chip key={item} label={item} compact active={topic === item} onPress={() => setTopic(item)} />
        ))}
      </View>
      <Button
        title={genBusy ? 'AI đang ra đề viết…' : `Tạo đề viết · HSK ${level}`}
        icon="sparkles-outline"
        disabled={genBusy || !configured}
        onPress={() => void handleGenerate()}
      />
    </View>

    {promptData && (
      <View style={[ui.card, { gap: 12 }]}>
        <Text style={ui.label}>ĐỀ BÀI · HSK {level}</Text>
        <Text style={ui.h2}>{promptData.title}</Text>
        <Text style={ui.text}>{promptData.instruction}</Text>
        {Boolean(promptData.targetVietnamese) && (
          <Notice>
            <Text style={ui.label}>CÂU CẦN DỊCH</Text>
            <Text style={ui.h3}>{promptData.targetVietnamese}</Text>
          </Notice>
        )}
        {promptData.keywords.length > 0 && (
          <View style={{ gap: 6 }}>
            <Text style={ui.small}>Từ khóa gợi ý (chạm để chèn vào bài viết):</Text>
            <View style={ui.wrap}>
              {promptData.keywords.map(word => (
                <Chip
                  key={word.hanzi}
                  label={`${word.hanzi} (${word.pinyin}) · ${word.meaning}`}
                  compact
                  onPress={() => setSubmission(prev => prev + word.hanzi)}
                />
              ))}
            </View>
          </View>
        )}
        {Boolean(promptData.grammarHint) && <Text style={[ui.small, { color: c.deep }]}>Gợi ý ngữ pháp: {promptData.grammarHint}</Text>}
        {Boolean(promptData.sampleAnswer) && (
          <View style={{ gap: 8 }}>
            <Button
              title={showSample ? 'Ẩn bài mẫu' : 'Xem gợi ý đáp án mẫu'}
              variant="plain"
              icon={showSample ? 'eye-off-outline' : 'eye-outline'}
              onPress={() => setShowSample(v => !v)}
            />
            {showSample && (
              <Notice>
                <View style={ui.between}>
                  <View style={{ flex: 1, gap: 3 }}>
                    <Text style={ui.h3}>{promptData.sampleAnswer}</Text>
                    {Boolean(promptData.samplePinyin) && <Text style={[ui.body, { color: c.green }]}>{promptData.samplePinyin}</Text>}
                  </View>
                  <Speaker text={promptData.sampleAnswer} />
                </View>
              </Notice>
            )}
          </View>
        )}
      </View>
    )}

    <View style={[ui.card, { gap: 12 }]}>
      <Text style={ui.h3}>Bài viết tiếng Trung của bạn</Text>
      <Text style={ui.small}>Bạn có thể viết theo đề bài ở trên hoặc nhập bất kỳ câu/đoạn tiếng Trung nào để AI sửa lỗi.</Text>
      <TextInput
        accessibilityLabel="Bài viết tiếng Trung"
        style={[ui.input, { minHeight: 110, textAlignVertical: 'top' }]}
        placeholder="Nhập câu hoặc đoạn văn bằng chữ Hán (ví dụ: 今天天气很好，我想和朋友一起去喝茶。)"
        placeholderTextColor={c.faint}
        value={submission}
        onChangeText={setSubmission}
        multiline
        editable={!gradeBusy}
        maxLength={1000}
      />
      <Button
        title={gradeBusy ? 'Gemini đang chấm bài…' : 'Gửi AI chấm & sửa bài'}
        icon="checkmark-done-outline"
        disabled={gradeBusy || !submission.trim() || !configured}
        onPress={() => void handleGrade()}
      />
      {Boolean(error) && <Text style={[ui.body, { color: c.red }]}>{error}</Text>}
    </View>

    {feedback && (
      <View style={[ui.card, { gap: 14 }]}>
        <View style={ui.between}>
          <Text style={[ui.h2, { color: feedback.score >= 75 ? c.green : c.orange }]}>
            Điểm bài viết: {feedback.score}/100
          </Text>
          <Speaker text={feedback.corrected} />
        </View>

        <Notice>
          <Text style={ui.label}>BẢN SỬA CHUẨN TỰ NHIÊN</Text>
          <Text style={[ui.h3, { fontSize: 18 }]}>{feedback.corrected}</Text>
          {Boolean(feedback.correctedPinyin) && <Text style={[ui.body, { color: c.green }]}>{feedback.correctedPinyin}</Text>}
          {Boolean(feedback.meaning) && <Text style={ui.body}>{feedback.meaning}</Text>}
        </Notice>

        {Boolean(feedback.praise) && <Text style={[ui.body, { color: c.green }]}>Điểm tốt: {feedback.praise}</Text>}

        {feedback.errors.length > 0 && (
          <View style={{ gap: 8 }}>
            <Text style={ui.h3}>Chi tiết lỗi cần sửa</Text>
            {feedback.errors.map((errItem, idx) => (
              <View key={idx} style={{ padding: 11, borderRadius: 11, backgroundColor: '#fdf4f4', gap: 3 }}>
                <Text style={[ui.text, { color: c.red, fontWeight: '700' }]}>
                  {errItem.original} → {errItem.suggestion}
                </Text>
                <Text style={ui.small}>{errItem.reason}</Text>
              </View>
            ))}
          </View>
        )}

        {Boolean(feedback.tips) && <Text style={ui.body}>Mẹo viết hay hơn: {feedback.tips}</Text>}

        {feedback.words.length > 0 && (
          <View style={{ gap: 8 }}>
            <Text style={ui.h3}>Từ vựng nên lưu</Text>
            <View style={ui.wrap}>
              {feedback.words.map(word => (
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
      </View>
    )}
  </View>;
}

function AiCharacterBreakdown({ config, configured, saved, save, onPractice, openSettings }: {
  config: AiConfig;
  configured: boolean;
  saved: Record<string, unknown>;
  save: (word: Word) => void;
  onPractice: () => void;
  openSettings: () => void;
}) {
  const [input, setInput] = useState('爱');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<CharacterAnalysis>();
  const [error, setError] = useState('');

  const handleAnalyze = async (charOverride?: string) => {
    const target = (charOverride ?? input).trim();
    if (!target) return;
    setBusy(true);
    setError('');
    try {
      const res = await analyzeHanziCharacter({ config, hanzi: target });
      setResult(res);
      onPractice();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chưa chiết tự được chữ Hán này.');
    } finally {
      setBusy(false);
    }
  };

  return <View style={{ gap: 15 }}>
    <AiSetupBanner configured={configured} openSettings={openSettings} />
    <View style={[ui.card, { gap: 12 }]}>
      <Text style={ui.h3}>Chiết tự chữ Hán & Mẹo nhớ bằng AI</Text>
      <Text style={ui.small}>Nhập bất kỳ chữ Hán nào để Gemini phân tích bộ thủ, câu chuyện ghi nhớ và từ ghép hay dùng.</Text>
      <View style={ui.wrap}>
        {['爱', '学', '谢', '喝', '休', '明', '家', '想'].map(ch => (
          <Chip key={ch} label={ch} compact active={input === ch} onPress={() => setInput(ch)} />
        ))}
      </View>
      <TextInput
        accessibilityLabel="Chữ Hán cần chiết tự"
        style={ui.input}
        placeholder="Nhập 1 chữ hoặc từ Hán (ví dụ: 爱, 学习…)"
        placeholderTextColor={c.faint}
        value={input}
        onChangeText={setInput}
        maxLength={10}
      />
      <Button
        title={busy ? 'Gemini đang phân tích…' : 'Phân tích chữ Hán'}
        icon="sparkles-outline"
        disabled={busy || !input.trim() || !configured}
        onPress={() => void handleAnalyze()}
      />
      {Boolean(error) && <Text style={[ui.body, { color: c.red }]}>{error}</Text>}
    </View>
    {result && <CharacterAnalysisCard analysis={result} saved={saved} save={save} />}
  </View>;
}

function CharacterAnalysisCard({ analysis, saved, save }: {
  analysis: CharacterAnalysis;
  saved: Record<string, unknown>;
  save: (word: Word) => void;
}) {
  return <Notice>
    <View style={ui.between}>
      <View style={{ flex: 1 }}>
        <Text style={ui.h2}>{analysis.hanzi} · {analysis.pinyin}</Text>
        <Text style={ui.text}>{analysis.meaning}</Text>
      </View>
      <Speaker text={analysis.hanzi} />
    </View>
    {Boolean(analysis.radicals) && <Text style={ui.body}>Bộ thủ & cấu tạo: {analysis.radicals}</Text>}
    {Boolean(analysis.mnemonic) && <Text style={[ui.body, { color: c.deep }]}>Mẹo nhớ: {analysis.mnemonic}</Text>}
    {Boolean(analysis.strokeTip) && <Text style={ui.small}>Lưu ý nét viết: {analysis.strokeTip}</Text>}
    {analysis.compounds.length > 0 && (
      <View style={ui.wrap}>
        {analysis.compounds.map(word => (
          <Button
            key={word.hanzi}
            title={`${word.hanzi} (${word.pinyin}) · ${word.meaning}`}
            icon={saved[word.hanzi] ? 'bookmark' : 'bookmark-outline'}
            variant="secondary"
            onPress={() => save(word)}
          />
        ))}
      </View>
    )}
  </Notice>;
}

const styles = StyleSheet.create({
  board: { width: '100%', maxWidth: 310, aspectRatio: 1, borderRadius: 14, borderWidth: 1, borderColor: '#c8ddcf', backgroundColor: '#f4f9f4', overflow: 'hidden' },
});
