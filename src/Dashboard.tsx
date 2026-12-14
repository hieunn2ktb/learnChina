import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { lessons, Lesson, unitTitles } from './content';
import { dayKey, Progress, streak } from './progress';
import { Bar, Button, c, Chip, Icon, IconName, Tile, ui } from './ui';

const panda = require('../assets/panda.png');

export type Page = 'learn' | 'pinyin' | 'review' | 'listen' | 'chat' | 'read' | 'write' | 'ai' | 'stats';
export const nav: { id: Page; label: string; short: string; icon: IconName }[] = [
  { id: 'learn', label: 'Lộ trình học', short: 'Học', icon: 'book-outline' },
  { id: 'pinyin', label: 'Pinyin & thanh điệu', short: 'Pinyin', icon: 'musical-notes-outline' },
  { id: 'review', label: 'Ôn tập flashcard', short: 'Ôn tập', icon: 'albums-outline' },
  { id: 'listen', label: 'Luyện nghe AI', short: 'Nghe AI', icon: 'headset-outline' },
  { id: 'chat', label: 'Luyện nói AI Gemini', short: 'Nói AI', icon: 'chatbubbles-outline' },
  { id: 'read', label: 'Luyện đọc hiểu', short: 'Đọc', icon: 'reader-outline' },
  { id: 'write', label: 'Luyện viết', short: 'Viết', icon: 'brush-outline' },
  { id: 'ai', label: 'Google AI Studio', short: 'AI', icon: 'sparkles-outline' },
  { id: 'stats', label: 'Tiến độ của bạn', short: 'Tiến độ', icon: 'stats-chart-outline' },
];

export function Brand() {
  return <View style={[ui.row, { gap: 11 }]}>
    <View style={styles.brandLogo}><Text style={{ fontSize: 26, fontWeight: '700', color: c.white }}>汉</Text></View>
    <View>
      <Text style={{ color: c.ink, fontSize: 23, fontWeight: '900', letterSpacing: -.8, lineHeight: 26 }}>Hanzi<Text style={{ color: '#29946a' }}>.</Text></Text>
      <Text style={{ color: c.muted, fontSize: 11, fontWeight: '600', lineHeight: 15 }}>Học tiếng Trung</Text>
    </View>
  </View>;
}

export function ReviewCount({ progress }: { progress: Progress }) {
  return Object.values(progress.reviews).filter(entry => entry.due <= dayKey()).length;
}

export function StatsPanel({ progress, go }: { progress: Progress; go: (page: Page) => void }) {
  const xp = progress.days[dayKey()]?.xp ?? 0;
  const checked = streak(progress.days);
  const hsk1 = lessons.filter(lesson => lesson.level === 1 && lesson.id in progress.lessons).length;
  return <View style={styles.statsColumn}>
    <View style={[ui.card, { gap: 17 }]}>
      <View style={ui.between}>
        <Text style={ui.h3}>Mục tiêu hôm nay</Text>
        <Tile name="flag-outline" size={34} />
      </View>
      <View style={[ui.row, { gap: 7, alignItems: 'baseline' }]}>
        <Text style={{ fontSize: 27, fontWeight: '800', color: c.ink }}>{xp}</Text>
        <Text style={ui.small}>/ 20 XP</Text>
      </View>
      <Bar value={Math.min(xp / 20, 1)} />
      <Text style={ui.small}>{xp >= 20 ? 'Bạn đã đạt mục tiêu hôm nay!' : 'Hoàn thành một bài để đạt mục tiêu.'}</Text>
    </View>
    <View style={[ui.card, { gap: 16 }]}>
      <View style={ui.between}>
        <Text style={ui.h3}>Chuỗi ngày học</Text>
        <Tile name="flame" size={34} bg={c.peach} color={c.orange} />
      </View>
      <View style={[ui.row, { gap: 7, alignItems: 'baseline' }]}>
        <Text style={{ fontSize: 27, fontWeight: '800', color: c.ink }}>{checked}</Text>
        <Text style={ui.small}>ngày liên tiếp</Text>
      </View>
      <Week progress={progress} />
    </View>
    <View style={[ui.card, { gap: 14 }]}>
      <View style={ui.between}>
        <Text style={ui.h3}>Tiến độ HSK 1</Text>
        <Tile name="ribbon-outline" size={34} bg={c.lavender} color={c.purple} />
      </View>
      <View style={ui.between}><Text style={ui.small}>{hsk1}/10 bài hoàn thành</Text><Text style={[ui.small, { color: c.green, fontWeight: '800' }]}>{hsk1 * 10}%</Text></View>
      <Bar value={hsk1 / 10} />
      <Pressable accessibilityRole="button" onPress={() => go('stats')} style={[ui.row, { gap: 6, alignSelf: 'flex-start', minHeight: 29 }]}>
        <Text style={{ color: c.green, fontWeight: '700', fontSize: 13 }}>Xem tiến độ</Text>
        <Icon name="arrow-forward" size={15} color={c.green} />
      </Pressable>
    </View>
  </View>;
}

export function Week({ progress }: { progress: Progress }) {
  const now = new Date();
  const monday = (now.getDay() + 6) % 7;
  const labels = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
  return <View style={ui.between}>{labels.map((label, index) => {
    const active = Boolean(progress.days[dayKey(now, index - monday)]?.sessions);
    const today = index === monday;
    return <View key={label} style={{ flex: 1, alignItems: 'center', gap: 7 }}>
      <Text style={[ui.small, today && { color: c.green, fontWeight: '800' }]}>{label}</Text>
      <View accessibilityLabel={`${label}${today ? ', hôm nay' : ''}${active ? ', đã học' : ''}`}
        style={[styles.day, active && { backgroundColor: c.green }, today && !active && { borderColor: '#a8d4b8', borderWidth: 1 }]}>
        {active ? <Icon name="checkmark" size={14} color={c.white} /> : <View style={styles.dayDot} />}
      </View>
    </View>;
  })}</View>;
}

export function Dashboard({ progress, wide, go, onLesson, level, setLevel, aiConfigured = false }: {
  progress: Progress; wide: boolean; go: (page: Page) => void; onLesson: (lesson: Lesson) => void; level: number; setLevel: (level: number) => void; aiConfigured?: boolean;
}) {
  const group = lessons.filter(lesson => lesson.level === level);
  const next = group.find(lesson => !(lesson.id in progress.lessons));
  const nextLesson = lessons.find(lesson => lesson.level === 1 && !(lesson.id in progress.lessons));
  const due = ReviewCount({ progress });
  const startWithPinyin = !progress.pinyinReady && !Object.keys(progress.lessons).length;
  const heroLabel = startWithPinyin ? 'Bắt đầu với Pinyin' : nextLesson ? 'Tiếp tục học' : 'Ôn tập ngay';
  return <View style={{ gap: 26 }}>
    <View style={[styles.hero, { minHeight: wide ? 248 : 238 }]}>
      <View pointerEvents="none" style={styles.heroRingOuter} />
      <View pointerEvents="none" style={styles.heroRingInner} />
      <View pointerEvents="none" style={styles.heroDots}>
        {Array.from({ length: 24 }, (_, i) => <View key={i} style={styles.heroDot} />)}
      </View>
      <Image source={panda} resizeMode="contain" accessibilityIgnoresInvertColors
        style={[styles.heroImage, wide ? { width: 246, height: 226, right: '6%', bottom: 11 } : { width: 157, height: 157, bottom: 7, right: -4 }]} />
      <View style={{ gap: 9, maxWidth: wide ? '66%' : '78%', alignSelf: 'flex-start', zIndex: 1 }}>
        <View style={styles.heroBadge}><Icon name="sparkles" size={12} color="#c4f4cf" /><Text style={styles.heroBadgeText}>HÀNH TRÌNH TIẾNG TRUNG</Text></View>
        <Text accessibilityRole="header" style={[styles.heroTitle, { fontSize: wide ? 42 : 31, lineHeight: wide ? 48 : 36 }]}>你好, xin chào!</Text>
        <Text style={[styles.heroSubtitle, { maxWidth: wide ? 400 : 210 }]}>Sẵn sàng học tiếng Trung hôm nay chưa?</Text>
        <View style={[ui.wrap, { marginTop: 8 }]}>
          <Button title={heroLabel} icon="play" onPress={() => {
            if (startWithPinyin) go('pinyin');
            else if (nextLesson) onLesson(nextLesson);
            else go('review');
          }}
            style={{ backgroundColor: '#f3fff3' }} variant="secondary" />
          <Button title="Nói chuyện với AI" icon="mic-outline" onPress={() => go('chat')}
            style={{ backgroundColor: '#ffffff24' }} variant="primary" />
        </View>
      </View>
    </View>
    <View style={{ flexDirection: wide ? 'row' : 'column', alignItems: 'stretch', gap: 22 }}>
      <View style={{ flex: 1, minWidth: 0, gap: 16 }}>
        <View style={[ui.between, { flexWrap: 'wrap' }]}>
          <View style={{ gap: 3 }}>
            <Text accessibilityRole="header" style={ui.h2}>Lộ trình của bạn</Text>
            <Text style={ui.body}>Chọn cấp độ và học theo từng bài.</Text>
          </View>
          <View style={[ui.row, styles.courseBadge]}><Icon name="school-outline" size={16} color={c.green} /><Text style={{ color: c.green, fontSize: 12, fontWeight: '800' }}>HSK {level}</Text></View>
        </View>
        <View style={ui.wrap}>{unitTitles.map((title, index) => <Chip key={title} label={`HSK ${index + 1}`} compact={!wide} active={level === index + 1} onPress={() => setLevel(index + 1)} />)}</View>
        <View style={styles.unit}>
          <Tile name="compass-outline" size={44} bg="#d8eee0" />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[ui.label, { fontSize: 10, letterSpacing: 1.25 }]}>{level === 1 ? 'CHỦ ĐỀ 01' : `BÀI MẪU HSK ${level}`}</Text>
            <Text style={ui.h3}>{unitTitles[level - 1]}</Text>
          </View>
          <Text style={[ui.small, { color: c.green, fontWeight: '700' }]}>{group.length} bài</Text>
        </View>
        <View style={{ gap: 9 }}>
          {group.map((lesson, index) => {
            const done = lesson.id in progress.lessons;
            const current = lesson.id === next?.id;
            return <Pressable key={lesson.id} accessibilityRole="button" onPress={() => onLesson(lesson)}
              style={({ pressed }) => [styles.lesson, current && styles.lessonCurrent, pressed && { backgroundColor: c.pale }]}>
              <Tile name={done ? 'checkmark' : lesson.icon as IconName} bg={current ? c.green : done ? c.mint : '#edf2ed'} color={current ? c.white : done ? c.green : c.muted} size={43} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[ui.small, { color: current ? c.green : c.faint, fontSize: 10, fontWeight: '800', letterSpacing: 1 }]}>BÀI {String(index + 1).padStart(2, '0')}{done ? ' · ĐÃ HỌC' : ''}</Text>
                <Text style={ui.h3}>{lesson.title}</Text>
                <Text style={ui.small}>{lesson.subtitle}</Text>
              </View>
              <Icon name={current ? 'arrow-forward-circle' : 'chevron-forward'} size={current ? 25 : 16} color={current ? c.green : c.faint} />
            </Pressable>;
          })}
        </View>
      </View>
      <View style={wide ? { width: 282, gap: 14 } : { gap: 14 }}>
        <StatsPanel progress={progress} go={go} />
        <Pressable accessibilityRole="button" onPress={() => go('review')} style={[ui.card, ui.row, { gap: 11, padding: 14 }]}>
          <Tile name="albums-outline" size={37} bg={c.lavender} color={c.purple} />
          <View style={{ flex: 1 }}><Text style={ui.h3}>Ôn tập flashcard</Text><Text style={ui.small}>{due ? `${due} thẻ đến hạn` : 'Chưa có thẻ đến hạn'}</Text></View>
          <Icon name="chevron-forward" size={17} color={c.faint} />
        </Pressable>
        <View style={[ui.card, { gap: 12, padding: 15 }]}>
          <Pressable accessibilityRole="button" onPress={() => go('ai')} style={[ui.row, { gap: 10 }]}>
            <Tile name="sparkles-outline" size={36} bg={aiConfigured ? c.mint : c.peach} color={aiConfigured ? c.green : c.orange} />
            <View style={{ flex: 1 }}>
              <Text style={ui.h3}>Gia sư AI Studio</Text>
              <Text style={ui.small}>{aiConfigured ? 'Đã kết nối · 4 kỹ năng AI' : 'Chưa gắn API Key'}</Text>
            </View>
            <Icon name="chevron-forward" size={16} color={c.faint} />
          </Pressable>
          <View style={ui.wrap}>
            <Chip label="Nghe" compact onPress={() => go('listen')} />
            <Chip label="Nói" compact onPress={() => go('chat')} />
            <Chip label="Đọc" compact onPress={() => go('read')} />
            <Chip label="Viết" compact onPress={() => go('write')} />
          </View>
        </View>
      </View>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  brandLogo: { width: 42, height: 42, borderRadius: 13, backgroundColor: c.green, alignItems: 'center', justifyContent: 'center' },
  hero: { backgroundColor: '#126348', paddingVertical: 27, paddingHorizontal: 24, borderRadius: 23, overflow: 'hidden', justifyContent: 'center' },
  heroImage: { position: 'absolute' },
  heroRingOuter: { position: 'absolute', right: -50, top: -110, height: 400, width: 400, borderRadius: 200, borderWidth: 1, borderColor: '#37876d', backgroundColor: '#196c50' },
  heroRingInner: { position: 'absolute', right: -3, top: -56, height: 300, width: 300, borderRadius: 150, borderWidth: 1, borderColor: '#408a71', backgroundColor: '#207456' },
  heroDots: { position: 'absolute', right: 18, top: 22, width: 56, flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  heroDot: { width: 3, height: 3, borderRadius: 2, backgroundColor: '#79a999' },
  heroBadge: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 20, backgroundColor: '#ffffff1f', paddingHorizontal: 10, paddingVertical: 6 },
  heroBadgeText: { color: '#e3f8e8', fontSize: 9, fontWeight: '800', letterSpacing: 1.1 },
  heroTitle: { color: '#fffef6', fontWeight: '800', letterSpacing: -1.05 },
  heroSubtitle: { color: '#d7f0df', fontSize: 15, lineHeight: 22, fontWeight: '500' },
  courseBadge: { gap: 6, backgroundColor: c.mint, borderRadius: 30, paddingHorizontal: 11, paddingVertical: 7 },
  unit: { flexDirection: 'row', alignItems: 'center', gap: 11, padding: 13, borderRadius: 15, backgroundColor: '#eaf5ed', borderWidth: 1, borderColor: '#dbece0' },
  lesson: { minHeight: 83, flexDirection: 'row', alignItems: 'center', gap: 13, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: c.white, borderRadius: 15, borderWidth: 1, borderColor: c.line },
  lessonCurrent: { borderColor: '#86c6a2', backgroundColor: '#fcfffc' },
  statsColumn: { gap: 13 },
  day: { width: 24, height: 24, borderRadius: 8, backgroundColor: '#edf2ed', alignItems: 'center', justifyContent: 'center' },
  dayDot: { width: 4, height: 4, borderRadius: 3, backgroundColor: '#aabbb0' },
});
