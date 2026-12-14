import React, { useEffect, useState } from 'react';
import { Platform, Text, TextInput, View } from 'react-native';
import { AiConfig, DEFAULT_GEMINI_MODEL, isNativeLoopbackProxy, listAvailableModels, PRESET_MODELS, testAiConnection } from './ai';
import { GEMINI_VOICES, playAudioUrl, setSpeechRuntimeConfig, synthesizeChineseSpeech } from './tts';
import { Button, c, Chip, Heading, Icon, Notice, Tile, ui } from './ui';

export function AiSetupBanner({ configured, openSettings }: { configured: boolean; openSettings: () => void }) {
  if (configured) return null;
  return <Notice>
    <View style={[ui.row, { gap: 10 }]}>
      <Tile name="sparkles-outline" size={38} bg={c.lavender} color={c.purple} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={ui.h3}>Chưa kết nối Google AI Studio</Text>
        <Text style={ui.small}>Nhập Gemini API Key (miễn phí tại aistudio.google.com) hoặc chạy server proxy để mở khóa luyện Nghe · Nói · Đọc · Viết bằng AI.</Text>
      </View>
    </View>
    <Button title="Cài đặt Google AI Studio" icon="key-outline" variant="secondary" onPress={openSettings} />
  </Notice>;
}

export function AiSettings({ config, configured, saveConfig, onStartSpeaking }: {
  config: AiConfig;
  configured: boolean;
  saveConfig: (next: Partial<AiConfig>) => Promise<void>;
  onStartSpeaking?: () => void;
}) {
  const [apiKey, setApiKey] = useState(config.apiKey);
  const [model, setModel] = useState(config.model);
  const [serverUrl, setServerUrl] = useState(config.serverUrl);
  const [hskLevel, setHskLevel] = useState(config.hskLevel);
  const [naturalVoice, setNaturalVoice] = useState(config.naturalVoice);
  const [voiceName, setVoiceName] = useState(config.voiceName || 'Aoede');
  const [voicePreviewBusy, setVoicePreviewBusy] = useState(false);
  const [voicePreviewError, setVoicePreviewError] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string }>();
  const [loadingModels, setLoadingModels] = useState(false);
  const [remoteModels, setRemoteModels] = useState<string[]>([]);
  const [modelError, setModelError] = useState('');

  useEffect(() => {
    setApiKey(config.apiKey);
    setModel(config.model);
    setServerUrl(config.serverUrl);
    setHskLevel(config.hskLevel);
    setNaturalVoice(config.naturalVoice);
    setVoiceName(config.voiceName || 'Aoede');
  }, [config.apiKey, config.model, config.serverUrl, config.hskLevel, config.naturalVoice, config.voiceName]);

  const draftConfig: AiConfig = {
    apiKey: apiKey.trim(),
    model: model.trim() || DEFAULT_GEMINI_MODEL,
    serverUrl: serverUrl.trim().replace(/\/$/, ''),
    hskLevel,
    naturalVoice,
    voiceName,
  };

  const handlePreviewVoice = async () => {
    setVoicePreviewBusy(true);
    setVoicePreviewError('');
    try {
      await saveConfig(draftConfig);
      setSpeechRuntimeConfig({
        apiKey: draftConfig.apiKey,
        serverUrl: draftConfig.serverUrl,
        naturalVoice: true,
        voiceName: draftConfig.voiceName,
        ttsModel: 'gemini-2.5-flash-preview-tts',
      });
      const url = await synthesizeChineseSpeech('你好！今天天气真不错，我们一起练习中文吧！', draftConfig.voiceName);
      playAudioUrl(url, 1);
    } catch (err) {
      setVoicePreviewError(err instanceof Error ? err.message : 'Chưa phát thử được giọng đọc AI.');
    } finally {
      setVoicePreviewBusy(false);
    }
  };

  const handleSave = async () => {
    await saveConfig(draftConfig);
    setSavedNotice('Đã lưu cấu hình Google AI Studio trên thiết bị.');
    setTestResult(undefined);
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(undefined);
    setSavedNotice('');
    try {
      await saveConfig(draftConfig);
      const res = await testAiConnection(draftConfig);
      if (res.switchedFrom && res.usedModel !== draftConfig.model) {
        setModel(res.usedModel);
        await saveConfig({ ...draftConfig, model: res.usedModel });
        setTestResult({
          ok: true,
          message: `Model "${res.switchedFrom}" không khả dụng trên khóa này, đã tự động chuyển sang "${res.usedModel}" và kết nối thành công! Gemini phản hồi: ${res.reply}`,
        });
      } else {
        setTestResult({ ok: true, message: `Kết nối thành công (${res.usedModel})! Gemini phản hồi: ${res.reply}` });
      }
    } catch (err) {
      setTestResult({ ok: false, message: err instanceof Error ? err.message : 'Không thể kết nối tới Google AI Studio.' });
    } finally {
      setTesting(false);
    }
  };

  const handleFetchModels = async () => {
    setLoadingModels(true);
    setModelError('');
    try {
      const models = await listAvailableModels(draftConfig);
      setRemoteModels(models.slice(0, 12));
      if (!models.length) setModelError('Không tìm thấy model generateContent nào từ khóa này.');
    } catch (err) {
      setModelError(err instanceof Error ? err.message : 'Không thể tải danh sách model.');
    } finally {
      setLoadingModels(false);
    }
  };

  return <View style={{ gap: 16, maxWidth: 780, width: '100%' }}>
    <Heading
      title="Google AI Studio"
      subtitle="Kết nối Gemini API để luyện đủ 4 kỹ năng: Nghe, Nói (thu âm), Đọc hiểu và Viết chấm điểm."
      icon="sparkles-outline"
    />

    <Notice>
      <View style={[ui.row, { gap: 9 }]}>
        <Icon name={configured ? 'checkmark-circle' : 'information-circle'} color={configured ? c.green : c.orange} size={20} />
        <Text style={[ui.text, { fontWeight: '700', flex: 1 }]}>
          {configured
            ? `Đã cấu hình · ${config.apiKey ? 'Google AI Studio trực tiếp' : 'Server Proxy'} (${config.model})`
            : 'Chưa cấu hình AI · Bạn cần nhập API Key từ Google AI Studio hoặc URL server proxy.'}
        </Text>
      </View>
      <Text style={ui.small}>
        Cấu hình được lưu riêng trên trình duyệt và trên điện thoại. Nếu đã nhập khóa trên web, hãy nhập lại ngay trong app trên điện thoại.
      </Text>
    </Notice>

    <View style={[ui.card, { gap: 13 }]}>
      <Text style={ui.h3}>1. Khóa API Google AI Studio (Dùng trực tiếp)</Text>
      <Text style={ui.small}>Phù hợp khi tự học ngay trên Web hoặc điện thoại mà không cần chạy server phụ.</Text>
      <TextInput
        accessibilityLabel="Google AI Studio API Key"
        style={ui.input}
        placeholder="Dán API Key Google AI Studio tại đây"
        placeholderTextColor={c.faint}
        value={apiKey}
        onChangeText={value => { setApiKey(value); setSavedNotice(''); }}
        secureTextEntry={!showKey}
        autoCapitalize="none"
        autoCorrect={false}
      />
      <View style={ui.wrap}>
        <Button
          title={showKey ? 'Ẩn khóa' : 'Hiện khóa'}
          icon={showKey ? 'eye-off-outline' : 'eye-outline'}
          variant="plain"
          onPress={() => setShowKey(value => !value)}
        />
        {Boolean(apiKey) && (
          <Button
            title="Xóa khóa"
            icon="trash-outline"
            variant="plain"
            onPress={() => {
              setApiKey('');
              void saveConfig({ apiKey: '' });
              setSavedNotice('Đã xóa API Key khỏi thiết bị.');
            }}
          />
        )}
      </View>
    </View>

    <View style={[ui.card, { gap: 13 }]}>
      <Text style={ui.h3}>2. Chọn Model Gemini</Text>
      <View style={ui.wrap}>
        {PRESET_MODELS.map(item => (
          <Chip key={item.id} label={item.label} active={model === item.id} onPress={() => { setModel(item.id); setTestResult(undefined); }} />
        ))}
      </View>
      <TextInput
        accessibilityLabel="Tên model Gemini"
        style={ui.input}
        placeholder="Hoặc nhập mã model (ví dụ: gemini-2.5-flash)"
        placeholderTextColor={c.faint}
        value={model}
        onChangeText={value => { setModel(value); setTestResult(undefined); }}
        autoCapitalize="none"
        autoCorrect={false}
      />
      <View style={ui.wrap}>
        <Button
          title={loadingModels ? 'Đang tải danh sách…' : 'Tải model khả dụng từ tài khoản'}
          icon="cloud-download-outline"
          variant="secondary"
          disabled={loadingModels || (!apiKey.trim() && !serverUrl.trim())}
          onPress={() => void handleFetchModels()}
        />
      </View>
      {Boolean(modelError) && <Text style={[ui.small, { color: c.red }]}>{modelError}</Text>}
      {remoteModels.length > 0 && (
        <View style={{ gap: 7 }}>
          <Text style={ui.small}>Chạm để chọn model đang mở trên khóa của bạn:</Text>
          <View style={ui.wrap}>
            {remoteModels.map(name => (
              <Chip key={name} label={name} compact active={model === name} onPress={() => { setModel(name); setTestResult(undefined); }} />
            ))}
          </View>
        </View>
      )}
    </View>

    <View style={[ui.card, { gap: 13 }]}>
      <Text style={ui.h3}>3. Giọng đọc thật AI có nhấn nhá (Toàn bộ ứng dụng)</Text>
      <Text style={ui.small}>
        Toàn bộ ứng dụng chỉ dùng giọng neural tự nhiên có ngữ điệu & cảm xúc từ Google AI Studio (tự động dùng 2 giọng Nam–Nữ trong Luyện Nghe AI). Khi hết token, app sẽ báo thời gian chờ hồi lại và không dùng giọng máy Google.
      </Text>
      <Text style={ui.small}>Chọn giọng đọc chính:</Text>
      <View style={ui.wrap}>
        {GEMINI_VOICES.map(item => (
          <Chip
            key={item.id}
            label={item.label}
            compact
            active={voiceName === item.id}
            onPress={() => { setVoiceName(item.id); setVoicePreviewError(''); }}
          />
        ))}
      </View>
      <View style={ui.wrap}>
        <Button
          title={voicePreviewBusy ? 'Đang tạo giọng thử…' : `Nghe thử giọng ${voiceName}`}
          icon="volume-high-outline"
          variant="secondary"
          disabled={voicePreviewBusy || (!apiKey.trim() && !serverUrl.trim())}
          onPress={() => void handlePreviewVoice()}
        />
      </View>
      {Boolean(voicePreviewError) && <Text style={[ui.small, { color: c.red }]}>{voicePreviewError}</Text>}
    </View>

    <View style={[ui.card, { gap: 13 }]}>
      <Text style={ui.h3}>4. Trình độ HSK mặc định cho bài tập AI</Text>
      <View style={ui.wrap}>
        {[1, 2, 3, 4, 5, 6].map(lv => (
          <Chip key={lv} label={`HSK ${lv}`} active={hskLevel === lv} onPress={() => setHskLevel(lv)} />
        ))}
      </View>
    </View>

    <View style={[ui.card, { gap: 12 }]}>
      <Text style={ui.h3}>5. Server Proxy cục bộ (Tùy chọn bảo mật khóa ở .env)</Text>
      <Text style={ui.small}>
        Nếu dùng `npm run tutor`, hãy để trống API Key ở mục 1 và điền URL server. Trên điện thoại thật, dùng IP Wi-Fi của máy tính chạy server.
      </Text>
      <TextInput
        accessibilityLabel="URL server proxy"
        style={ui.input}
        placeholder={Platform.OS === 'web' ? 'http://localhost:8787' : 'http://192.168.1.10:8787'}
        placeholderTextColor={c.faint}
        value={serverUrl}
        onChangeText={setServerUrl}
        autoCapitalize="none"
        autoCorrect={false}
      />
      {isNativeLoopbackProxy(draftConfig) && (
        <Text accessibilityLiveRegion="polite" style={[ui.small, { color: c.red }]}>
          Trên điện thoại thật, localhost trỏ tới điện thoại. Hãy dùng IP Wi-Fi của máy tính chạy server hoặc nhập khóa Gemini ở mục 1.
        </Text>
      )}
    </View>

    <View style={ui.wrap}>
      <Button title="Lưu cài đặt" icon="save-outline" onPress={() => void handleSave()} />
      <Button
        title={testing ? 'Đang kiểm tra…' : 'Kiểm tra kết nối AI'}
        icon="flash-outline"
        variant="secondary"
        disabled={testing || (!apiKey.trim() && !serverUrl.trim())}
        onPress={() => void handleTest()}
      />
      {onStartSpeaking && (
        <Button
          title="Mở Luyện Nói AI Gemini"
          icon="chatbubbles-outline"
          variant="secondary"
          onPress={onStartSpeaking}
        />
      )}
    </View>

    {Boolean(savedNotice) && <Text accessibilityLiveRegion="polite" style={[ui.body, { color: c.green }]}>{savedNotice}</Text>}
    {testResult && (
      <Notice>
        <Text accessibilityLiveRegion="polite" style={[ui.body, { color: testResult.ok ? c.green : c.red }]}>
          {testResult.message}
        </Text>
      </Notice>
    )}
  </View>;
}
