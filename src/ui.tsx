import React, { ComponentProps, ReactNode, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, ViewStyle } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { AudioPlayer, createAudioPlayer } from 'expo-audio';
import { isNaturalVoiceReady, playAudioUrl, stopNaturalAudio, synthesizeChineseSpeech } from './tts';

export const c = {
  page: '#f8faf7', white: '#ffffff', ink: '#172d25', muted: '#5a6b62', faint: '#718178',
  line: '#e2eae3', green: '#16724f', deep: '#11563e', mint: '#e7f5ec', pale: '#f0f8f2',
  orange: '#ca621e', peach: '#fff1e2', purple: '#7252b3', lavender: '#f1ebfc', red: '#9e3c39',
};

export type IconName = ComponentProps<typeof Ionicons>['name'];
export function Icon({ name, size = 22, color = c.ink }: { name: IconName; size?: number; color?: string }) {
  return <Ionicons name={name} size={size} color={color} accessible={false} aria-hidden />;
}

export const ui = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  wrap: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  card: { borderRadius: 19, borderWidth: 1, borderColor: c.line, backgroundColor: c.white, padding: 20 },
  h1: { color: c.ink, fontSize: 33, lineHeight: 40, fontWeight: '800', letterSpacing: -1.2 },
  h2: { color: c.ink, fontSize: 23, lineHeight: 29, fontWeight: '800', letterSpacing: -.45 },
  h3: { color: c.ink, fontSize: 16, lineHeight: 23, fontWeight: '700' },
  body: { color: c.muted, fontSize: 14, lineHeight: 21 },
  small: { color: c.muted, fontSize: 12, lineHeight: 17 },
  label: { color: c.green, fontSize: 11, lineHeight: 16, fontWeight: '800', letterSpacing: 1.5 },
  text: { color: c.ink, fontSize: 14, lineHeight: 21 },
  input: { borderWidth: 1, borderColor: c.line, backgroundColor: c.white, color: c.ink, borderRadius: 12, paddingHorizontal: 13, paddingVertical: 11, fontSize: 16, minHeight: 44 },
  rule: { height: 1, backgroundColor: c.line },
});

export function Button({ title, onPress, icon, variant = 'primary', disabled = false, style }: {
  title: string; onPress: () => void; icon?: IconName; variant?: 'primary' | 'secondary' | 'plain';
  disabled?: boolean; style?: ViewStyle;
}) {
  const primary = variant === 'primary';
  const color = primary ? c.white : c.deep;
  return <Pressable accessibilityRole="button" accessibilityLabel={title} disabled={disabled} onPress={onPress} style={({ pressed }) => [
    styles.button, { backgroundColor: primary ? c.green : variant === 'secondary' ? c.mint : 'transparent' },
    style, { opacity: disabled ? .48 : pressed ? .76 : 1 },
  ]}>
    {icon && <Icon name={icon} size={17} color={color} />}
    <Text style={[styles.buttonText, { color }]}>{title}</Text>
  </Pressable>;
}

export function Chip({ label, active, onPress, compact }: { label: string; active?: boolean; onPress: () => void; compact?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ selected: active }} onPress={onPress}
    style={({ pressed }) => [styles.chip, compact && { minHeight: 35, paddingHorizontal: 9 }, active && styles.chipActive, pressed && { opacity: .7 }]}>
    <Text style={{ color: active ? c.deep : c.muted, fontSize: compact ? 12 : 13, fontWeight: '700' }}>{label}</Text>
  </Pressable>;
}

export function Tile({ name, size = 44, bg = c.mint, color = c.green }: { name: IconName; size?: number; bg?: string; color?: string }) {
  return <View style={{ width: size, height: size, borderRadius: size * .3, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
    <Icon name={name} color={color} size={Math.round(size * .51)} />
  </View>;
}

export function CircleButton({ name, label, onPress, color = c.green, bg = c.mint }: {
  name: IconName; label: string; onPress: () => void; color?: string; bg?: string;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
    style={({ pressed }) => [styles.circleButton, { backgroundColor: bg, opacity: pressed ? .7 : 1 }]}>
    <Icon name={name} size={19} color={color} />
  </Pressable>;
}

let speechRequest = 0;
let clipPlayer: AudioPlayer | undefined;
export function stopAllSpeech() {
  speechRequest++;
  stopNaturalAudio();
  clipPlayer?.pause();
}

export async function playSpeech(
  text: string,
  rate: number,
  onError: (message: string) => void,
  options?: { pitch?: number; onDone?: () => void; voiceName?: string; onLoadingChange?: (loading: boolean) => void },
) {
  const request = ++speechRequest;
  stopNaturalAudio();
  clipPlayer?.pause();

  if (!isNaturalVoiceReady()) {
    onError('Chưa kết nối Google AI Studio. Hãy nhập API Key trong mục Google AI Studio để phát giọng đọc thật.');
    return;
  }

  options?.onLoadingChange?.(true);
  try {
    const url = await synthesizeChineseSpeech(text, options?.voiceName);
    if (request !== speechRequest) return;
    options?.onLoadingChange?.(false);
    playAudioUrl(url, rate, {
      onDone: () => { if (request === speechRequest) options?.onDone?.(); },
      onError: () => {
        if (request === speechRequest) {
          onError('Không phát được tệp âm thanh giọng thật. Vui lòng thử bấm nghe lại.');
        }
      },
    });
  } catch (err) {
    if (request !== speechRequest) return;
    options?.onLoadingChange?.(false);
    onError(err instanceof Error ? err.message : 'Hết token AI hoặc chưa tạo được giọng đọc, vui lòng thử lại sau ít phút.');
  }
}

export function Speaker({ text, rate = .9, recording, voiceName }: { text: string; rate?: number; recording?: number; voiceName?: string }) {
  const [errorMsg, setErrorMsg] = useState('');
  const [loading, setLoading] = useState(false);
  return <View style={{ alignItems: 'flex-end', maxWidth: '65%' }}>
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Phát âm tiếng Trung bằng giọng thật AI"
      disabled={loading}
      onPress={() => {
        setErrorMsg('');
        if (!recording) {
          void playSpeech(text, rate, msg => setErrorMsg(msg), {
            voiceName,
            onLoadingChange: setLoading,
          });
          return;
        }
        stopAllSpeech();
        try {
          clipPlayer ??= createAudioPlayer();
          clipPlayer.replace(recording);
          clipPlayer.play();
        } catch {
          void playSpeech(text, rate, msg => setErrorMsg(msg), {
            voiceName,
            onLoadingChange: setLoading,
          });
        }
      }}
      style={({ pressed }) => [styles.circleButton, { backgroundColor: c.mint, opacity: loading ? 0.65 : pressed ? 0.7 : 1 }]}
    >
      {loading
        ? <ActivityIndicator size="small" color={c.green} />
        : <Icon name="volume-medium-outline" size={19} color={c.green} />}
    </Pressable>
    {Boolean(errorMsg) && <Text accessibilityLiveRegion="polite" style={[ui.small, { color: c.red, textAlign: 'right', marginTop: 4 }]}>{errorMsg}</Text>}
  </View>;
}

export function Heading({ title, subtitle, icon }: { title: string; subtitle: string; icon: IconName }) {
  return <View style={{ gap: 12 }}>
    <Tile name={icon} size={48} />
    <View style={{ gap: 5 }}>
      <Text accessibilityRole="header" style={ui.h1}>{title}</Text>
      <Text style={ui.body}>{subtitle}</Text>
    </View>
  </View>;
}

export function Notice({ children }: { children: ReactNode }) {
  return <View style={[ui.card, { backgroundColor: c.pale, gap: 8 }]}>{children}</View>;
}

export function Bar({ value, height = 7 }: { value: number; height?: number }) {
  return <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(value * 100) }}
    style={{ height, backgroundColor: '#e8eee8', borderRadius: height, overflow: 'hidden' }}>
    <View style={{ height, backgroundColor: '#40a773', borderRadius: height, width: `${Math.max(0, Math.min(1, value)) * 100}%` }} />
  </View>;
}

const styles = StyleSheet.create({
  button: { minHeight: 44, paddingVertical: 11, paddingHorizontal: 16, borderRadius: 11, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  buttonText: { fontSize: 14, fontWeight: '800', lineHeight: 21 },
  circleButton: { width: 39, height: 39, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  chip: { minHeight: 38, borderRadius: 10, paddingHorizontal: 13, justifyContent: 'center', backgroundColor: c.white, borderWidth: 1, borderColor: c.line },
  chipActive: { backgroundColor: c.mint, borderColor: '#c8e7d2' },
});
