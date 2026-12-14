import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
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
import { Word } from './content';
import { Recording } from './Practice';
import { isNaturalVoiceReady, playAudioUrl, synthesizeDialogueSpeech } from './tts';
import { Button, c, Chip, Icon, Notice, playSpeech, stopAllSpeech, ui } from './ui';

const LISTEN_HISTORY_KEY = 'hanzi.listening.history.v1';

const starterLesson: AiListeningLesson = {
  id: 'starter-weekend',
  title: 'Kế hoạch cuối tuần',
  context: 'Tiểu Minh (小明) và Tiểu Hồng (小红) đang nói chuyện về kế hoạch đi chơi vào cuối tuần này tại văn phòng.',
  level: 1,
  topic: 'Cuối tuần',
  lines: [
    { speaker: '小红', hanzi: '小明，这个周末你有什么打算？', pinyin: 'Xiǎomíng, zhège zhōumò nǐ yǒu shénme dǎsuàn?', meaning: 'Tiểu Minh, cuối tuần này bạn có dự định gì không?' },
    { speaker: '小明', hanzi: '我本来想在家休息，看看电影。', pinyin: 'Wǒ běnlái xiǎng zài jiā xiūxi, kànkan diànyǐng.', meaning: 'Vốn dĩ tôi định ở nhà nghỉ ngơi và xem phim.' },
    { speaker: '小红', hanzi: '市中心新开了一家咖啡馆，星期六我们一起去吧！', pinyin: 'Shìzhōngxīn xīn kāi le yì jiā kāfēiguǎn, xīngqīliù wǒmen yìqǐ qù ba!', meaning: 'Trung tâm thành phố mới mở một quán cà phê, thứ Bảy mình đi cùng nhau nhé!' },
    { speaker: '小明', hanzi: '好啊！那里的咖啡和蛋糕好吃吗？', pinyin: 'Hǎo a! Nàlǐ de kāfēi hé dàngāo hǎochī ma?', meaning: 'Được đấy! Cà phê và bánh ngọt ở đó có ngon không?' },
    { speaker: '小红', hanzi: '朋友说很不错，而且环境非常安静。', pinyin: 'Péngyou shuō hěn búcuò, érqiě huánjìng fēicháng ānjìng.', meaning: 'Bạn mình bảo rất ngon, hơn nữa không gian cực kỳ yên tĩnh.' },
    { speaker: '小明', hanzi: '那我们星期六上午十点在地铁站见面吧。', pinyin: 'Nà wǒmen xīngqīliù shàngwǔ shí diǎn zài dìtiězhàn jiànmiàn ba.', meaning: 'Vậy 10 giờ sáng thứ Bảy chúng mình gặp nhau ở ga tàu điện ngầm nhé.' },
    { speaker: '小红', hanzi: '太好了，星期六见！', pinyin: 'Tài hǎo le, xīngqīliù jiàn!', meaning: 'Tuyệt quá, hẹn gặp thứ Bảy nhé!' },
  ],
  dictationSentence: {
    hanzi: '那我们星期六上午十点在地铁站见面吧。',
    pinyin: 'Nà wǒmen xīngqīliù shàngwǔ shí diǎn zài dìtiězhàn jiànmiàn ba.',
    meaning: 'Vậy 10 giờ sáng thứ Bảy chúng mình gặp nhau ở ga tàu điện ngầm nhé.',
  },
  questions: [
    {
      question: 'Tiểu Minh vốn dự định làm gì vào cuối tuần trước khi nói chuyện với Tiểu Hồng?',
      options: ['Ở nhà nghỉ ngơi và xem phim', 'Đi du lịch xa', 'Làm thêm tại văn phòng', 'Đi mua sắm quần áo'],
      answerIndex: 0,
      explanation: 'Tiểu Minh nói “我本来想在家休息，看看电影” (Vốn dĩ định ở nhà nghỉ ngơi, xem phim).',
    },
    {
      question: 'Tiểu Hồng rủ Tiểu Minh đi đâu vào ngày thứ Bảy?',
      options: ['Đến công viên', 'Đến một quán cà phê mới ở trung tâm', 'Đến rạp chiếu phim', 'Đến siêu thị gần nhà'],
      answerIndex: 1,
      explanation: 'Tiểu Hồng rủ “市中心新开了一家咖啡馆，星期六我们一起去吧！” (Quán cà phê mới mở ở trung tâm).',
    },
    {
      question: 'Hai người hẹn gặp nhau lúc mấy giờ và ở đâu?',
      options: ['9 giờ sáng tại quán cà phê', '10 giờ sáng tại ga tàu điện ngầm', '2 giờ chiều tại văn phòng', '10 giờ tối tại trung tâm'],
      answerIndex: 1,
      explanation: 'Câu 6 nêu rõ “星期六上午十点在地铁站见面” (10 giờ sáng thứ Bảy tại ga tàu điện ngầm).',
    },
  ],
  blanks: [
    {
      sentenceWithBlank: '小明，这个周末你有什么 ____ ？',
      fullHanzi: '小明，这个周末你有什么打算？',
      fullPinyin: 'Xiǎomíng, zhège zhōumò nǐ yǒu shénme dǎsuàn?',
      meaning: 'Tiểu Minh, cuối tuần này bạn có dự định gì không?',
      answer: '打算',
      options: ['打算', '天气', '名字', '工作'],
    },
    {
      sentenceWithBlank: '我本来想在家 ____ ，看看电影。',
      fullHanzi: '我本来想在家休息，看看电影。',
      fullPinyin: 'Wǒ běnlái xiǎng zài jiā xiūxi, kànkan diànyǐng.',
      meaning: 'Vốn dĩ tôi định ở nhà nghỉ ngơi và xem phim.',
      answer: '休息',
      options: ['学习', '休息', '买菜', '吃饭'],
    },
    {
      sentenceWithBlank: '那我们星期六上午十点在 ____ 见面吧。',
      fullHanzi: '那我们星期六上午十点在地铁站见面吧。',
      fullPinyin: 'Nà wǒmen xīngqīliù shàngwǔ shí diǎn zài dìtiězhàn jiànmiàn ba.',
      meaning: 'Vậy 10 giờ sáng thứ Bảy chúng mình gặp nhau ở ga tàu điện ngầm nhé.',
      answer: '地铁站',
      options: ['飞机场', '火车站', '地铁站', '咖啡馆'],
    },
  ],
  words: [
    { hanzi: '打算', pinyin: 'dǎ suàn', meaning: 'dự định' },
    { hanzi: '休息', pinyin: 'xiū xi', meaning: 'nghỉ ngơi' },
    { hanzi: '咖啡馆', pinyin: 'kā fēi guǎn', meaning: 'quán cà phê' },
    { hanzi: '地铁站', pinyin: 'dì tiě zhàn', meaning: 'ga tàu điện ngầm' },
    { hanzi: '见面', pinyin: 'jiàn miàn', meaning: 'gặp mặt' },
  ],
};

const listeningTopics = [
  'Kế hoạch cuối tuần',
  'Quán ăn & Cà phê',
  'Du lịch & Hỏi đường',
  'Mua sắm & Giá cả',
  'Học tập & Trường học',
  'Công việc & Văn phòng',
  'Thời tiết & Sức khỏe',
];

const speedOptions = [
  { label: '0.7x', rate: 0.7 },
  { label: '1.0x', rate: 1.0 },
  { label: '1.15x', rate: 1.15 },
];

const letters = ['A', 'B', 'C', 'D'];
const levelLabel = (lv: number) => (lv <= 2 ? `Cơ bản (HSK ${lv})` : lv <= 4 ? `Trung cấp (HSK ${lv})` : `Nâng cao (HSK ${lv})`);

export function Listening({ config, configured, saved, save, onPractice, openSettings }: {
  config: AiConfig;
  configured: boolean;
  saved: Record<string, unknown>;
  save: (word: Word) => void;
  onPractice: () => void;
  openSettings: () => void;
}) {
  const [mode, setMode] = useState<'quiz' | 'dictation' | 'fill' | 'shadow'>('quiz');
  const [level, setLevel] = useState(config.hskLevel);
  const [topic, setTopic] = useState(listeningTopics[0]);
  const [customTopic, setCustomTopic] = useState('');
  const [showPicker, setShowPicker] = useState(false);

  const [lesson, setLesson] = useState<AiListeningLesson>(starterLesson);
  const [history, setHistory] = useState<AiListeningLesson[]>([]);
  const [showHistory, setShowHistory] = useState(false);

  // Playback state
  const [speedIdx, setSpeedIdx] = useState(1);
  const [loop, setLoop] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [synthesizingAudio, setSynthesizingAudio] = useState(false);
  const [activeLineIdx, setActiveLineIdx] = useState<number | null>(null);
  const [speechError, setSpeechError] = useState('');

  // Transcript & translation toggles
  const [showScript, setShowScript] = useState(false);
  const [showTranslate, setShowTranslate] = useState(false);

  // Generation state
  const [genBusy, setGenBusy] = useState(false);
  const [genError, setGenError] = useState('');

  // Quiz state
  const [answers, setAnswers] = useState<Record<number, number>>({});

  // Fill-in-the-blank state
  const [blankAnswers, setBlankAnswers] = useState<Record<number, string>>({});

  // Dictation state
  const [dictLineIdx, setDictLineIdx] = useState<number>(-1); // -1 = lesson.dictationSentence
  const [dictInput, setDictInput] = useState('');
  const [dictResult, setDictResult] = useState<DictationGrade>();
  const [dictBusy, setDictBusy] = useState(false);
  const [dictError, setDictError] = useState('');
  const [revealDict, setRevealDict] = useState(false);

  // Shadowing state
  const [shadowIdx, setShadowIdx] = useState(0);
  const [shadowEval, setShadowEval] = useState<PronunciationEval>();
  const [shadowBusy, setShadowBusy] = useState(false);
  const [shadowError, setShadowError] = useState('');

  const playTokenRef = useRef(0);
  const loopRef = useRef(loop);
  const speedRef = useRef(speedOptions[1].rate);
  const reqRef = useRef<AbortController | null>(null);

  useEffect(() => { loopRef.current = loop; }, [loop]);
  useEffect(() => { speedRef.current = speedOptions[speedIdx].rate; }, [speedIdx]);
  useEffect(() => { setLevel(config.hskLevel); }, [config.hskLevel]);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(LISTEN_HISTORY_KEY)
      .then(raw => {
        if (!active || !raw) return;
        const parsed = JSON.parse(raw) as AiListeningLesson[];
        if (Array.isArray(parsed)) setHistory(parsed);
      })
      .catch(() => undefined);
    return () => {
      active = false;
      playTokenRef.current++;
      stopAllSpeech();
      reqRef.current?.abort();
    };
  }, []);

  const stopPlayback = () => {
    playTokenRef.current++;
    stopAllSpeech();
    setPlaying(false);
    setSynthesizingAudio(false);
    setActiveLineIdx(null);
  };

  const playNaturalDialogueLoop = (url: string, token: number) => {
    if (token !== playTokenRef.current) return;
    setPlaying(true);
    setActiveLineIdx(null);
    playAudioUrl(url, speedRef.current, {
      onDone: () => {
        if (token !== playTokenRef.current) return;
        if (loopRef.current) {
          setTimeout(() => playNaturalDialogueLoop(url, token), 450);
          return;
        }
        setPlaying(false);
      },
      onError: () => {
        if (token !== playTokenRef.current) return;
        setPlaying(false);
        setSpeechError('Không phát được tệp âm thanh giọng thật. Vui lòng thử bấm nghe lại.');
      },
    });
  };

  const togglePlayAll = async () => {
    if (playing || synthesizingAudio) {
      stopPlayback();
      return;
    }
    if (!lesson.lines.length) return;
    setSpeechError('');
    const token = ++playTokenRef.current;

    if (!isNaturalVoiceReady()) {
      setSpeechError('Chưa kết nối Google AI Studio. Hãy nhập API Key trong mục Google AI Studio để nghe giọng thật AI.');
      return;
    }

    setSynthesizingAudio(true);
    try {
      const femaleVoice = ['Aoede', 'Kore', 'Leda'].includes(config.voiceName) ? config.voiceName : 'Aoede';
      const maleVoice = ['Puck', 'Charon', 'Fenrir'].includes(config.voiceName) ? config.voiceName : 'Puck';
      const url = await synthesizeDialogueSpeech(lesson.lines, femaleVoice, maleVoice);
      if (token !== playTokenRef.current) return;
      setSynthesizingAudio(false);
      playNaturalDialogueLoop(url, token);
    } catch (err) {
      if (token !== playTokenRef.current) return;
      setSynthesizingAudio(false);
      setSpeechError(err instanceof Error ? err.message : 'Hết token AI, vui lòng đợi khoảng 1 phút nữa để hồi lại.');
    }
  };

  const playSingleLine = (text: string, lineIndex?: number) => {
    stopPlayback();
    setSpeechError('');
    const token = ++playTokenRef.current;
    if (lineIndex !== undefined) setActiveLineIdx(lineIndex);
    const firstSpeaker = lesson.lines[0]?.speaker;
    const lineSpeaker = lineIndex !== undefined ? lesson.lines[lineIndex]?.speaker : undefined;
    const femaleVoice = ['Aoede', 'Kore', 'Leda'].includes(config.voiceName) ? config.voiceName : 'Aoede';
    const maleVoice = ['Puck', 'Charon', 'Fenrir'].includes(config.voiceName) ? config.voiceName : 'Puck';
    const voiceName = lineSpeaker ? (lineSpeaker === firstSpeaker ? femaleVoice : maleVoice) : config.voiceName;
    void playSpeech(
      text,
      speedRef.current,
      msg => {
        if (token === playTokenRef.current) {
          setSpeechError(msg);
          setActiveLineIdx(null);
        }
      },
      {
        voiceName,
        onDone: () => {
          if (token === playTokenRef.current) setActiveLineIdx(null);
        },
      },
    );
  };

  const loadLesson = (next: AiListeningLesson) => {
    stopPlayback();
    setLesson(next);
    setAnswers({});
    setBlankAnswers({});
    setShowScript(false);
    setShowTranslate(false);
    setDictLineIdx(-1);
    setDictInput('');
    setDictResult(undefined);
    setDictError('');
    setRevealDict(false);
    setShadowIdx(0);
    setShadowEval(undefined);
    setShadowError('');
    setShowHistory(false);
  };

  const saveToHistory = (item: AiListeningLesson) => {
    const next = [item, ...history.filter(h => h.id !== item.id && h.title !== item.title)].slice(0, 15);
    setHistory(next);
    void AsyncStorage.setItem(LISTEN_HISTORY_KEY, JSON.stringify(next)).catch(() => undefined);
  };

  const handleGenerate = async (randomTopic = false) => {
    if (genBusy) return;
    if (!configured) {
      setGenError('Chưa gắn Google AI Studio API Key. Bấm biểu tượng bánh răng góc trên phải để cài đặt.');
      return;
    }
    stopPlayback();
    reqRef.current?.abort();
    const ctrl = new AbortController();
    reqRef.current = ctrl;
    setGenBusy(true);
    setGenError('');
    try {
      const chosenTopic = customTopic.trim()
        || (randomTopic ? listeningTopics[Math.floor(Math.random() * listeningTopics.length)] : topic);
      const generated = await generateListeningLesson({ config, level, topic: chosenTopic, signal: ctrl.signal });
      if (ctrl.signal.aborted) return;
      loadLesson(generated);
      saveToHistory(generated);
      onPractice();
    } catch (err) {
      if (!ctrl.signal.aborted) {
        setGenError(err instanceof Error ? err.message : 'Chưa tạo được bài nghe AI.');
      }
    } finally {
      if (!ctrl.signal.aborted) setGenBusy(false);
    }
  };

  const dictTarget = dictLineIdx >= 0 && lesson.lines[dictLineIdx]
    ? lesson.lines[dictLineIdx]
    : lesson.dictationSentence;

  const handleCheckDictation = async () => {
    if (!dictInput.trim() || !configured) return;
    setDictBusy(true);
    setDictError('');
    try {
      const res = await gradeDictation({
        config,
        expectedHanzi: dictTarget.hanzi,
        expectedPinyin: dictTarget.pinyin,
        userInput: dictInput.trim(),
      });
      setDictResult(res);
      onPractice();
    } catch (err) {
      setDictError(err instanceof Error ? err.message : 'Chưa chấm được bài chép chính tả.');
    } finally {
      setDictBusy(false);
    }
  };

  const handleShadowEval = async (uri: string) => {
    const line = lesson.lines[shadowIdx];
    if (!line) return;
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
      setShadowError(err instanceof Error ? err.message : 'Chưa chấm được phát âm shadowing.');
    } finally {
      setShadowBusy(false);
    }
  };

  const answeredCount = Object.keys(answers).length;
  const correctCount = lesson.questions.reduce((sum, q, i) => sum + (answers[i] === q.answerIndex ? 1 : 0), 0);

  return <View style={{ gap: 13 }}>
    {/* Header Bar matching screenshot */}
    <View style={[ui.card, { padding: 14, gap: 12 }]}>
      <View style={[ui.between, { flexWrap: 'wrap', gap: 10 }]}>
        <View style={[ui.row, { gap: 10, flex: 1, minWidth: 210 }]}>
          <View style={styles.headerIcon}>
            <Icon name="headset" size={20} color="#4f46e5" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[ui.h3, { fontSize: 18 }]}>Luyện Nghe AI</Text>
            <Text style={ui.small}>Nghe hiểu, chép chính tả & điền từ tiếng Trung</Text>
          </View>
        </View>
        <View style={[ui.row, { gap: 7, flexWrap: 'wrap' }]}>
          <Pressable
            accessibilityRole="button"
            disabled={genBusy}
            onPress={() => void handleGenerate(true)}
            style={[styles.topPill, { backgroundColor: '#eef4ff', opacity: genBusy ? 0.6 : 1 }]}
          >
            <Text style={[styles.topPillText, { color: '#2563eb' }]}>+ Mới</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => setShowHistory(v => !v)}
            style={[styles.topPill, { backgroundColor: showHistory ? '#e0e7ff' : '#f3f4f6' }]}
          >
            <Text style={[styles.topPillText, { color: showHistory ? '#3730a3' : c.ink }]}>Lịch sử ({history.length})</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Cài đặt Google AI Studio" onPress={openSettings} style={styles.gearBtn}>
            <Icon name="settings-outline" size={19} color={c.ink} />
          </Pressable>
        </View>
      </View>

      {/* Row 1: Language badge + Level / Topic selector */}
      <View style={[ui.row, { gap: 10, flexWrap: 'wrap' }]}>
        <View style={[styles.ctrlPill, { backgroundColor: '#4f46e5' }]}>
          <Text style={[styles.ctrlPillText, { color: '#ffffff' }]}>Tiếng Trung</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={() => setShowPicker(v => !v)}
          style={[styles.ctrlPill, { backgroundColor: '#f3f4f6', borderWidth: 1, borderColor: c.line, flex: 1, justifyContent: 'space-between', minWidth: 180 }]}
        >
          <Text style={[styles.ctrlPillText, { color: c.ink }]} numberOfLines={1}>
            {levelLabel(level)} · {customTopic.trim() || topic}
          </Text>
          <Icon name={showPicker ? 'chevron-up' : 'chevron-down'} size={15} color={c.muted} />
        </Pressable>
      </View>

      {showPicker && (
        <View style={{ gap: 10, paddingTop: 4 }}>
          <Text style={ui.small}>Chọn trình độ HSK:</Text>
          <View style={ui.wrap}>
            {[1, 2, 3, 4, 5, 6].map(lv => (
              <Chip key={lv} label={`HSK ${lv}`} compact active={level === lv} onPress={() => setLevel(lv)} />
            ))}
          </View>
          <Text style={ui.small}>Chọn chủ đề đoạn hội thoại AI sẽ tạo:</Text>
          <View style={ui.wrap}>
            {listeningTopics.map(item => (
              <Chip
                key={item}
                label={item}
                compact
                active={!customTopic.trim() && topic === item}
                onPress={() => { setTopic(item); setCustomTopic(''); }}
              />
            ))}
          </View>
          <TextInput
            accessibilityLabel="Chủ đề bài nghe tự chọn"
            style={ui.input}
            placeholder="Hoặc nhập chủ đề bất kỳ (ví dụ: Đặt vé máy bay, Gọi trà sữa…)"
            placeholderTextColor={c.faint}
            value={customTopic}
            onChangeText={setCustomTopic}
            maxLength={80}
          />
        </View>
      )}

      {/* Row 2: Mode Tabs matching screenshot */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8 }}>
        <Pressable
          accessibilityRole="button"
          onPress={() => setMode('quiz')}
          style={[styles.modePill, mode === 'quiz' && styles.modePillActive]}
        >
          <Icon name="headset-outline" size={14} color={mode === 'quiz' ? '#fff' : '#374151'} />
          <Text style={[styles.modePillText, mode === 'quiz' && { color: '#fff' }]}>Nghe hiểu</Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={() => setMode('dictation')}
          style={[styles.modePill, mode === 'dictation' && styles.modePillActive]}
        >
          <Icon name="keypad-outline" size={14} color={mode === 'dictation' ? '#fff' : '#374151'} />
          <Text style={[styles.modePillText, mode === 'dictation' && { color: '#fff' }]}>Chép chính tả</Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={() => setMode('fill')}
          style={[styles.modePill, mode === 'fill' && styles.modePillActive]}
        >
          <Icon name="extension-puzzle-outline" size={14} color={mode === 'fill' ? '#fff' : '#15803d'} />
          <Text style={[styles.modePillText, mode === 'fill' && { color: '#fff' }]}>Nghe điền từ</Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={() => setMode('shadow')}
          style={[styles.modePill, mode === 'shadow' && styles.modePillActive]}
        >
          <Icon name="mic-outline" size={14} color={mode === 'shadow' ? '#fff' : '#6d28d9'} />
          <Text style={[styles.modePillText, mode === 'shadow' && { color: '#fff' }]}>Shadowing</Text>
        </Pressable>
      </ScrollView>
    </View>

    <AiSetupBanner configured={configured} openSettings={openSettings} />

    {/* History Drawer */}
    {showHistory && (
      <View style={[ui.card, { gap: 10 }]}>
        <View style={ui.between}>
          <Text style={ui.h3}>Đề nghe AI đã tạo</Text>
          <Button title="Đóng" variant="plain" onPress={() => setShowHistory(false)} />
        </View>
        {history.length === 0 ? (
          <Text style={ui.body}>Chưa có bài nghe AI nào được lưu. Bấm “Tạo đề AI” để Gemini sinh bài nghe mới nhé!</Text>
        ) : (
          history.map((item, idx) => (
            <View key={item.id ?? idx} style={[ui.between, { padding: 11, borderRadius: 12, backgroundColor: c.pale }]}>
              <Pressable accessibilityRole="button" style={{ flex: 1, gap: 2 }} onPress={() => loadLesson(item)}>
                <Text style={[ui.text, { fontWeight: '700' }]}>{item.title} · HSK {item.level}</Text>
                <Text style={ui.small}>{item.lines.length} câu hội thoại · {item.questions.length} câu hỏi</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Xóa bài nghe"
                onPress={() => {
                  const next = history.filter(h => h !== item);
                  setHistory(next);
                  void AsyncStorage.setItem(LISTEN_HISTORY_KEY, JSON.stringify(next)).catch(() => undefined);
                }}
                style={{ padding: 6 }}
              >
                <Icon name="trash-outline" size={18} color={c.red} />
              </Pressable>
            </View>
          ))
        )}
      </View>
    )}

    {/* Lesson Title & Tạo đề AI Banner Card */}
    <View style={[ui.card, ui.between, { padding: 15, flexWrap: 'wrap', gap: 10 }]}>
      <View style={{ flex: 1, minWidth: 180, gap: 3 }}>
        <View style={[ui.row, { gap: 7 }]}>
          <Icon name="headset-outline" size={18} color={c.ink} />
          <Text style={[ui.h3, { fontSize: 17, flexShrink: 1 }]}>{lesson.title}</Text>
        </View>
        <Text style={ui.small}>
          HSK {lesson.level} · {lesson.lines.length} câu hội thoại · {lesson.questions.length} câu hỏi trắc nghiệm
        </Text>
      </View>
      <Pressable
        accessibilityRole="button"
        disabled={genBusy}
        onPress={() => void handleGenerate(false)}
        style={({ pressed }) => [
          styles.generateBtn,
          genBusy && { opacity: 0.65 },
          pressed && { opacity: 0.85 },
        ]}
      >
        {genBusy ? (
          <ActivityIndicator size="small" color="#ffffff" />
        ) : (
          <Icon name="sparkles" size={15} color="#fde047" />
        )}
        <Text style={styles.generateBtnText}>{genBusy ? 'AI đang tạo đề…' : 'Tạo đề AI'}</Text>
      </Pressable>
    </View>

    {Boolean(genError) && <Text style={[ui.body, { color: c.red }]}>{genError}</Text>}

    {/* Audio Player, Context, Speed, Loop & Transcript Card */}
    <View style={[ui.card, { padding: 15, gap: 13 }]}>
      <View style={styles.contextBox}>
        <Text style={styles.contextText}>
          <Text style={{ fontWeight: '800', color: '#3730a3' }}>Bối cảnh: </Text>
          {lesson.context}
        </Text>
      </View>

      <View style={[ui.row, { gap: 12, flexWrap: 'wrap' }]}>
        <Pressable
          accessibilityRole="button"
          onPress={() => void togglePlayAll()}
          style={({ pressed }) => [
            styles.playAllBtn,
            playing && styles.playAllBtnStop,
            synthesizingAudio && { opacity: 0.75 },
            pressed && { opacity: 0.85 },
          ]}
        >
          {synthesizingAudio
            ? <ActivityIndicator size="small" color="#ffffff" />
            : <Icon name={playing ? 'stop' : 'play'} size={17} color="#ffffff" />}
          <Text style={styles.playAllText}>
            {synthesizingAudio ? 'Đang tạo giọng thật…' : playing ? 'Dừng phát' : 'Nghe toàn bài'}
          </Text>
        </Pressable>
        <Text style={[ui.body, { fontWeight: '600' }]}>
          {synthesizingAudio
            ? 'Gemini đang tạo hội thoại 2 giọng tự nhiên…'
            : playing && activeLineIdx !== null
              ? `Đang phát câu ${activeLineIdx + 1}/${lesson.lines.length} · ${lesson.lines[activeLineIdx]?.speaker ?? ''}`
              : playing
                ? `Đang phát giọng thật 2 vai · ${speedOptions[speedIdx].label}`
                : `${isNaturalVoiceReady() ? 'Giọng thật AI 2 vai' : 'Sẵn sàng'} · ${lesson.lines.length} câu`}
        </Text>
      </View>

      {/* Speed & Loop row */}
      <View style={[ui.wrap, { gap: 7 }]}>
        <Text style={[ui.small, { fontWeight: '700' }]}>Tốc độ:</Text>
        {speedOptions.map((item, idx) => {
          const active = speedIdx === idx;
          return <Pressable
            key={item.label}
            accessibilityRole="button"
            onPress={() => setSpeedIdx(idx)}
            style={[styles.speedPill, active && styles.speedPillActive]}
          >
            <Text style={[styles.speedPillText, active && { color: '#ffffff' }]}>{item.label}</Text>
          </Pressable>;
        })}
        <Pressable
          accessibilityRole="button"
          onPress={() => setLoop(v => !v)}
          style={[styles.speedPill, loop && { backgroundColor: '#fef3c7', borderColor: '#f59e0b' }]}
        >
          <Icon name="repeat" size={14} color={loop ? '#b45309' : '#4b5563'} />
          <Text style={[styles.speedPillText, loop && { color: '#b45309' }]}>Lặp</Text>
        </Pressable>
      </View>

      {/* Xem lời thoại & Xem dịch pills */}
      <View style={ui.wrap}>
        <Pressable
          accessibilityRole="button"
          onPress={() => setShowScript(v => !v)}
          style={[styles.scriptPill, showScript && { backgroundColor: '#fef08a', borderColor: '#eab308' }]}
        >
          <Icon name="document-text-outline" size={15} color="#854d0e" />
          <Text style={[styles.scriptPillText, { color: '#854d0e' }]}>
            {showScript ? 'Ẩn lời thoại' : 'Xem lời thoại'}
          </Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={() => {
            setShowTranslate(v => {
              const next = !v;
              if (next && !showScript) setShowScript(true);
              return next;
            });
          }}
          style={[styles.translatePill, showTranslate && { backgroundColor: '#bbf7d0', borderColor: '#22c55e' }]}
        >
          <Icon name="language-outline" size={15} color="#166534" />
          <Text style={[styles.scriptPillText, { color: '#166534' }]}>
            {showTranslate ? 'Ẩn dịch' : 'Xem dịch'}
          </Text>
        </Pressable>
      </View>

      {Boolean(speechError) && (
        <View style={[styles.explainBox, { backgroundColor: '#fef2f2', borderColor: '#fecaca' }]}>
          <Text accessibilityLiveRegion="polite" style={[ui.small, { color: c.red, fontWeight: '700' }]}>
            {speechError}
          </Text>
        </View>
      )}

      {/* Expandable Dialogue Transcript */}
      {showScript && (
        <View style={{ gap: 8, paddingTop: 4 }}>
          {lesson.lines.map((line, idx) => {
            const isSpeaking = activeLineIdx === idx;
            return <Pressable
              key={idx}
              accessibilityRole="button"
              onPress={() => playSingleLine(line.hanzi, idx)}
              style={[
                styles.transcriptRow,
                isSpeaking && { backgroundColor: '#eef2ff', borderColor: '#818cf8' },
              ]}
            >
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[ui.label, { color: isSpeaking ? '#4f46e5' : c.green }]}>
                  {line.speaker} · CÂU {idx + 1}
                </Text>
                <Text style={[ui.text, { fontSize: 16, fontWeight: '600' }]}>{line.hanzi}</Text>
                <Text style={[ui.small, { color: c.green }]}>{line.pinyin}</Text>
                {showTranslate && <Text style={ui.small}>{line.meaning}</Text>}
              </View>
              <View style={[styles.miniPlayBtn, isSpeaking && { backgroundColor: '#4f46e5' }]}>
                <Icon name="volume-medium-outline" size={16} color={isSpeaking ? '#ffffff' : '#4f46e5'} />
              </View>
            </Pressable>;
          })}
        </View>
      )}
    </View>

    {/* MODE 1: NGHE HIỂU (Multiple-choice A/B/C/D cards matching screenshot) */}
    {mode === 'quiz' && <>
      {lesson.questions.map((q, qIdx) => {
        const picked = answers[qIdx];
        const isCorrect = picked === q.answerIndex;
        return <View key={qIdx} style={[ui.card, { padding: 16, gap: 11 }]}>
          <Text style={[ui.h3, { fontSize: 16, lineHeight: 23 }]}>
            Câu {qIdx + 1}: {q.question}
          </Text>
          <View style={{ gap: 9 }}>
            {q.options.map((opt, optIdx) => {
              const selected = picked === optIdx;
              const answered = picked !== undefined;
              const rightOpt = optIdx === q.answerIndex;
              let bg = '#ffffff';
              let border = '#e5e7eb';
              let textColor = c.ink;
              if (answered) {
                if (rightOpt) {
                  bg = '#ecfdf5';
                  border = '#10b981';
                  textColor = '#065f46';
                } else if (selected && !rightOpt) {
                  bg = '#fef2f2';
                  border = '#ef4444';
                  textColor = '#991b1b';
                }
              }
              return <Pressable
                key={optIdx}
                accessibilityRole="button"
                disabled={answered}
                onPress={() => {
                  setAnswers(prev => ({ ...prev, [qIdx]: optIdx }));
                  onPractice();
                }}
                style={({ pressed }) => [
                  styles.optionBtn,
                  { backgroundColor: bg, borderColor: border },
                  !answered && pressed && { backgroundColor: '#f8fafc' },
                ]}
              >
                <Text style={[ui.text, { color: textColor, fontWeight: selected || (answered && rightOpt) ? '700' : '500', flex: 1 }]}>
                  {letters[optIdx] ?? `${optIdx + 1}`}. {opt}
                </Text>
                {answered && rightOpt && <Icon name="checkmark-circle" size={18} color="#10b981" />}
                {answered && selected && !rightOpt && <Icon name="close-circle" size={18} color="#ef4444" />}
              </Pressable>;
            })}
          </View>
          {picked !== undefined && (
            <View style={[styles.explainBox, { backgroundColor: isCorrect ? '#ecfdf5' : '#fffbeb', borderColor: isCorrect ? '#a7f3d0' : '#fde68a' }]}>
              <Text style={[ui.small, { color: isCorrect ? '#065f46' : '#92400e', lineHeight: 19 }]}>
                <Text style={{ fontWeight: '800' }}>{isCorrect ? 'Chính xác! ' : `Đáp án đúng: ${letters[q.answerIndex]}. `}</Text>
                {q.explanation}
              </Text>
            </View>
          )}
        </View>;
      })}

      {lesson.questions.length > 0 && answeredCount === lesson.questions.length && (
        <Notice>
          <View style={ui.between}>
            <View style={{ flex: 1 }}>
              <Text style={ui.h3}>Hoàn thành bài nghe: {correctCount}/{lesson.questions.length} câu đúng</Text>
              <Text style={ui.small}>Bạn có thể bấm “Xem lời thoại” để kiểm tra lại hoặc tạo đề AI mới.</Text>
            </View>
            <Button title="Tạo đề mới" icon="sparkles-outline" disabled={genBusy} onPress={() => void handleGenerate(true)} />
          </View>
        </Notice>
      )}
    </>}

    {/* MODE 2: CHÉP CHÍNH TẢ */}
    {mode === 'dictation' && (
      <View style={[ui.card, { gap: 13 }]}>
        <Text style={ui.h3}>Nghe chép chính tả (AI chấm điểm)</Text>
        <Text style={ui.small}>Chọn câu muốn chép, bấm nghe rồi gõ lại bằng chữ Hán hoặc Pinyin:</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 7 }}>
          <Chip
            label="Câu trọng tâm"
            compact
            active={dictLineIdx === -1}
            onPress={() => { setDictLineIdx(-1); setDictInput(''); setDictResult(undefined); setRevealDict(false); }}
          />
          {lesson.lines.map((_, idx) => (
            <Chip
              key={idx}
              label={`Câu ${idx + 1}`}
              compact
              active={dictLineIdx === idx}
              onPress={() => { setDictLineIdx(idx); setDictInput(''); setDictResult(undefined); setRevealDict(false); }}
            />
          ))}
        </ScrollView>

        <View style={ui.wrap}>
          <Button
            title={`Nghe câu này (${speedOptions[speedIdx].label})`}
            icon="volume-high-outline"
            variant="secondary"
            onPress={() => playSingleLine(dictTarget.hanzi)}
          />
          <Button
            title={revealDict ? 'Ẩn đáp án' : 'Xem đáp án'}
            icon={revealDict ? 'eye-off-outline' : 'eye-outline'}
            variant="plain"
            onPress={() => setRevealDict(v => !v)}
          />
        </View>

        {revealDict && (
          <Notice>
            <Text style={ui.h3}>{dictTarget.hanzi}</Text>
            <Text style={[ui.body, { color: c.green }]}>{dictTarget.pinyin}</Text>
            <Text style={ui.small}>{dictTarget.meaning}</Text>
          </Notice>
        )}

        <TextInput
          accessibilityLabel="Nhập lại câu tiếng Trung bạn nghe được"
          style={ui.input}
          placeholder="Gõ chữ Hán hoặc Pinyin câu bạn vừa nghe…"
          placeholderTextColor={c.faint}
          value={dictInput}
          onChangeText={setDictInput}
          editable={!dictBusy}
          maxLength={300}
        />
        <Button
          title={dictBusy ? 'Gemini đang chấm chính tả…' : 'Gửi AI chấm chính tả'}
          icon="checkmark-done-outline"
          disabled={dictBusy || !dictInput.trim() || !configured}
          onPress={() => void handleCheckDictation()}
        />
        {Boolean(dictError) && <Text style={[ui.body, { color: c.red }]}>{dictError}</Text>}
        {dictResult && (
          <Notice>
            <Text style={[ui.h3, { color: dictResult.score >= 75 ? c.green : c.orange }]}>
              Điểm chép chính tả: {dictResult.score}/100
            </Text>
            <Text style={ui.text}>Câu gốc: {dictTarget.hanzi} ({dictTarget.pinyin})</Text>
            <Text style={ui.small}>Nghĩa: {dictTarget.meaning}</Text>
            <Text style={ui.body}>{dictResult.feedback}</Text>
            {Boolean(dictResult.tip) && <Text style={[ui.small, { color: c.deep }]}>Mẹo nhớ: {dictResult.tip}</Text>}
          </Notice>
        )}
      </View>
    )}

    {/* MODE 3: NGHE ĐIỀN TỪ */}
    {mode === 'fill' && (
      <View style={{ gap: 12 }}>
        {lesson.blanks.length === 0 ? (
          <Notice>
            <Text style={ui.body}>Đề này chưa có câu điền từ. Hãy bấm “Tạo đề AI” để Gemini tạo bộ câu hỏi nghe điền từ mới nhé!</Text>
          </Notice>
        ) : (
          lesson.blanks.map((item, idx) => {
            const picked = blankAnswers[idx];
            const ok = picked === item.answer;
            return <View key={idx} style={[ui.card, { gap: 11 }]}>
              <View style={ui.between}>
                <Text style={ui.label}>CÂU ĐIỀN TỪ {idx + 1}/{lesson.blanks.length}</Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => playSingleLine(item.fullHanzi)}
                  style={[styles.topPill, { backgroundColor: '#e8f1ff', flexDirection: 'row', gap: 5 }]}
                >
                  <Icon name="volume-medium-outline" size={15} color="#1d4ed8" />
                  <Text style={[styles.topPillText, { color: '#1d4ed8' }]}>Nghe câu</Text>
                </Pressable>
              </View>
              <Text style={[ui.h3, { fontSize: 19, lineHeight: 28 }]}>
                {picked ? item.fullHanzi : item.sentenceWithBlank}
              </Text>
              <View style={ui.wrap}>
                {item.options.map(opt => {
                  const selected = picked === opt;
                  const right = opt === item.answer;
                  return <Pressable
                    key={opt}
                    accessibilityRole="button"
                    disabled={Boolean(picked)}
                    onPress={() => {
                      setBlankAnswers(prev => ({ ...prev, [idx]: opt }));
                      onPractice();
                    }}
                    style={[
                      styles.blankChip,
                      picked && right && { backgroundColor: '#ecfdf5', borderColor: '#10b981' },
                      picked && selected && !right && { backgroundColor: '#fef2f2', borderColor: '#ef4444' },
                    ]}
                  >
                    <Text style={[ui.text, { fontWeight: '700' }]}>{opt}</Text>
                  </Pressable>;
                })}
              </View>
              {Boolean(picked) && (
                <Text style={[ui.small, { color: ok ? c.green : c.red }]}>
                  {ok ? 'Chính xác! ' : `Đáp án đúng: ${item.answer}. `}
                  {item.fullPinyin} · {item.meaning}
                </Text>
              )}
            </View>;
          })
        )}
      </View>
    )}

    {/* MODE 4: SHADOWING */}
    {mode === 'shadow' && lesson.lines.length > 0 && (
      <View style={[ui.card, { gap: 12 }]}>
        <Text style={ui.h3}>Luyện nhại theo (Shadowing + AI chấm thanh điệu)</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 7 }}>
          {lesson.lines.map((_, idx) => (
            <Chip
              key={idx}
              label={`Câu ${idx + 1}`}
              compact
              active={shadowIdx === idx}
              onPress={() => { setShadowIdx(idx); setShadowEval(undefined); setShadowError(''); }}
            />
          ))}
        </ScrollView>
        {lesson.lines[shadowIdx] && (
          <Notice>
            <View style={ui.between}>
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={ui.label}>{lesson.lines[shadowIdx].speaker}</Text>
                <Text style={[ui.h3, { fontSize: 18 }]}>{lesson.lines[shadowIdx].hanzi}</Text>
                <Text style={[ui.body, { color: c.green }]}>{lesson.lines[shadowIdx].pinyin}</Text>
                <Text style={ui.small}>{lesson.lines[shadowIdx].meaning}</Text>
              </View>
              <Pressable
                accessibilityRole="button"
                onPress={() => playSingleLine(lesson.lines[shadowIdx].hanzi)}
                style={styles.miniPlayBtn}
              >
                <Icon name="volume-medium-outline" size={18} color="#4f46e5" />
              </Pressable>
            </View>
          </Notice>
        )}
        <Recording
          key={`${lesson.title}:${shadowIdx}`}
          onPractice={onPractice}
          send={configured ? handleShadowEval : undefined}
          sendLabel={shadowBusy ? 'Gemini đang chấm…' : 'Gửi AI chấm shadowing'}
        />
        {Boolean(shadowError) && <Text style={[ui.body, { color: c.red }]}>{shadowError}</Text>}
        {shadowEval && (
          <Notice>
            <Text style={[ui.h3, { color: shadowEval.score >= 75 ? c.green : c.orange }]}>
              Điểm Shadowing: {shadowEval.score}/100
            </Text>
            {Boolean(shadowEval.heardHanzi) && (
              <Text style={ui.text}>AI nghe được: {shadowEval.heardHanzi} {shadowEval.heardPinyin ? `(${shadowEval.heardPinyin})` : ''}</Text>
            )}
            <Text style={ui.body}>{shadowEval.toneFeedback}</Text>
            {Boolean(shadowEval.tips) && <Text style={[ui.small, { color: c.deep }]}>Mẹo: {shadowEval.tips}</Text>}
          </Notice>
        )}
      </View>
    )}

    {/* Vocabulary from the dialogue */}
    {lesson.words.length > 0 && (
      <View style={[ui.card, { gap: 10 }]}>
        <Text style={ui.h3}>Từ vựng trong đoạn hội thoại</Text>
        <View style={ui.wrap}>
          {lesson.words.map(word => (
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

const styles = StyleSheet.create({
  headerIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#eef2ff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  topPill: {
    paddingHorizontal: 13,
    minHeight: 34,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topPillText: { fontSize: 13, fontWeight: '700' },
  gearBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#f3f4f6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctrlPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 13,
    minHeight: 36,
    borderRadius: 18,
  },
  ctrlPillText: { fontSize: 13, fontWeight: '700' },
  modePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    minHeight: 35,
    borderRadius: 18,
    backgroundColor: '#f3f4f6',
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },
  modePillActive: {
    backgroundColor: '#4f46e5',
    borderColor: '#4f46e5',
  },
  modePillText: { fontSize: 13, fontWeight: '700', color: '#374151' },
  generateBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: '#0284c7',
    paddingHorizontal: 16,
    minHeight: 40,
    borderRadius: 20,
  },
  generateBtnText: { color: '#ffffff', fontSize: 14, fontWeight: '800' },
  contextBox: {
    backgroundColor: '#f5f7ff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e0e7ff',
    paddingHorizontal: 13,
    paddingVertical: 10,
  },
  contextText: { fontSize: 13, lineHeight: 20, color: '#312e81' },
  playAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#8b7cf6',
    paddingHorizontal: 18,
    minHeight: 42,
    borderRadius: 14,
  },
  playAllBtnStop: {
    backgroundColor: '#dc2626',
  },
  playAllText: { color: '#ffffff', fontSize: 15, fontWeight: '800' },
  speedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    minHeight: 32,
    borderRadius: 16,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  speedPillActive: {
    backgroundColor: '#4f46e5',
    borderColor: '#4f46e5',
  },
  speedPillText: { fontSize: 13, fontWeight: '700', color: '#334155' },
  scriptPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    minHeight: 36,
    borderRadius: 14,
    backgroundColor: '#fef9c3',
    borderWidth: 1,
    borderColor: '#fde047',
  },
  translatePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    minHeight: 36,
    borderRadius: 14,
    backgroundColor: '#dcfce7',
    borderWidth: 1,
    borderColor: '#86efac',
  },
  scriptPillText: { fontSize: 13, fontWeight: '800' },
  transcriptRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  miniPlayBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#eef2ff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 15,
    paddingVertical: 13,
    borderRadius: 13,
    borderWidth: 1,
  },
  explainBox: {
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  blankChip: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#d1d5db',
  },
});
