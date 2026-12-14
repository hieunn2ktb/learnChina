import React, { useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StatusBar, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import type { ScrollViewInstance } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { useAiConfig } from './ai';
import { AiSettings } from './AiSettings';
import { Chat } from './Chat';
import { Lesson } from './content';
import { Brand, Dashboard, nav, Page } from './Dashboard';
import { LessonView } from './LessonView';
import { Listening } from './Listening';
import { Pinyin, ReviewPage, Statistics } from './Practice';
import { activity, addWord, finishLesson, gradeWord, streak, useProgress } from './progress';
import { Reading } from './Reading';
import { c, Icon, ui } from './ui';
import { Writing } from './Writing';

export default function App() {
  return <SafeAreaProvider><AppContent /></SafeAreaProvider>;
}

function AppContent() {
  const { width } = useWindowDimensions();
  const desktop = width >= 850;
  const expanded = width >= 1070;
  const [page, setPage] = useState<Page>('learn');
  const [lesson, setLesson] = useState<Lesson>();
  const [menu, setMenu] = useState(false);
  const [dashboardKey, setDashboardKey] = useState(0);
  const { progress, ready, error, update } = useProgress();
  const { config: aiConfig, saveConfig: saveAiConfig, configured: aiConfigured } = useAiConfig();
  const main = useRef<ScrollViewInstance>(null);
  const [level, setLevel] = useState(1);
  const scrollTop = () => main.current?.scrollTo({ y: 0, animated: false });
  const go = (destination: Page) => {
    if (destination === 'learn' && page !== 'learn') setDashboardKey(value => value + 1);
    setPage(destination);
    setLesson(undefined);
    setMenu(false);
    scrollTop();
  };
  const practice = () => update(value => activity(value, 1));
  const saveWord = (word: Parameters<typeof addWord>[1]) => update(value => addWord(value, word));
  const label = nav.find(item => item.id === page)?.label ?? '';
  const bottom = (['learn', 'listen', 'chat', 'read'] as Page[]).map(id => nav.find(item => item.id === id)!);
  const moreItems = (['pinyin', 'review', 'write', 'ai', 'stats'] as Page[]).map(id => nav.find(item => item.id === id)!);

  return <SafeAreaView style={styles.root} edges={['top', 'right', 'bottom', 'left']}>
    <StatusBar barStyle="dark-content" />
    {desktop && <View style={styles.sidebar}>
      <Pressable accessibilityRole="button" accessibilityLabel="Hanzi · Về lộ trình" onPress={() => go('learn')} style={{ alignSelf: 'flex-start' }}><Brand /></Pressable>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: 6, paddingTop: 33 }} showsVerticalScrollIndicator={false}>
        <Text style={styles.navLabel}>HỌC TẬP</Text>
        {nav.slice(0, 3).map(item => <NavItem key={item.id} item={item} active={page === item.id} go={go} />)}
        <Text style={[styles.navLabel, { marginTop: 22 }]}>LUYỆN KỸ NĂNG</Text>
        {nav.slice(3, 7).map(item => <NavItem key={item.id} item={item} active={page === item.id} go={go} />)}
        <Text style={[styles.navLabel, { marginTop: 22 }]}>CÁ NHÂN</Text>
        {nav.slice(7).map(item => <NavItem key={item.id} item={item} active={page === item.id} go={go} />)}
      </ScrollView>
      <Pressable accessibilityRole="button" onPress={() => go('ai')} style={styles.profile}>
        <View style={[styles.avatar, !aiConfigured && { backgroundColor: c.peach }]}>
          <Icon name="sparkles" color={aiConfigured ? c.green : c.orange} size={16} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: c.ink, fontWeight: '700', fontSize: 13 }}>Google AI Studio</Text>
          <Text style={ui.small}>{aiConfigured ? aiConfig.model : 'Chưa cấu hình khóa'}</Text>
        </View>
        <Icon name="chevron-forward" color={c.faint} size={14} />
      </Pressable>
    </View>}
    <View style={{ flex: 1, minWidth: 0 }}>
      <View style={[styles.topBar, { paddingHorizontal: desktop ? 32 : 16 }]}>
        <View style={[ui.between, { width: '100%', maxWidth: 1176, alignSelf: 'center' }]}>
          {desktop ? <View style={[ui.row, { gap: 9, flex: 1 }]}>
            <Icon name="grid-outline" size={17} color={c.faint} />
            <Text style={ui.small}>Trang học</Text><Icon name="chevron-forward" size={12} color={c.faint} />
            <Text numberOfLines={1} style={[ui.text, { fontWeight: '700', flexShrink: 1 }]}>{lesson ? lesson.title : label}</Text>
          </View> : <Pressable accessibilityRole="button" accessibilityLabel="Hanzi · Về lộ trình" onPress={() => go('learn')}><Brand /></Pressable>}
          <View style={[ui.row, { gap: 8 }]}>
            <Pressable accessibilityRole="button" accessibilityLabel="Cài đặt Google AI Studio" onPress={() => go('ai')} style={[styles.aiBadge, !aiConfigured && { backgroundColor: c.lavender }]}>
              <Icon name="sparkles" size={15} color={aiConfigured ? c.green : c.purple} />
              <Text style={{ color: aiConfigured ? c.deep : c.purple, fontSize: 12, fontWeight: '800' }}>{aiConfigured ? 'AI Sẵn sàng' : 'Bật AI'}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={streak(progress.days) + ' ngày học liên tiếp. Xem tiến độ'} onPress={() => go('stats')} style={styles.streak}>
              <Icon name="flame" size={17} color={c.orange} /><Text style={{ color: '#a54e17', fontSize: 12, fontWeight: '800' }}>{streak(progress.days)} ngày</Text>
            </Pressable>
          </View>
        </View>
      </View>
      <ScrollView ref={main} style={{ flex: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: desktop ? 32 : 15, paddingTop: desktop ? 25 : 16, paddingBottom: 32 }}>
        <View style={{ width: '100%', maxWidth: 1176, alignSelf: 'center', gap: 13 }}>
          {error && <Text accessibilityLiveRegion="polite" style={[ui.body, { color: c.red }]}>{error}</Text>}
          {!ready ? <ActivityIndicator size="large" color={c.green} /> : <>
            {page === 'learn' && (lesson ? <LessonView key={lesson.id} lesson={lesson} saved={progress.reviews}
              save={saveWord}
              finish={score => update(value => finishLesson(value, lesson.id, score, lesson.words))}
              close={() => go('learn')} /> : <Dashboard key={dashboardKey} progress={progress} wide={expanded} go={go}
                level={level} setLevel={setLevel} aiConfigured={aiConfigured} onLesson={item => { setLesson(item); scrollTop(); }} />)}
            {page === 'pinyin' && <Pinyin onPractice={practice} continueToLessons={() => {
              update(value => value.pinyinReady ? value : { ...value, pinyinReady: true });
              go('learn');
            }} />}
            {page === 'listen' && <Listening config={aiConfig} configured={aiConfigured} saved={progress.reviews} save={saveWord} onPractice={practice} openSettings={() => go('ai')} />}
            {page === 'chat' && <Chat config={aiConfig} configured={aiConfigured} saved={progress.reviews} save={saveWord} onPractice={practice} openSettings={() => go('ai')} />}
            {page === 'read' && <Reading config={aiConfig} configured={aiConfigured} saved={progress.reviews} save={saveWord} onPractice={practice} openSettings={() => go('ai')} />}
            {page === 'write' && <Writing config={aiConfig} configured={aiConfigured} saved={progress.reviews} save={saveWord} onPractice={practice} openSettings={() => go('ai')} />}
            {page === 'review' && <ReviewPage progress={progress} grade={(hanzi, remembered) => update(value => gradeWord(value, hanzi, remembered))} go={() => go('learn')} />}
            {page === 'ai' && <AiSettings config={aiConfig} configured={aiConfigured} saveConfig={saveAiConfig} onStartSpeaking={() => go('chat')} />}
            {page === 'stats' && <Statistics progress={progress} go={go} />}
          </>}
        </View>
      </ScrollView>
      {!desktop && <>
        {menu && <View style={styles.moreMenu}>
          {moreItems.map(item => <NavItem key={item.id} item={item} active={page === item.id} go={go} />)}
        </View>}
        <View style={styles.bottomBar}>
          {bottom.map(item => <BottomItem key={item.id} label={item.short} icon={item.icon} active={page === item.id} onPress={() => go(item.id)} />)}
          <BottomItem label="Thêm" icon="ellipsis-horizontal-circle-outline" active={menu || ['pinyin', 'review', 'write', 'ai', 'stats'].includes(page)} onPress={() => setMenu(value => !value)} />
        </View>
      </>}
    </View>
  </SafeAreaView>;
}

function NavItem({ item, active, go }: { item: typeof nav[number]; active: boolean; go: (page: Page) => void }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ selected: active }} onPress={() => go(item.id)}
    style={({ pressed }) => [styles.navRow, active && styles.navActive, pressed && { opacity: .7 }]}>
    <Icon name={item.icon} size={20} color={active ? c.green : c.muted} />
    <Text style={{ flex: 1, fontSize: 14, color: active ? c.deep : c.muted, fontWeight: active ? '800' : '600' }}>{item.label}</Text>
    {active && <View style={styles.activeMark} />}
  </Pressable>;
}

function BottomItem({ icon, label, active, onPress }: { icon: typeof nav[number]['icon']; label: string; active: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ selected: active }} onPress={onPress} style={[styles.bottomItem, active && { backgroundColor: c.mint }]}>
    <Icon name={icon} size={19} color={active ? c.green : c.muted} />
    <Text numberOfLines={1} style={{ fontSize: 10, color: active ? c.green : c.muted, fontWeight: '700' }}>{label}</Text>
  </Pressable>;
}

const styles = StyleSheet.create({
  root: { flex: 1, flexDirection: 'row', backgroundColor: c.page },
  sidebar: { width: 228, backgroundColor: c.white, borderRightWidth: 1, borderColor: c.line, paddingHorizontal: 17, paddingTop: 22, paddingBottom: 17 },
  navLabel: { ...ui.label, fontSize: 10, color: c.faint, marginLeft: 11, marginBottom: 3 },
  navRow: { flexDirection: 'row', alignItems: 'center', gap: 11, minHeight: 43, borderRadius: 10, paddingHorizontal: 11 },
  navActive: { backgroundColor: c.mint },
  activeMark: { width: 6, height: 6, borderRadius: 6, backgroundColor: c.green },
  profile: { flexDirection: 'row', alignItems: 'center', gap: 9, backgroundColor: c.pale, padding: 9, borderRadius: 12, marginTop: 12 },
  avatar: { height: 33, width: 33, borderRadius: 11, backgroundColor: '#dcefe1', alignItems: 'center', justifyContent: 'center' },
  topBar: { paddingVertical: 12, minHeight: 64, backgroundColor: c.white, borderBottomColor: c.line, borderBottomWidth: 1, justifyContent: 'center' },
  aiBadge: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: c.mint, paddingHorizontal: 10, minHeight: 33, borderRadius: 10 },
  streak: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: c.peach, paddingHorizontal: 10, minHeight: 33, borderRadius: 10 },
  bottomBar: { flexDirection: 'row', gap: 4, backgroundColor: c.white, borderTopWidth: 1, borderColor: c.line, padding: 6, paddingBottom: Platform.OS === 'web' ? 8 : 5 },
  bottomItem: { flex: 1, minHeight: 45, justifyContent: 'center', alignItems: 'center', gap: 3, borderRadius: 9 },
  moreMenu: { position: 'absolute', right: 9, left: 9, bottom: 63, padding: 9, backgroundColor: c.white, borderWidth: 1, borderColor: c.line, borderRadius: 15, zIndex: 2, elevation: 5 },
});
