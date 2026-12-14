import AsyncStorage from '@react-native-async-storage/async-storage';
import { AudioModule, RecordingPresets, setAudioModeAsync, useAudioRecorder, useAudioRecorderState } from 'expo-audio';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  AiConfig,
  evaluatePronunciation,
  evaluateSpeakingSession,
  PronunciationEval,
  runSpeakingTurn,
  SessionScorecard,
} from './ai';
import { AiSetupBanner } from './AiSettings';
import { lessons, Word } from './content';
import { Recording } from './Practice';
import { Button, c, Chip, Icon, Notice, playSpeech, Speaker, ui } from './ui';

const HISTORY_KEY = 'hanzi.speaking.history.v1';

type SuggestedReply = { hanzi: string; pinyin: string; meaning: string };
type Message = {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  pinyin?: string;
  meaning?: string;
  feedback?: string;
  pronunciationScore?: number;
  pronunciationFeedback?: string;
  exercise?: string;
  suggestedReply?: SuggestedReply;
  words?: Word[];
};

type SavedSession = {
  id: string;
  topic: string;
  level: number;
  updatedAt: string;
  messages: Message[];
};

type TopicPreset = {
  id: string;
  name: string;
  role: string;
  opener: {
    hanzi: string;
    pinyin: string;
    meaning: string;
    suggestedReply: SuggestedReply;
    word: Word;
  };
  offlineTurns: Array<{
    line: string;
    pinyin: string;
    meaning: string;
    answer: string;
    hint: string;
    word: Word;
  }>;
};

const topicPresets: TopicPreset[] = [
  {
    id: 'free',
    name: 'Giao tiếp tự do',
    role: 'Bạn trò chuyện bản xứ',
    opener: {
      hanzi: '你好！今天很高兴和你聊天。你现在感觉怎么样？',
      pinyin: 'Nǐ hǎo! Jīntiān hěn gāoxìng hé nǐ liáotiān. Nǐ xiànzài gǎnjué zěnmeyàng?',
      meaning: 'Xin chào! Hôm nay rất vui được trò chuyện với bạn. Bây giờ bạn cảm thấy thế nào?',
      suggestedReply: {
        hanzi: '你好！我今天很开心，你呢？',
        pinyin: 'Nǐ hǎo! Wǒ jīntiān hěn kāixīn, nǐ ne?',
        meaning: 'Xin chào! Hôm nay tôi rất vui, còn bạn?',
      },
      word: { hanzi: '聊天', pinyin: 'liáo tiān', meaning: 'trò chuyện' },
    },
    offlineTurns: [
      { line: '你好！你叫什么名字？', pinyin: 'Nǐ hǎo! Nǐ jiào shénme míngzi?', meaning: 'Xin chào! Bạn tên gì?', answer: '我叫小明', hint: 'Dùng mẫu 我叫 + tên của bạn.', word: { hanzi: '名字', pinyin: 'míng zi', meaning: 'tên' } },
      { line: '你喜欢做什么？', pinyin: 'Nǐ xǐhuan zuò shénme?', meaning: 'Bạn thích làm gì?', answer: '我喜欢看电影', hint: 'Dùng mẫu 我喜欢 + sở thích.', word: { hanzi: '喜欢', pinyin: 'xǐ huan', meaning: 'thích' } },
    ],
  },
  {
    id: 'cafe',
    name: 'Quán cà phê & Nhà hàng',
    role: 'Nhân viên quán',
    opener: {
      hanzi: '欢迎光临！请问您今天想喝点什么？',
      pinyin: 'Huānyíng guānglín! Qǐngwèn nín jīntiān xiǎng hē diǎn shénme?',
      meaning: 'Chào mừng quý khách! Xin hỏi hôm nay bạn muốn uống gì ạ?',
      suggestedReply: {
        hanzi: '你好，我想喝一杯热茶。',
        pinyin: 'Nǐ hǎo, wǒ xiǎng hē yì bēi rè chá.',
        meaning: 'Xin chào, tôi muốn uống một cốc trà nóng.',
      },
      word: { hanzi: '欢迎光临', pinyin: 'huān yíng guāng lín', meaning: 'chào mừng quý khách' },
    },
    offlineTurns: [
      { line: '你想喝什么？', pinyin: 'Nǐ xiǎng hē shénme?', meaning: 'Bạn muốn uống gì?', answer: '我想喝茶', hint: 'Dùng mẫu 我想喝 + đồ uống.', word: { hanzi: '喝茶', pinyin: 'hē chá', meaning: 'uống trà' } },
      { line: '你还想吃什么？', pinyin: 'Nǐ hái xiǎng chī shénme?', meaning: 'Bạn còn muốn ăn gì?', answer: '我想吃米饭', hint: 'Dùng mẫu 我想吃 + món ăn.', word: { hanzi: '米饭', pinyin: 'mǐ fàn', meaning: 'cơm' } },
    ],
  },
  {
    id: 'travel',
    name: 'Du lịch & Khách sạn',
    role: 'Nhân viên lễ tân / Hướng dẫn viên',
    opener: {
      hanzi: '您好！请问您要去哪儿？需要帮忙吗？',
      pinyin: 'Nín hǎo! Qǐngwèn nín yào qù nǎr? Xūyào bāngmáng ma?',
      meaning: 'Xin chào! Xin hỏi bạn muốn đi đâu? Có cần giúp đỡ không?',
      suggestedReply: {
        hanzi: '请问，去机场怎么走？',
        pinyin: 'Qǐngwèn, qù jīchǎng zěnme zǒu?',
        meaning: 'Xin hỏi, đi sân bay đi đường nào ạ?',
      },
      word: { hanzi: '帮忙', pinyin: 'bāng máng', meaning: 'giúp đỡ' },
    },
    offlineTurns: [
      { line: '请问，你要去哪儿？', pinyin: 'Qǐngwèn, nǐ yào qù nǎr?', meaning: 'Xin hỏi, bạn muốn đi đâu?', answer: '我要去机场', hint: 'Dùng mẫu 我要去 + địa điểm.', word: { hanzi: '机场', pinyin: 'jī chǎng', meaning: 'sân bay' } },
      { line: '你想坐地铁吗？', pinyin: 'Nǐ xiǎng zuò dìtiě ma?', meaning: 'Bạn có muốn đi tàu điện ngầm không?', answer: '我想坐地铁', hint: 'Dùng mẫu 我想坐 + phương tiện.', word: { hanzi: '地铁', pinyin: 'dì tiě', meaning: 'tàu điện ngầm' } },
    ],
  },
  {
    id: 'shop',
    name: 'Mua sắm & Mặc cả',
    role: 'Chủ cửa hàng',
    opener: {
      hanzi: '你好！随便看看，你想买什么？',
      pinyin: 'Nǐ hǎo! Suíbiàn kànkan, nǐ xiǎng mǎi shénme?',
      meaning: 'Xin chào! Cứ xem thoải mái nhé, bạn muốn mua gì?',
      suggestedReply: {
        hanzi: '我想买一本书，这本多少钱？',
        pinyin: 'Wǒ xiǎng mǎi yì běn shū, zhè běn duōshao qián?',
        meaning: 'Tôi muốn mua một cuốn sách, cuốn này bao nhiêu tiền?',
      },
      word: { hanzi: '随便', pinyin: 'suí biàn', meaning: 'tự nhiên, thoải mái' },
    },
    offlineTurns: [
      { line: '你好！你想买什么？', pinyin: 'Nǐ hǎo! Nǐ xiǎng mǎi shénme?', meaning: 'Xin chào! Bạn muốn mua gì?', answer: '我想买书', hint: 'Dùng mẫu 我想买 + món hàng.', word: { hanzi: '买书', pinyin: 'mǎi shū', meaning: 'mua sách' } },
      { line: '这本书很新。', pinyin: 'Zhè běn shū hěn xīn.', meaning: 'Cuốn sách này rất mới.', answer: '这本书多少钱', hint: 'Dùng 多少钱 để hỏi giá cuốn sách.', word: { hanzi: '多少钱', pinyin: 'duō shao qián', meaning: 'bao nhiêu tiền' } },
    ],
  },
  {
    id: 'work',
    name: 'Công việc & Học tập',
    role: 'Đồng nghiệp / Giáo viên',
    opener: {
      hanzi: '你好！你最近工作和学习忙不忙？',
      pinyin: 'Nǐ hǎo! Nǐ zuìjìn gōngzuò hé xuéxí máng bu máng?',
      meaning: 'Xin chào! Dạo này công việc và việc học của bạn có bận không?',
      suggestedReply: {
        hanzi: '最近有点忙，但是我每天都学汉语。',
        pinyin: 'Zuìjìn yǒudiǎn máng, dànshì wǒ měitiān dōu xué Hànyǔ.',
        meaning: 'Dạo này hơi bận, nhưng ngày nào tôi cũng học tiếng Trung.',
      },
      word: { hanzi: '最近', pinyin: 'zuì jìn', meaning: 'dạo này, gần đây' },
    },
    offlineTurns: [
      { line: '你每天学习汉语吗？', pinyin: 'Nǐ měitiān xuéxí Hànyǔ ma?', meaning: 'Bạn có học tiếng Trung mỗi ngày không?', answer: '我每天学习汉语', hint: 'Dùng mẫu 我每天学习汉语.', word: { hanzi: '每天', pinyin: 'měi tiān', meaning: 'mỗi ngày' } },
      { line: '你觉得汉语难吗？', pinyin: 'Nǐ juéde Hànyǔ nán ma?', meaning: 'Bạn thấy tiếng Trung có khó không?', answer: '我觉得很有意思', hint: 'Dùng mẫu 我觉得很有意思 (Tôi thấy rất thú vị).', word: { hanzi: '有意思', pinyin: 'yǒu yì si', meaning: 'thú vị' } },
    ],
  },
];

const levelLabel = (lv: number) => (lv <= 2 ? `Cơ bản · HSK ${lv}` : lv <= 4 ? `Trung cấp · HSK ${lv}` : `Nâng cao · HSK ${lv}`);
const clean = (text: string) => text.normalize('NFC').replace(/[\p{P}\s]/gu, '');
const uid = () => `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

function makeOpeningMessage(preset: TopicPreset, customTopic: string, live: boolean): Message {
  if (customTopic.trim() && live) {
    return {
      id: uid(),
      role: 'assistant',
      text: `你好！今天我们一起聊聊“${customTopic.trim()}”吧。你先说几句好吗？`,
      pinyin: 'Nǐ hǎo! Jīntiān wǒmen yìqǐ liáoliao zhège huàtí ba. Nǐ xiān shuō jǐ jù hǎo ma?',
      meaning: `Xin chào! Hôm nay mình cùng trò chuyện về "${customTopic.trim()}" nhé. Bạn nói trước vài câu được không?`,
      suggestedReply: {
        hanzi: '好的！我很想聊聊这个话题。',
        pinyin: 'Hǎo de! Wǒ hěn xiǎng liáoliao zhège huàtí.',
        meaning: 'Được thôi! Tôi rất muốn trò chuyện về chủ đề này.',
      },
      words: [{ hanzi: '话题', pinyin: 'huà tí', meaning: 'chủ đề' }],
    };
  }
  if (!live) {
    const first = preset.offlineTurns[0];
    return {
      id: uid(),
      role: 'assistant',
      text: first.line,
      pinyin: first.pinyin,
      meaning: first.meaning,
      suggestedReply: { hanzi: first.answer, pinyin: '', meaning: first.hint },
      words: [first.word],
    };
  }
  return {
    id: uid(),
    role: 'assistant',
    text: preset.opener.hanzi,
    pinyin: preset.opener.pinyin,
    meaning: preset.opener.meaning,
    suggestedReply: preset.opener.suggestedReply,
    words: [preset.opener.word],
  };
}

export function Chat({ config, configured, saved, save, onPractice, openSettings }: {
  config: AiConfig;
  configured: boolean;
  saved: Record<string, unknown>;
  save: (word: Word) => void;
  onPractice: () => void;
  openSettings: () => void;
}) {
  const [viewMode, setViewMode] = useState<'chat' | 'pronounce'>('chat');
  const [live, setLive] = useState(configured);
  const [topicIdx, setTopicIdx] = useState(0);
  const [customMode, setCustomMode] = useState(false);
  const [customTopic, setCustomTopic] = useState('');
  const [level, setLevel] = useState(config.hskLevel);
  const [showLevelPicker, setShowLevelPicker] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(true);

  const [sessionId, setSessionId] = useState(() => uid());
  const [messages, setMessages] = useState<Message[]>(() => [makeOpeningMessage(topicPresets[0], '', configured)]);
  const [offlinePos, setOfflinePos] = useState(0);
  const [reply, setReply] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [speechError, setSpeechError] = useState('');

  // Per-message inline toggles (Dịch / Pinyin / Gợi ý)
  const [shownMeanings, setShownMeanings] = useState<Record<string, boolean>>({});
  const [shownPinyins, setShownPinyins] = useState<Record<string, boolean>>({});
  const [shownHints, setShownHints] = useState<Record<string, boolean>>({});

  // History & Scorecard
  const [historyList, setHistoryList] = useState<SavedSession[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [scorecard, setScorecard] = useState<SessionScorecard>();
  const [scoring, setScoring] = useState(false);
  const [scoreError, setScoreError] = useState('');

  // Voice recording directly inside the bottom composer bar
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recState = useAudioRecorderState(recorder);
  const [recBusy, setRecBusy] = useState(false);
  const recTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const reqRef = useRef<AbortController | null>(null);
  const aliveRef = useRef(true);

  const activePreset = topicPresets[topicIdx] ?? topicPresets[0];
  const activeTopicName = customMode && customTopic.trim() ? customTopic.trim() : activePreset.name;

  useEffect(() => {
    aliveRef.current = true;
    AsyncStorage.getItem(HISTORY_KEY)
      .then(raw => {
        if (!aliveRef.current || !raw) return;
        const parsed = JSON.parse(raw) as SavedSession[];
        if (Array.isArray(parsed)) setHistoryList(parsed);
      })
      .catch(() => undefined);
    return () => {
      aliveRef.current = false;
      clearTimeout(recTimer.current);
      reqRef.current?.abort();
      void setAudioModeAsync({ allowsRecording: false }).catch(() => undefined);
    };
  }, []);

  useEffect(() => {
    setLevel(config.hskLevel);
  }, [config.hskLevel]);

  useEffect(() => {
    if (configured && !live && messages.length <= 1) {
      setLive(true);
      setMessages([makeOpeningMessage(activePreset, customMode ? customTopic : '', true)]);
    }
  }, [configured]);

  const persistHistory = (nextList: SavedSession[]) => {
    const trimmed = nextList.slice(0, 20);
    setHistoryList(trimmed);
    void AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(trimmed)).catch(() => undefined);
  };

  const saveCurrentToHistory = (msgs: Message[], topicName: string, lv: number, id: string) => {
    const hasUserTurn = msgs.some(m => m.role === 'user');
    if (!hasUserTurn) return;
    const entry: SavedSession = {
      id,
      topic: topicName,
      level: lv,
      updatedAt: new Date().toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' }),
      messages: msgs.slice(-30),
    };
    const next = [entry, ...historyList.filter(item => item.id !== id)];
    persistHistory(next);
  };

  const startFreshChat = (nextPreset = activePreset, nextCustom = customMode ? customTopic : '', nextLive = live) => {
    reqRef.current?.abort();
    reqRef.current = null;
    saveCurrentToHistory(messages, activeTopicName, level, sessionId);
    const nextId = uid();
    const opener = makeOpeningMessage(nextPreset, nextCustom, nextLive);
    setSessionId(nextId);
    setMessages([opener]);
    setOfflinePos(0);
    setReply('');
    setBusy(false);
    setError('');
    setScorecard(undefined);
    setScoreError('');
    setShowHistory(false);
    setShownMeanings({});
    setShownPinyins({});
    setShownHints({});
  };

  const speakLine = (text: string, rate = 0.92) => {
    setSpeechError('');
    void playSpeech(text, rate, msg => setSpeechError(msg));
  };

  const sendMessage = async (text: string, audioUri?: string) => {
    const cleanText = text.trim();
    if ((!cleanText && !audioUri) || reqRef.current) return;
    if (live && !configured) {
      setError('Chưa gắn Google AI Studio API Key. Bấm biểu tượng bánh răng góc trên phải để cài đặt, hoặc chuyển sang Hội thoại mẫu.');
      return;
    }

    const ctrl = new AbortController();
    reqRef.current = ctrl;
    setBusy(true);
    setError('');
    setScorecard(undefined);
    setScoreError('');

    try {
      if (!live) {
        const turn = activePreset.offlineTurns[offlinePos];
        if (!turn) return;
        const exact = clean(cleanText) === clean(turn.answer);
        const follow = activePreset.offlineTurns[offlinePos + 1];
        const userMsg: Message = { id: uid(), role: 'user', text: cleanText };
        const aiMsg: Message = {
          id: uid(),
          role: 'assistant',
          text: follow?.line ?? '说得好！今天聊得很开心，再见！',
          pinyin: follow?.pinyin ?? 'Shuō de hǎo! Jīntiān liáo de hěn kāixīn, zàijiàn!',
          meaning: follow?.meaning ?? 'Nói tốt lắm! Hôm nay trò chuyện rất vui, hẹn gặp lại!',
          words: follow ? [follow.word] : [],
          suggestedReply: follow ? { hanzi: follow.answer, pinyin: '', meaning: follow.hint } : undefined,
          feedback: exact ? 'Bạn đã dùng đúng mẫu câu rất tự nhiên!' : `Bạn có thể thử mẫu: ${turn.answer}。 (${turn.hint})`,
        };
        const nextMsgs = [...messages, userMsg, aiMsg];
        setMessages(nextMsgs);
        setOfflinePos(v => v + 1);
        setReply('');
        if (autoSpeak) speakLine(aiMsg.text, 0.92);
        saveCurrentToHistory(nextMsgs, activeTopicName, level, sessionId);
        onPractice();
      } else {
        const res = await runSpeakingTurn({
          config,
          topic: activeTopicName,
          role: activePreset.role,
          level,
          history: messages.map(m => ({ role: m.role, text: m.text })),
          text: cleanText || undefined,
          audioUri,
          signal: ctrl.signal,
        });
        if (ctrl.signal.aborted) return;

        const userMsg: Message = {
          id: uid(),
          role: 'user',
          text: res.transcript,
          pinyin: res.transcriptPinyin,
          pronunciationScore: audioUri ? res.pronunciationScore : undefined,
        };
        const combinedFeedback = [
          audioUri && res.pronunciationScore !== undefined ? `Phát âm & thanh điệu: ${res.pronunciationScore}/100.` : '',
          audioUri ? res.pronunciationFeedback : '',
          res.feedback,
        ].filter(Boolean).join(' ');

        const aiMsg: Message = {
          id: uid(),
          role: 'assistant',
          text: res.reply,
          pinyin: res.replyPinyin,
          meaning: res.meaning,
          feedback: combinedFeedback,
          exercise: res.exercise,
          suggestedReply: res.suggestedReply,
          words: res.words,
        };
        const nextMsgs = [...messages, userMsg, aiMsg];
        setMessages(nextMsgs);
        setReply('');
        if (autoSpeak) speakLine(aiMsg.text, 0.92);
        saveCurrentToHistory(nextMsgs, activeTopicName, level, sessionId);
        onPractice();
      }
    } catch (err) {
      if (!ctrl.signal.aborted) {
        setError(err instanceof Error ? err.message : 'Chưa nhận được phản hồi từ Gemini Tutor.');
      }
    } finally {
      if (!ctrl.signal.aborted) setBusy(false);
      reqRef.current = null;
    }
  };

  const stopRecordingAndSend = async (cancelOnly = false) => {
    clearTimeout(recTimer.current);
    setRecBusy(true);
    try {
      await recorder.stop();
      const recordedUri = recorder.uri;
      await setAudioModeAsync({ allowsRecording: false });
      if (!cancelOnly && recordedUri && aliveRef.current) {
        await sendMessage('', recordedUri);
      }
    } catch {
      if (aliveRef.current) setError('Không xử lý được bản thu âm. Vui lòng kiểm tra quyền micro.');
    } finally {
      if (aliveRef.current) setRecBusy(false);
    }
  };

  const toggleMic = async () => {
    if (recBusy || busy) return;
    if (!configured) {
      openSettings();
      return;
    }
    if (!live) {
      setError('Chọn Chế độ mẫu ở đầu màn hình để chuyển sang Gemini và dùng micro.');
      return;
    }
    if (recState.isRecording) {
      await stopRecordingAndSend(false);
      return;
    }
    setRecBusy(true);
    setError('');
    try {
      const permission = await AudioModule.requestRecordingPermissionsAsync();
      if (!aliveRef.current) return;
      if (!permission.granted) {
        setError('Bạn cần cấp quyền micro trên trình duyệt/thiết bị để nói chuyện với AI.');
        return;
      }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      if (!aliveRef.current) return;
      recorder.record();
      recTimer.current = setTimeout(() => void stopRecordingAndSend(false), 30000);
    } catch {
      await setAudioModeAsync({ allowsRecording: false }).catch(() => undefined);
      if (aliveRef.current) setError(Platform.OS === 'web'
        ? 'Không mở được micro. Hãy kiểm tra quyền micro và mở trang trên localhost hoặc HTTPS.'
        : 'Không mở được micro. Hãy kiểm tra quyền micro của Expo Go trong cài đặt điện thoại.');
    } finally {
      if (aliveRef.current) setRecBusy(false);
    }
  };

  const handleGradeSession = async () => {
    if (!configured) {
      setScoreError('Cần gắn Google AI Studio API Key để AI chấm điểm cuộc hội thoại.');
      return;
    }
    const userTurns = messages.filter(m => m.role === 'user').length;
    if (userTurns === 0) {
      setScoreError('Hãy nói hoặc nhắn ít nhất 1 câu với Gemini Tutor trước khi chấm điểm nhé!');
      return;
    }
    setScoring(true);
    setScoreError('');
    setScorecard(undefined);
    try {
      const res = await evaluateSpeakingSession({
        config,
        topic: activeTopicName,
        level,
        history: messages.map(m => ({ role: m.role, text: m.text })),
      });
      setScorecard(res);
      onPractice();
    } catch (err) {
      setScoreError(err instanceof Error ? err.message : 'Chưa chấm điểm được phiên hội thoại.');
    } finally {
      setScoring(false);
    }
  };

  return <View style={{ gap: 12 }}>
    {/* Header Bar matching Gemini Speaking Tutor */}
    <View style={[ui.card, { padding: 14, gap: 12 }]}>
      <View style={[ui.between, { flexWrap: 'wrap', gap: 10 }]}>
        <View style={[ui.row, { gap: 10, flex: 1, minWidth: 210 }]}>
          <View style={styles.headerMicIcon}>
            <Icon name="mic" size={20} color="#4f46e5" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[ui.h3, { fontSize: 18 }]}>Luyện Nói AI Gemini</Text>
            <Text style={ui.small}>Hội thoại trực tiếp & sửa phát âm, ngữ pháp tiếng Trung</Text>
          </View>
        </View>
        <View style={[ui.row, { gap: 7, flexWrap: 'wrap' }]}>
          <Pressable accessibilityRole="button" onPress={() => startFreshChat()} style={[styles.topPill, { backgroundColor: '#eef4ff' }]}>
            <Text style={[styles.topPillText, { color: '#2563eb' }]}>+ Mới</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => setShowHistory(v => !v)} style={[styles.topPill, { backgroundColor: showHistory ? '#e0e7ff' : '#f3f4f6' }]}>
            <Text style={[styles.topPillText, { color: showHistory ? '#3730a3' : c.ink }]}>Lịch sử ({historyList.length})</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Cài đặt Google AI Studio" onPress={openSettings} style={styles.gearBtn}>
            <Icon name="settings-outline" size={19} color={c.ink} />
          </Pressable>
        </View>
      </View>

      <Pressable
        accessibilityRole="button"
        onPress={() => {
          if (!configured) {
            openSettings();
            return;
          }
          const nextLive = !live;
          setLive(nextLive);
          startFreshChat(activePreset, customMode ? customTopic : '', nextLive);
        }}
        style={[styles.ctrlPill, { alignSelf: 'flex-start', backgroundColor: live && configured ? '#f5f3ff' : '#fff7ed' }]}
      >
        <Text style={[styles.ctrlPillText, { color: live && configured ? '#6d28d9' : '#9a3412' }]}>
          {!configured ? 'Kết nối Gemini' : live ? 'Chế độ AI Gemini' : 'Chế độ mẫu'}
        </Text>
      </Pressable>

      {/* Row 1 Controls: Tiếng Trung · Trình độ · Tự đọc · Chấm điểm */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8, alignItems: 'center' }}>
        <Pressable
          accessibilityRole="button"
          onPress={() => setViewMode(m => (m === 'chat' ? 'pronounce' : 'chat'))}
          style={[styles.ctrlPill, { backgroundColor: viewMode === 'chat' ? '#4f46e5' : '#eef2ff' }]}
        >
          <Icon name={viewMode === 'chat' ? 'chatbubbles' : 'mic-outline'} size={14} color={viewMode === 'chat' ? '#fff' : '#4338ca'} />
          <Text style={[styles.ctrlPillText, { color: viewMode === 'chat' ? '#fff' : '#4338ca' }]}>
            {viewMode === 'chat' ? 'Tiếng Trung · Hội thoại' : 'Chấm phát âm câu'}
          </Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={() => setShowLevelPicker(v => !v)}
          style={[styles.ctrlPill, { backgroundColor: '#f3f4f6', borderWidth: 1, borderColor: c.line }]}
        >
          <Text style={[styles.ctrlPillText, { color: c.ink }]}>{levelLabel(level)}</Text>
          <Icon name={showLevelPicker ? 'chevron-up' : 'chevron-down'} size={14} color={c.muted} />
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={() => setAutoSpeak(v => !v)}
          style={[styles.ctrlPill, { backgroundColor: autoSpeak ? '#e0f2fe' : '#f3f4f6' }]}
        >
          <Icon name={autoSpeak ? 'volume-high-outline' : 'volume-mute-outline'} size={15} color={autoSpeak ? '#0369a1' : c.muted} />
          <Text style={[styles.ctrlPillText, { color: autoSpeak ? '#0369a1' : c.muted }]}>
            Tự đọc: {autoSpeak ? 'Bật' : 'Tắt'}
          </Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          disabled={scoring}
          onPress={() => void handleGradeSession()}
          style={[styles.ctrlPill, { backgroundColor: '#dcfce7', opacity: scoring ? 0.6 : 1 }]}
        >
          <Icon name="ribbon-outline" size={14} color="#15803d" />
          <Text style={[styles.ctrlPillText, { color: '#15803d' }]}>
            {scoring ? 'Đang chấm…' : 'Chấm điểm'}
          </Text>
        </Pressable>

      </ScrollView>

      {showLevelPicker && (
        <View style={ui.wrap}>
          {[1, 2, 3, 4, 5, 6].map(lv => (
            <Chip
              key={lv}
              label={`HSK ${lv}`}
              compact
              active={level === lv}
              onPress={() => { setLevel(lv); setShowLevelPicker(false); }}
            />
          ))}
        </View>
      )}

      {/* Row 2: Horizontal Topic Pills */}
      {viewMode === 'chat' && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8 }}>
          {topicPresets.map((item, idx) => {
            const active = !customMode && topicIdx === idx;
            return <Pressable
              key={item.id}
              accessibilityRole="button"
              onPress={() => {
                setCustomMode(false);
                setTopicIdx(idx);
                startFreshChat(item, '', live);
              }}
              style={[styles.topicPill, active && styles.topicPillActive]}
            >
              <Text style={[styles.topicPillText, active && { color: '#ffffff' }]}>{item.name}</Text>
            </Pressable>;
          })}
          <Pressable
            accessibilityRole="button"
            onPress={() => setCustomMode(true)}
            style={[styles.topicPill, customMode && styles.topicPillActive]}
          >
            <Text style={[styles.topicPillText, customMode && { color: '#ffffff' }]}>+ Chủ đề tự chọn</Text>
          </Pressable>
        </ScrollView>
      )}

      {viewMode === 'chat' && customMode && (
        <View style={[ui.row, { gap: 8 }]}>
          <TextInput
            accessibilityLabel="Chủ đề hội thoại tự chọn"
            style={[ui.input, { flex: 1 }]}
            placeholder="Nhập tình huống (ví dụ: Phỏng vấn xin việc, Đi khám bác sĩ…)"
            placeholderTextColor={c.faint}
            value={customTopic}
            onChangeText={setCustomTopic}
            maxLength={80}
          />
          <Button
            title="Bắt đầu"
            onPress={() => {
              if (!customTopic.trim()) return;
              startFreshChat(activePreset, customTopic.trim(), live);
            }}
          />
        </View>
      )}
    </View>

    <AiSetupBanner configured={configured} openSettings={openSettings} />

    {/* Saved History Drawer */}
    {showHistory && (
      <View style={[ui.card, { gap: 10 }]}>
        <View style={ui.between}>
          <Text style={ui.h3}>Lịch sử hội thoại đã lưu</Text>
          <Button title="Đóng" variant="plain" onPress={() => setShowHistory(false)} />
        </View>
        {historyList.length === 0 ? (
          <Text style={ui.body}>Chưa có cuộc trò chuyện nào được lưu. Hãy nhắn hoặc nói với Gemini Tutor nhé!</Text>
        ) : (
          historyList.map(item => (
            <View key={item.id} style={[ui.between, { padding: 11, borderRadius: 12, backgroundColor: c.pale }]}>
              <Pressable
                accessibilityRole="button"
                style={{ flex: 1, gap: 2 }}
                onPress={() => {
                  setSessionId(item.id);
                  setMessages(item.messages);
                  setLevel(item.level);
                  setShowHistory(false);
                  setScorecard(undefined);
                }}
              >
                <Text style={[ui.text, { fontWeight: '700' }]}>{item.topic} · HSK {item.level}</Text>
                <Text style={ui.small}>{item.updatedAt} · {item.messages.length} tin nhắn</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Xóa lịch sử"
                onPress={() => persistHistory(historyList.filter(h => h.id !== item.id))}
                style={{ padding: 6 }}
              >
                <Icon name="trash-outline" size={18} color={c.red} />
              </Pressable>
            </View>
          ))
        )}
      </View>
    )}

    {/* Session Scorecard Panel */}
    {Boolean(scoreError) && <Text style={[ui.body, { color: c.red }]}>{scoreError}</Text>}
    {scorecard && (
      <View style={[ui.card, { gap: 12, borderColor: '#bbf7d0', backgroundColor: '#f7fef9' }]}>
        <View style={ui.between}>
          <View>
            <Text style={ui.label}>ĐÁNH GIÁ BUỔI LUYỆN NÓI</Text>
            <Text style={[ui.h2, { color: scorecard.overallScore >= 75 ? c.green : c.orange }]}>
              Tổng điểm: {scorecard.overallScore}/100
            </Text>
          </View>
          <Button title="Ẩn" variant="plain" onPress={() => setScorecard(undefined)} />
        </View>
        <View style={ui.wrap}>
          <Chip label={`Trôi chảy: ${scorecard.fluencyScore}`} compact active onPress={() => undefined} />
          <Chip label={`Ngữ pháp: ${scorecard.grammarScore}`} compact active onPress={() => undefined} />
          <Chip label={`Từ vựng: ${scorecard.vocabularyScore}`} compact active onPress={() => undefined} />
        </View>
        <Text style={ui.text}>{scorecard.summary}</Text>
        {scorecard.strengths.length > 0 && (
          <View style={{ gap: 4 }}>
            <Text style={[ui.text, { fontWeight: '700', color: c.green }]}>Điểm tốt:</Text>
            {scorecard.strengths.map((s, i) => <Text key={i} style={ui.body}>• {s}</Text>)}
          </View>
        )}
        {scorecard.improvements.length > 0 && (
          <View style={{ gap: 4 }}>
            <Text style={[ui.text, { fontWeight: '700', color: c.orange }]}>Gợi ý cải thiện:</Text>
            {scorecard.improvements.map((s, i) => <Text key={i} style={ui.body}>• {s}</Text>)}
          </View>
        )}
        {scorecard.recommendedWords.length > 0 && (
          <View style={{ gap: 7 }}>
            <Text style={[ui.text, { fontWeight: '700' }]}>Từ vựng nên lưu:</Text>
            <View style={ui.wrap}>
              {scorecard.recommendedWords.map(w => (
                <Button
                  key={w.hanzi}
                  title={`${w.hanzi} (${w.pinyin}) · ${w.meaning}`}
                  icon={saved[w.hanzi] ? 'bookmark' : 'bookmark-outline'}
                  variant="secondary"
                  onPress={() => save(w)}
                />
              ))}
            </View>
          </View>
        )}
      </View>
    )}

    {viewMode === 'pronounce' ? (
      <PronunciationCoach config={config} configured={configured} onPractice={onPractice} />
    ) : (
      /* Main Messenger-style Chat Card */
      <View style={styles.chatShell}>
        <View style={styles.chatBody}>
          {messages.map(msg => {
            const isAi = msg.role === 'assistant';
            const showMeaning = Boolean(shownMeanings[msg.id]);
            const showPinyin = shownPinyins[msg.id] ?? true;
            const showHint = Boolean(shownHints[msg.id]);

            if (!isAi) {
              return <View key={msg.id} style={{ alignItems: 'flex-end', gap: 4 }}>
                <View style={styles.userBubble}>
                  <Text style={styles.userBubbleText}>{msg.text}</Text>
                  {Boolean(msg.pinyin) && <Text style={styles.userBubblePinyin}>{msg.pinyin}</Text>}
                </View>
                {msg.pronunciationScore !== undefined && (
                  <Text style={[ui.small, { color: msg.pronunciationScore >= 75 ? c.green : c.orange, fontWeight: '700' }]}>
                    Điểm phát âm: {msg.pronunciationScore}/100
                  </Text>
                )}
              </View>;
            }

            return <View key={msg.id} style={{ alignItems: 'flex-start' }}>
              <View style={styles.aiBubble}>
                {/* AI Header */}
                <View style={[ui.row, { gap: 5 }]}>
                  <Icon name="sparkles" size={14} color="#4f46e5" />
                  <Text style={styles.aiAuthor}>Gemini Tutor</Text>
                </View>

                {/* Inline Action Pills: Nghe · Chậm · Dịch · Pinyin · Gợi ý */}
                <View style={styles.actionRow}>
                  <Pressable accessibilityRole="button" onPress={() => speakLine(msg.text, 0.94)} style={[styles.msgPill, { backgroundColor: '#e8f1ff' }]}>
                    <Icon name="volume-medium-outline" size={13} color="#1d4ed8" />
                    <Text style={[styles.msgPillText, { color: '#1d4ed8' }]}>Nghe</Text>
                  </Pressable>

                  <Pressable accessibilityRole="button" onPress={() => speakLine(msg.text, 0.6)} style={[styles.msgPill, { backgroundColor: '#f1f5f9' }]}>
                    <Icon name="speedometer-outline" size={13} color="#334155" />
                    <Text style={[styles.msgPillText, { color: '#334155' }]}>Chậm</Text>
                  </Pressable>

                  {Boolean(msg.meaning) && (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => setShownMeanings(prev => ({ ...prev, [msg.id]: !prev[msg.id] }))}
                      style={[styles.msgPill, { backgroundColor: showMeaning ? '#bbf7d0' : '#dcfce7' }]}
                    >
                      <Text style={[styles.msgPillText, { color: '#15803d' }]}>{showMeaning ? 'Ẩn dịch' : 'Dịch'}</Text>
                    </Pressable>
                  )}

                  {Boolean(msg.pinyin) && (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => setShownPinyins(prev => ({ ...prev, [msg.id]: !(prev[msg.id] ?? true) }))}
                      style={[styles.msgPill, { backgroundColor: showPinyin ? '#ede9fe' : '#f3f4f6' }]}
                    >
                      <Text style={[styles.msgPillText, { color: showPinyin ? '#6d28d9' : c.muted }]}>Pinyin</Text>
                    </Pressable>
                  )}

                  {(msg.suggestedReply || msg.exercise) && (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => setShownHints(prev => ({ ...prev, [msg.id]: !prev[msg.id] }))}
                      style={[styles.msgPill, { backgroundColor: showHint ? '#fde68a' : '#fef3c7' }]}
                    >
                      <Icon name="bulb-outline" size={13} color="#b45309" />
                      <Text style={[styles.msgPillText, { color: '#b45309' }]}>Gợi ý</Text>
                    </Pressable>
                  )}
                </View>

                {/* Main Chinese Message */}
                <Text style={styles.aiText}>{msg.text}</Text>
                {showPinyin && Boolean(msg.pinyin) && <Text style={styles.aiPinyin}>{msg.pinyin}</Text>}

                {/* Optional Vietnamese Translation */}
                {showMeaning && Boolean(msg.meaning) && (
                  <View style={styles.translationBox}>
                    <Text style={[ui.body, { color: c.deep }]}>{msg.meaning}</Text>
                  </View>
                )}

                {/* Optional Suggested Next Reply */}
                {showHint && (msg.suggestedReply || msg.exercise) && (
                  <View style={styles.hintBox}>
                    <Text style={[ui.small, { color: '#92400e', fontWeight: '800' }]}>Gợi ý cách đáp lại:</Text>
                    {msg.suggestedReply && <>
                      <Text style={[ui.text, { fontWeight: '700' }]}>{msg.suggestedReply.hanzi}</Text>
                      {Boolean(msg.suggestedReply.pinyin) && <Text style={[ui.small, { color: c.green }]}>{msg.suggestedReply.pinyin}</Text>}
                      {Boolean(msg.suggestedReply.meaning) && <Text style={ui.small}>{msg.suggestedReply.meaning}</Text>}
                      <View style={ui.wrap}>
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => speakLine(msg.suggestedReply!.hanzi, 0.85)}
                          style={[styles.msgPill, { backgroundColor: '#e8f1ff' }]}
                        >
                          <Icon name="volume-medium-outline" size={13} color="#1d4ed8" />
                          <Text style={[styles.msgPillText, { color: '#1d4ed8' }]}>Nghe mẫu</Text>
                        </Pressable>
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => setReply(msg.suggestedReply!.hanzi)}
                          style={[styles.msgPill, { backgroundColor: '#dcfce7' }]}
                        >
                          <Text style={[styles.msgPillText, { color: '#15803d' }]}>Điền vào ô trả lời</Text>
                        </Pressable>
                      </View>
                    </>}
                    {Boolean(msg.exercise) && <Text style={ui.small}>{msg.exercise}</Text>}
                  </View>
                )}

                {/* Yellow Feedback Box exactly like screenshot */}
                {Boolean(msg.feedback) && (
                  <View style={styles.feedbackBox}>
                    <Text style={styles.feedbackText}>
                      <Text style={{ fontWeight: '800', color: '#92400e' }}>Góp ý: </Text>
                      {msg.feedback}
                    </Text>
                  </View>
                )}

                {/* Quick Vocabulary Bookmark Pills */}
                {!!msg.words?.length && (
                  <View style={[ui.wrap, { marginTop: 2 }]}>
                    {msg.words.map(word => (
                      <Pressable
                        key={word.hanzi}
                        accessibilityRole="button"
                        onPress={() => save(word)}
                        style={[styles.vocabChip, Boolean(saved[word.hanzi]) && { backgroundColor: c.mint, borderColor: '#86c6a2' }]}
                      >
                        <Icon name={saved[word.hanzi] ? 'bookmark' : 'bookmark-outline'} size={13} color={c.green} />
                        <Text style={[ui.small, { color: c.deep, fontWeight: '700' }]}>
                          {word.hanzi} · {word.meaning}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                )}
              </View>
            </View>;
          })}

          {busy && (
            <View style={[styles.aiBubble, { flexDirection: 'row', alignItems: 'center', gap: 10 }]}>
              <ActivityIndicator size="small" color="#4f46e5" />
              <Text style={ui.body}>Gemini Tutor đang nghe & phản hồi…</Text>
            </View>
          )}
        </View>

        {Boolean(speechError) && (
          <Text accessibilityLiveRegion="polite" style={[ui.small, { color: c.red, fontWeight: '700', paddingHorizontal: 14, paddingBottom: 6 }]}>
            {speechError}
          </Text>
        )}

        {Boolean(error) && (
          <Text accessibilityLiveRegion="polite" style={[ui.small, { color: c.red, paddingHorizontal: 14, paddingBottom: 8 }]}>
            {error}
          </Text>
        )}

        {/* Active Recording Banner */}
        {recState.isRecording && (
          <View style={styles.recordingStrip}>
            <View style={[ui.row, { gap: 8, flex: 1 }]}>
              <View style={styles.recordingDot} />
              <Text style={[ui.small, { color: '#991b1b', fontWeight: '700', flex: 1 }]}>
                Đang nghe bạn nói tiếng Trung… Bấm nút đỏ để gửi ngay cho Gemini.
              </Text>
            </View>
            <Pressable accessibilityRole="button" onPress={() => void stopRecordingAndSend(true)} style={styles.cancelRecBtn}>
              <Text style={[ui.small, { color: '#991b1b', fontWeight: '800' }]}>Hủy</Text>
            </Pressable>
          </View>
        )}

        {/* Bottom Composer Bar matching screenshot */}
        <View style={styles.composerBar}>
          <TextInput
            accessibilityLabel="Bấm mic để nói hoặc gõ câu trả lời tiếng Trung"
            style={styles.composerInput}
            placeholder="Bấm mic để nói hoặc gõ câu trả lời..."
            placeholderTextColor={c.faint}
            value={reply}
            onChangeText={setReply}
            editable={!busy && !recState.isRecording}
            onSubmitEditing={() => void sendMessage(reply)}
            maxLength={500}
            returnKeyType="send"
          />

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Gửi câu trả lời"
            disabled={busy || recState.isRecording || !reply.trim()}
            onPress={() => void sendMessage(reply)}
            style={({ pressed }) => [
              styles.sendBtn,
              (busy || recState.isRecording || !reply.trim()) && { opacity: 0.45 },
              pressed && { opacity: 0.8 },
            ]}
          >
            <Icon name="send" size={18} color="#ffffff" />
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={recState.isRecording ? 'Dừng và gửi giọng nói' : 'Bấm để nói tiếng Trung'}
            disabled={busy || recBusy}
            onPress={() => void toggleMic()}
            style={({ pressed }) => [
              styles.micBtn,
              recState.isRecording && styles.micBtnActive,
              (busy || recBusy) && { opacity: 0.55 },
              pressed && { opacity: 0.8 },
            ]}
          >
            <Icon name={recState.isRecording ? 'stop' : 'mic'} size={21} color="#ffffff" />
          </Pressable>
        </View>
      </View>
    )}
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
    <Text style={ui.h3}>Luyện phát âm & chấm thanh điệu từng câu</Text>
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

const styles = StyleSheet.create({
  headerMicIcon: {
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
    gap: 5,
    paddingHorizontal: 12,
    minHeight: 35,
    borderRadius: 18,
  },
  ctrlPillText: { fontSize: 13, fontWeight: '700' },
  topicPill: {
    paddingHorizontal: 14,
    minHeight: 34,
    borderRadius: 17,
    backgroundColor: '#f3f4f6',
    borderWidth: 1,
    borderColor: '#e5e7eb',
    justifyContent: 'center',
  },
  topicPillActive: {
    backgroundColor: '#4f46e5',
    borderColor: '#4f46e5',
  },
  topicPillText: { fontSize: 13, fontWeight: '700', color: '#374151' },
  chatShell: {
    borderRadius: 20,
    borderWidth: 1,
    borderColor: c.line,
    backgroundColor: '#f4f6fa',
    overflow: 'hidden',
  },
  chatBody: {
    minHeight: 340,
    padding: 14,
    gap: 14,
  },
  aiBubble: {
    backgroundColor: '#ffffff',
    borderRadius: 18,
    borderTopLeftRadius: 6,
    borderWidth: 1,
    borderColor: '#e5e9f0',
    padding: 14,
    maxWidth: '92%',
    gap: 9,
  },
  aiAuthor: { fontSize: 13, fontWeight: '800', color: '#4f46e5' },
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  msgPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
  },
  msgPillText: { fontSize: 12, fontWeight: '700' },
  aiText: { fontSize: 17, lineHeight: 26, color: '#111827', fontWeight: '600' },
  aiPinyin: { fontSize: 13, lineHeight: 19, color: c.green, fontWeight: '500', marginTop: -4 },
  translationBox: {
    backgroundColor: '#f2fbf5',
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: '#d1fae5',
  },
  hintBox: {
    backgroundColor: '#fffbeb',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#fde68a',
    gap: 5,
  },
  feedbackBox: {
    backgroundColor: '#fef9e7',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#f3e1a0',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  feedbackText: { fontSize: 13, lineHeight: 20, color: '#78350f' },
  vocabChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: c.line,
  },
  userBubble: {
    backgroundColor: '#4f46e5',
    borderRadius: 18,
    borderBottomRightRadius: 6,
    paddingHorizontal: 15,
    paddingVertical: 10,
    maxWidth: '82%',
    gap: 3,
  },
  userBubbleText: { fontSize: 16, lineHeight: 23, color: '#ffffff', fontWeight: '600' },
  userBubblePinyin: { fontSize: 12, color: '#e0e7ff' },
  recordingStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: '#fef2f2',
    borderTopWidth: 1,
    borderColor: '#fecaca',
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  recordingDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#dc2626' },
  cancelRecBtn: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 10,
    backgroundColor: '#fee2e2',
  },
  composerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#ffffff',
    borderTopWidth: 1,
    borderColor: '#e5e7eb',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  composerInput: {
    flex: 1,
    minHeight: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#d1d5db',
    backgroundColor: '#f9fafb',
    paddingHorizontal: 15,
    paddingVertical: 10,
    fontSize: 15,
    color: c.ink,
  },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#2563eb',
    alignItems: 'center',
    justifyContent: 'center',
  },
  micBtn: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#6346f8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  micBtnActive: {
    backgroundColor: '#dc2626',
  },
});
