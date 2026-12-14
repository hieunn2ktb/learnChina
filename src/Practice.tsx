import React, { useEffect, useRef, useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { AudioModule, RecordingPresets, setAudioModeAsync, useAudioPlayer, useAudioRecorder, useAudioRecorderState } from 'expo-audio';
import {
  AiConfig,
  AiListeningLesson,
  DictationGrade,
  evaluatePronunciation,
  generateListeningLesson,
  gradeDictation,
  PronunciationEval,
} from './ai';
import { AiSetupBanner } from './AiSettings';
import { lessons, syllableGroups, tones, Word } from './content';
import { dayKey, Progress, streak } from './progress';
import { StatsPanel } from './Dashboard';
import { Button, c, Chip, Heading, Icon, Notice, Speaker, Tile, ui } from './ui';

const recordings: number[] = [
  require('../assets/tones/ma1.wav'),
  require('../assets/tones/ma2.mp3'),
  require('../assets/tones/ma3.mp3'),
  require('../assets/tones/ma4.mp3'),
  require('../assets/tones/ma0.mp3'),
];

function ToneQuiz({ onPractice }: { onPractice: () => void }) {
  const [tone, setTone] = useState(() => Math.floor(Math.random() * tones.length));
  const [answer, setAnswer] = useState<number>();
  return <View style={[ui.card, { gap: 12 }]}>
    <Text style={ui.h3}>Bạn nghe thấy thanh nào?</Text>
    <Speaker text={tones[tone].hanzi} rate={.75} recording={recordings[tone]} />
    <View style={ui.wrap}>{tones.map((item, index) => <Chip key={item.title} label={item.title} active={answer === index} onPress={() => {
      if (answer !== undefined) return;
      setAnswer(index);
      onPractice();
    }} />)}</View>
    {answer !== undefined && <>
      <Text accessibilityLiveRegion="polite" style={[ui.text, { color: answer === tone ? c.green : c.red }]}>
        {answer === tone ? 'Chính xác!' : 'Đáp án đúng'} · {tones[tone].title} ({tones[tone].symbol})
      </Text>
      <Button title="Thử âm tiếp theo" variant="secondary" onPress={() => {
        setTone((tone + 1 + Math.floor(Math.random() * (tones.length - 1))) % tones.length);
        setAnswer(undefined);
      }} />
    </>}
  </View>;
}

export function Pinyin({ onPractice, continueToLessons }: { onPractice: () => void; continueToLessons: () => void }) {
  const sections = ['Thanh điệu', ...syllableGroups.map(group => group.title)];
  const [selected, setSelected] = useState(0);
  const [sound, setSound] = useState<string>();
  const group = syllableGroups[selected - 1];
  return <View style={{ gap: 16 }}>
    <Heading title="Pinyin & thanh điệu" subtitle="Nghe âm mẫu và luyện phân biệt 4 thanh điệu cùng thanh nhẹ." icon="musical-notes-outline" />
    <View style={ui.wrap}>{sections.map((section, index) => <Chip key={section} label={section} active={index === selected} onPress={() => { setSelected(index); setSound(undefined); }} />)}</View>
    {!group ? <>
      <View style={[ui.wrap, { alignItems: 'stretch' }]}>
        {tones.map((tone, index) => <View key={tone.title} style={[ui.card, { flexBasis: 160, flexGrow: 1, minHeight: 187, gap: 7 }]}>
          <View style={ui.between}><Text style={{ color: c.green, fontSize: 30, fontWeight: '800' }}>{tone.symbol}</Text><Speaker text={tone.hanzi} rate={.72} recording={recordings[index]} /></View>
          <Text style={ui.h3}>{tone.title} · {tone.shape}</Text>
          <Text style={ui.small}>{tone.hanzi} · {tone.meaning}</Text>
          <Text style={ui.body}>{tone.description}</Text>
        </View>)}
      </View>
      <ToneQuiz onPractice={onPractice} />
      <View style={[ui.card, { gap: 10 }]}><Text style={ui.h3}>Luyện đọc theo mẫu</Text><Text style={ui.body}>Nghe rồi thu âm khi đọc lại các thanh của “ma”.</Text><Recording onPractice={onPractice} /></View>
    </> : <View style={[ui.card, { gap: 12 }]}>
      <Text style={ui.h3}>{group.description}</Text>
      <Text style={ui.body}>Chạm vào một âm để xem chữ Hán mẫu, rồi nhấn nút nghe.</Text>
      <View style={ui.wrap}>{group.pairs.map(([label]) => <Chip key={label} label={label} active={label === sound} onPress={() => setSound(label)} />)}</View>
      {sound && <View style={[ui.between, { backgroundColor: c.pale, padding: 12, borderRadius: 11 }]}>
        <Text style={ui.h3}>{sound} · {group.pairs.find(pair => pair[0] === sound)?.[1]}</Text>
        <Speaker text={group.pairs.find(pair => pair[0] === sound)![1]} rate={.72} />
      </View>}
    </View>}
    <Button title="Sang lộ trình HSK" icon="arrow-forward" onPress={continueToLessons} />
  </View>;
}

export function Recording({ onPractice, send, sendLabel = 'Gửi bản thu' }: {
  onPractice?: () => void;
  send?: (uri: string) => Promise<void>;
  sendLabel?: string;
}) {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const state = useAudioRecorderState(recorder);
  const player = useAudioPlayer();
  const [uri, setUri] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const lock = useRef(false);
  const alive = useRef(true);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      clearTimeout(timer.current);
      void setAudioModeAsync({ allowsRecording: false }).catch(() => undefined);
    };
  }, []);

  const finish = async () => {
    clearTimeout(timer.current);
    try {
      await recorder.stop();
      if (alive.current && recorder.uri) {
        setUri(recorder.uri);
        onPractice?.();
      }
    } finally {
      await setAudioModeAsync({ allowsRecording: false });
    }
  };

  const run = async (job: () => Promise<void>) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    try { await job(); } catch { if (alive.current) setError('Không thể xử lý bản thu. Kiểm tra mic rồi thử lại.'); }
    finally { lock.current = false; if (alive.current) setBusy(false); }
  };

  return <View style={{ gap: 7 }}>
    <View style={ui.wrap}>
      <Button title={state.isRecording ? 'Dừng thu âm' : 'Thu âm'} icon={state.isRecording ? 'stop' : 'mic-outline'} variant="secondary" disabled={busy} onPress={() => void run(async () => {
        if (state.isRecording) return finish();
        const permission = await AudioModule.requestRecordingPermissionsAsync();
        if (!alive.current) return;
        if (!permission.granted) { setError('Bạn cần cấp quyền micro để thu âm.'); return; }
        player.pause();
        await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
        try {
          await recorder.prepareToRecordAsync();
          if (!alive.current) return;
          recorder.record();
          setUri(undefined);
          timer.current = setTimeout(() => void run(finish), 30000);
        } catch (error) {
          await setAudioModeAsync({ allowsRecording: false });
          throw error;
        }
      })} />
      {uri && !state.isRecording && <>
        <Button title="Nghe bản thu" icon="play" variant="plain" disabled={busy} onPress={() => void run(async () => { player.replace(uri); player.play(); })} />
        {send && <Button title={sendLabel} icon="send-outline" disabled={busy} onPress={() => void run(() => send(uri))} />}
      </>}
    </View>
    {state.isRecording && <Text style={ui.small}>Đang thu âm · tối đa 30 giây</Text>}
    {error && <Text accessibilityLiveRegion="polite" style={[ui.body, { color: c.red }]}>{error}</Text>}
  </View>;
}

const listeningTopics = ['Giao tiếp hằng ngày', 'Quán ăn & Đồ uống', 'Mua sắm', 'Du lịch', 'Trường học', 'Công việc'];

export function Listening({ config, configured, saved, save, onPractice, openSettings }: {
  config: AiConfig;
  configured: boolean;
  saved: Record<string, unknown>;
  save: (word: Word) => void;
  onPractice: () => void;
  openSettings: () => void;
}) {
  const [index, setIndex] = useState(0);
  const [mode, setMode] = useState<'Nghe hiểu' | 'Shadowing' | 'Bài nghe AI'>('Nghe hiểu');
  const [speed, setSpeed] = useState(1);
  const [answer, setAnswer] = useState<string>();
  const [reveal, setReveal] = useState(false);

  // Shadowing AI evaluation
  const [shadowEval, setShadowEval] = useState<PronunciationEval>();
  const [shadowBusy, setShadowBusy] = useState(false);
  const [shadowError, setShadowError] = useState('');

  // AI Listening Lab
  const [aiLevel, setAiLevel] = useState(config.hskLevel);
  const [aiTopic, setAiTopic] = useState(listeningTopics[0]);
  const [aiLesson, setAiLesson] = useState<AiListeningLesson>();
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState('');
  const [showScript, setShowScript] = useState(false);
  const [aiAnswers, setAiAnswers] = useState<Record<number, number>>({});
  const [dictationInput, setDictationInput] = useState('');
  const [dictationResult, setDictationResult] = useState<DictationGrade>();
  const [dictationBusy, setDictationBusy] = useState(false);
  const [dictationError, setDictationError] = useState('');

  useEffect(() => { setAiLevel(config.hskLevel); }, [config.hskLevel]);

  const lesson = lessons[index];
  const line = lesson.dialogue[0];
  const speeds = [{ name: 'Chậm', rate: .68 }, { name: 'Bình thường', rate: 1 }, { name: 'Nhanh', rate: 1.25 }];
  const options = [...lesson.dialogue.slice(1).map(item => item.meaning)];
  options.splice(index % (options.length + 1), 0, line.meaning);

  const handleShadowEval = async (uri: string) => {
    setShadowBusy(true);
    setShadowError('');
    setShadowEval(undefined);
    try {
      const res = await evaluatePronunciation({
        config,
        targetHanzi: line.hanzi,
        targetPinyin: line.pinyin,
        targetMeaning: line.meaning,
        audioUri: uri,
      });
      setShadowEval(res);
      onPractice();
    } catch (err) {
      setShadowError(err instanceof Error ? err.message : 'Chưa chấm được bản shadowing.');
    } finally {
      setShadowBusy(false);
    }
  };

  const handleGenerateAiListening = async () => {
    setAiBusy(true);
    setAiError('');
    try {
      const generated = await generateListeningLesson({ config, level: aiLevel, topic: aiTopic });
      setAiLesson(generated);
      setShowScript(false);
      setAiAnswers({});
      setDictationInput('');
      setDictationResult(undefined);
      setDictationError('');
      onPractice();
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Chưa tạo được bài nghe AI.');
    } finally {
      setAiBusy(false);
    }
  };

  const handleCheckDictation = async () => {
    if (!aiLesson || !dictationInput.trim()) return;
    setDictationBusy(true);
    setDictationError('');
    try {
      const res = await gradeDictation({
        config,
        expectedHanzi: aiLesson.dictationSentence.hanzi,
        expectedPinyin: aiLesson.dictationSentence.pinyin,
        userInput: dictationInput.trim(),
      });
      setDictationResult(res);
      onPractice();
    } catch (err) {
      setDictationError(err instanceof Error ? err.message : 'Chưa chấm được bài chép chính tả.');
    } finally {
      setDictationBusy(false);
    }
  };

  return <View style={{ gap: 15 }}>
    <Heading title="Luyện nghe" subtitle="Nghe hiểu câu thoại, shadowing chấm phát âm AI, hoặc tạo bài nghe + chép chính tả bằng Google AI Studio." icon="headset-outline" />
    <View style={ui.wrap}>
      {(['Nghe hiểu', 'Shadowing', 'Bài nghe AI'] as const).map(label => (
        <Chip
          key={label}
          label={label}
          active={mode === label}
          onPress={() => {
            setMode(label);
            setAnswer(undefined);
            setReveal(false);
            setShadowEval(undefined);
            setShadowError('');
          }}
        />
      ))}
    </View>

    {mode === 'Bài nghe AI' ? <View style={{ gap: 15 }}>
      <AiSetupBanner configured={configured} openSettings={openSettings} />
      <View style={[ui.card, { gap: 13 }]}>
        <Text style={ui.h3}>Tạo bài luyện nghe bằng Google AI Studio</Text>
        <View style={ui.wrap}>
          {[1, 2, 3, 4, 5, 6].map(lv => (
            <Chip key={lv} label={`HSK ${lv}`} compact active={aiLevel === lv} onPress={() => setAiLevel(lv)} />
          ))}
        </View>
        <View style={ui.wrap}>
          {listeningTopics.map(t => (
            <Chip key={t} label={t} compact active={aiTopic === t} onPress={() => setAiTopic(t)} />
          ))}
        </View>
        <View style={ui.wrap}>
          {speeds.map((item, position) => <Chip key={item.name} label={`Tốc độ: ${item.name}`} compact active={speed === position} onPress={() => setSpeed(position)} />)}
        </View>
        <Button
          title={aiBusy ? 'AI đang soạn bài nghe…' : `Tạo bài nghe AI · HSK ${aiLevel}`}
          icon="sparkles-outline"
          disabled={aiBusy || !configured}
          onPress={() => void handleGenerateAiListening()}
        />
        {Boolean(aiError) && <Text style={[ui.body, { color: c.red }]}>{aiError}</Text>}
      </View>

      {aiLesson && <>
        <View style={[ui.card, { gap: 14 }]}>
          <View style={ui.between}>
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={ui.label}>BÀI NGHE AI · HSK {aiLesson.level} · {aiLesson.topic.toUpperCase()}</Text>
              <Text style={ui.h2}>{aiLesson.title}</Text>
              <Text style={ui.small}>Nhấn nút loa bên phải để nghe toàn bộ đoạn hội thoại.</Text>
            </View>
            <Speaker text={aiLesson.lines.map(item => item.hanzi).join(' ')} rate={speeds[speed].rate} />
          </View>

          <Button
            title={showScript ? 'Ẩn lời thoại (Transcript)' : 'Hiện lời thoại (Hanzi + Pinyin + Nghĩa)'}
            icon={showScript ? 'eye-off-outline' : 'eye-outline'}
            variant="secondary"
            onPress={() => setShowScript(v => !v)}
          />

          {showScript && <View style={{ gap: 9 }}>
            {aiLesson.lines.map((item, idx) => (
              <View key={idx} style={[ui.between, { padding: 12, borderRadius: 12, backgroundColor: c.pale }]}>
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={ui.label}>{item.speaker}</Text>
                  <Text style={ui.h3}>{item.hanzi}</Text>
                  <Text style={[ui.body, { color: c.green }]}>{item.pinyin}</Text>
                  <Text style={ui.small}>{item.meaning}</Text>
                </View>
                <Speaker text={item.hanzi} rate={speeds[speed].rate} />
              </View>
            ))}
          </View>}
        </View>

        {aiLesson.questions.length > 0 && <View style={[ui.card, { gap: 14 }]}>
          <Text style={ui.h3}>Câu hỏi nghe hiểu</Text>
          {aiLesson.questions.map((q, qIdx) => {
            const picked = aiAnswers[qIdx];
            const ok = picked === q.answerIndex;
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
                      setAiAnswers(prev => ({ ...prev, [qIdx]: optIdx }));
                      onPractice();
                    }}
                  />
                ))}
              </View>
              {picked !== undefined && (
                <Text style={[ui.body, { color: ok ? c.green : c.red }]}>
                  {ok ? 'Chính xác! ' : `Đáp án đúng: ${q.options[q.answerIndex]}. `}{q.explanation}
                </Text>
              )}
            </View>;
          })}
        </View>}

        <View style={[ui.card, { gap: 12 }]}>
          <View style={ui.between}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={ui.h3}>Nghe chép chính tả (AI chấm bài)</Text>
              <Text style={ui.small}>Nghe câu trích đoạn rồi gõ lại bằng chữ Hán hoặc Pinyin.</Text>
            </View>
            <Speaker text={aiLesson.dictationSentence.hanzi} rate={speeds[speed].rate} />
          </View>
          <TextInput
            accessibilityLabel="Câu nghe chép chính tả"
            style={ui.input}
            placeholder="Nhập lại câu tiếng Trung bạn vừa nghe…"
            placeholderTextColor={c.faint}
            value={dictationInput}
            onChangeText={setDictationInput}
            editable={!dictationBusy}
            maxLength={300}
          />
          <Button
            title={dictationBusy ? 'AI đang chấm chính tả…' : 'Gửi AI chấm chính tả'}
            icon="checkmark-done-outline"
            disabled={dictationBusy || !dictationInput.trim()}
            onPress={() => void handleCheckDictation()}
          />
          {Boolean(dictationError) && <Text style={[ui.body, { color: c.red }]}>{dictationError}</Text>}
          {dictationResult && <Notice>
            <Text style={[ui.h3, { color: dictationResult.score >= 75 ? c.green : c.orange }]}>
              Điểm chép chính tả: {dictationResult.score}/100
            </Text>
            <Text style={ui.text}>Câu gốc: {aiLesson.dictationSentence.hanzi} ({aiLesson.dictationSentence.pinyin})</Text>
            <Text style={ui.small}>Nghĩa: {aiLesson.dictationSentence.meaning}</Text>
            <Text style={ui.body}>{dictationResult.feedback}</Text>
            {Boolean(dictationResult.tip) && <Text style={[ui.small, { color: c.deep }]}>Mẹo nhớ: {dictationResult.tip}</Text>}
          </Notice>}
        </View>

        {aiLesson.words.length > 0 && <View style={[ui.card, { gap: 10 }]}>
          <Text style={ui.h3}>Từ vựng trong bài nghe</Text>
          <View style={ui.wrap}>
            {aiLesson.words.map(word => (
              <Button
                key={word.hanzi}
                title={`${word.hanzi} (${word.pinyin}) · ${word.meaning}`}
                icon={saved[word.hanzi] ? 'bookmark' : 'bookmark-outline'}
                variant="secondary"
                onPress={() => save(word)}
              />
            ))}
          </View>
        </View>}
      </>}
    </View> : <View style={[ui.card, { gap: 15 }]}>
      <View style={ui.between}><View style={{ flex: 1, gap: 3 }}><Text style={ui.label}>HSK {lesson.level} · ĐOẠN {index + 1}/{lessons.length}</Text>
        <Text style={ui.h2}>{lesson.title}</Text></View><Speaker text={line.hanzi} rate={speeds[speed].rate} /></View>
      <View style={ui.wrap}>{speeds.map((item, position) => <Chip key={item.name} label={item.name} active={speed === position} onPress={() => setSpeed(position)} />)}</View>
      {mode === 'Nghe hiểu' ? <View style={{ gap: 8 }}>
        <Text style={ui.h3}>Câu vừa nghe có nghĩa là gì?</Text>
        {options.map(option => <Chip key={option} label={option} active={answer === option} onPress={() => {
          if (answer) return;
          setAnswer(option);
          onPractice();
        }} />)}
        {answer && <Text accessibilityLiveRegion="polite" style={[ui.body, { color: answer === line.meaning ? c.green : c.red }]}>
          {answer === line.meaning ? 'Chính xác!' : `Đáp án: ${line.meaning}`} · {line.hanzi} ({line.pinyin})
        </Text>}
      </View> : <View style={{ gap: 10 }}>
        <Text style={ui.body}>Nghe rồi nói lại theo nhịp của câu. Thu âm để nghe lại hoặc gửi AI chấm thanh điệu.</Text>
        <Button title={reveal ? 'Ẩn lời thoại' : 'Hiện lời thoại'} variant="plain" onPress={() => setReveal(value => !value)} />
        {reveal && <Notice><Text style={ui.h3}>{line.hanzi}</Text><Text style={ui.body}>{line.pinyin} · {line.meaning}</Text></Notice>}
        <Recording
          key={index}
          onPractice={onPractice}
          send={configured ? handleShadowEval : undefined}
          sendLabel={shadowBusy ? 'AI đang chấm…' : 'Gửi AI chấm shadowing'}
        />
        {Boolean(shadowError) && <Text style={[ui.body, { color: c.red }]}>{shadowError}</Text>}
        {shadowEval && <Notice>
          <Text style={[ui.h3, { color: shadowEval.score >= 75 ? c.green : c.orange }]}>
            Điểm phát âm Shadowing: {shadowEval.score}/100
          </Text>
          {Boolean(shadowEval.heardHanzi) && (
            <Text style={ui.text}>AI nghe được: {shadowEval.heardHanzi} {shadowEval.heardPinyin ? `(${shadowEval.heardPinyin})` : ''}</Text>
          )}
          <Text style={ui.body}>{shadowEval.toneFeedback}</Text>
          {Boolean(shadowEval.tips) && <Text style={[ui.small, { color: c.deep }]}>Mẹo cải thiện: {shadowEval.tips}</Text>}
        </Notice>}
      </View>}
      <View style={ui.wrap}>
        <Button title="Đoạn trước" variant="secondary" icon="arrow-back" disabled={index === 0} onPress={() => { setIndex(index - 1); setAnswer(undefined); setReveal(false); setShadowEval(undefined); setShadowError(''); }} />
        <Button title="Đoạn tiếp theo" icon="arrow-forward" onPress={() => { setIndex((index + 1) % lessons.length); setAnswer(undefined); setReveal(false); setShadowEval(undefined); setShadowError(''); }} />
      </View>
    </View>}
  </View>;
}

export function ReviewPage({ progress, grade, go }: { progress: Progress; grade: (word: string, remembered: boolean) => void; go: () => void }) {
  const cards = Object.values(progress.reviews);
  const due = cards.filter(card => card.due <= dayKey()).sort((a, b) => a.due.localeCompare(b.due));
  return <View style={{ gap: 16 }}>
    <Heading title="Ôn tập flashcard" subtitle={`${due.length} thẻ đến hạn · ${cards.length} từ đã lưu`} icon="albums-outline" />
    {due[0] ? <FlipCard key={due[0].word.hanzi} card={due[0]} grade={grade} /> : <Notice>
      <Tile name={cards.length ? 'checkmark-circle-outline' : 'albums-outline'} />
      <Text style={ui.h2}>{cards.length ? 'Đã ôn hết thẻ hôm nay' : 'Bắt đầu bộ thẻ của bạn'}</Text>
      <Text style={ui.body}>{cards.length ? `Lần ôn tiếp theo: ${cards.map(card => card.due).sort()[0].split('-').reverse().join('/')}` : 'Hoàn thành một bài hoặc lưu từ vựng để bắt đầu ôn.'}</Text>
      <Button title="Về lộ trình" variant="secondary" onPress={go} />
    </Notice>}
    {cards.length > 0 && <View style={[ui.card, { gap: 11 }]}>
      <Text style={ui.h3}>Từ đã lưu</Text>
      {cards.map(card => <View key={card.word.hanzi} style={ui.between}>
        <View style={{ flex: 1 }}><Text style={ui.text}>{card.word.hanzi} · {card.word.pinyin}</Text><Text style={ui.small}>{card.word.meaning}</Text></View>
        <Speaker text={card.word.hanzi} />
      </View>)}
    </View>}
  </View>;
}

function FlipCard({ card, grade }: { card: Progress['reviews'][string]; grade: (word: string, remembered: boolean) => void }) {
  const [shown, setShown] = useState(false);
  return <View style={[ui.card, { gap: 13, alignItems: 'center' }]}>
    <Text style={ui.label}>{shown ? 'NGHĨA CỦA TỪ' : 'NHỚ LẠI NGHĨA CỦA TỪ'}</Text>
    <Text style={{ color: c.ink, fontSize: 64, fontWeight: '800' }}>{card.word.hanzi}</Text>
    <Speaker text={card.word.hanzi} />
    {shown ? <>
      <Text style={ui.h3}>{card.word.pinyin} · {card.word.meaning}</Text>
      {card.word.example && <Text style={ui.body}>{card.word.example}</Text>}
      <View style={ui.wrap}><Button title="Chưa nhớ" onPress={() => grade(card.word.hanzi, false)} variant="secondary" /><Button title="Đã nhớ" onPress={() => grade(card.word.hanzi, true)} /></View>
    </> : <Button title="Lật thẻ" icon="sync-outline" onPress={() => setShown(true)} />}
  </View>;
}

export function Statistics({ progress, go }: { progress: Progress; go: React.ComponentProps<typeof StatsPanel>['go'] }) {
  const xp = Object.values(progress.days).reduce((total, day) => total + day.xp, 0);
  const days = Object.entries(progress.days).sort(([a], [b]) => b.localeCompare(a));
  const awards = [
    { title: 'Bước đầu tiên', condition: 'Hoàn thành một bài học', earned: Object.keys(progress.lessons).length > 0, icon: 'ribbon-outline' as const },
    { title: 'Ba ngày bền bỉ', condition: 'Học 3 ngày liên tiếp tính đến hiện tại', earned: streak(progress.days) >= 3, icon: 'flame-outline' as const },
    { title: 'Kho từ đầu tiên', condition: 'Lưu 10 từ vào flashcard', earned: Object.keys(progress.reviews).length >= 10, icon: 'albums-outline' as const },
  ];
  return <View style={{ gap: 16 }}>
    <Heading title="Tiến độ của bạn" subtitle={`${xp} XP tích lũy · ${days.length} ngày học`} icon="stats-chart-outline" />
    <StatsPanel progress={progress} go={go} />
    <View style={[ui.card, { gap: 13 }]}>
      <Text style={ui.h3}>Thành tích</Text>
      {awards.map(award => <View key={award.title} style={[ui.row, { gap: 10 }]}>
        <Tile name={award.icon} bg={award.earned ? c.mint : '#edf2ed'} color={award.earned ? c.green : c.faint} />
        <View style={{ flex: 1 }}><Text style={ui.h3}>{award.title}</Text><Text style={ui.small}>{award.condition}</Text></View>
        {award.earned && <Icon name="checkmark-circle" color={c.green} />}
      </View>)}
    </View>
    <View style={[ui.card, { gap: 10 }]}>
      <Text style={ui.h3}>Lịch sử học tập</Text>
      {!days.length && <Text style={ui.body}>Hoạt động sẽ hiện ở đây sau buổi học đầu tiên.</Text>}
      {days.map(([date, summary]) => <View key={date} style={ui.between}>
        <Text style={ui.text}>{date.split('-').reverse().join('/')}</Text>
        <Text style={ui.small}>{summary.sessions} hoạt động · {summary.xp} XP</Text>
      </View>)}
    </View>
  </View>;
}
