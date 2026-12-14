import React, { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { Exercise, Lesson, Word } from './content';
import { Bar, Button, c, Chip, CircleButton, Heading, Icon, Notice, Speaker, Tile, ui } from './ui';

export function WordCard({ word, saved, save }: { word: Word; saved?: boolean; save?: () => void }) {
  return <View style={[ui.card, { gap: 8 }]}>
    <View style={[ui.between, { alignItems: 'flex-start' }]}>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 29, color: c.ink, fontWeight: '700' }}>{word.hanzi}</Text>
        <Text style={[ui.body, { color: c.green }]}>{word.pinyin}</Text>
        <Text style={ui.text}>{word.meaning}</Text>
      </View>
      <View style={{ alignItems: 'flex-end', gap: 8, flex: .8 }}>
        <Speaker text={word.hanzi} />
        {save && <CircleButton name={saved ? 'bookmark' : 'bookmark-outline'} label={saved ? `Đã lưu ${word.hanzi}` : `Lưu ${word.hanzi} vào flashcard`} onPress={save} />}
      </View>
    </View>
    {word.example && <View style={{ backgroundColor: c.pale, padding: 10, borderRadius: 9 }}><Text style={ui.text}>{word.example}</Text></View>}
  </View>;
}

const stages = ['Từ vựng', 'Ngữ pháp', 'Hội thoại', 'Bài tập'];

export function LessonView({ lesson, saved, save, finish, close }: {
  lesson: Lesson; saved: Record<string, unknown>; save: (word: Word) => void; finish: (score: number) => void; close: () => void;
}) {
  const [stage, setStage] = useState(0);
  const [position, setPosition] = useState(0);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);
  const [attempt, setAttempt] = useState(0);
  return <View style={{ gap: 17, maxWidth: 740, width: '100%', alignSelf: 'center' }}>
    <Button title="Về lộ trình" icon="arrow-back" variant="secondary" onPress={close} />
    <Heading icon="book-outline" title={lesson.title} subtitle={`HSK ${lesson.level} · ${lesson.subtitle}`} />
    <View style={ui.wrap}>{stages.map((name, index) => <Chip key={name} label={name} active={stage === index} onPress={() => setStage(index)} />)}</View>
    {stage === 0 && lesson.words.map(word => <WordCard key={word.hanzi} word={word} saved={Boolean(saved[word.hanzi])} save={() => save(word)} />)}
    {stage === 1 && <View style={[ui.card, { gap: 12 }]}>
      <Text style={ui.h2}>{lesson.grammar.title}</Text><Text style={ui.body}>{lesson.grammar.note}</Text>
      <Notice><Text style={ui.text}>{lesson.grammar.example}</Text></Notice>
    </View>}
    {stage === 2 && lesson.dialogue.map((line, index) => <View key={index} style={[ui.card, ui.between]}>
      <Tile name="person-outline" size={35} bg={index % 2 ? c.lavender : c.mint} color={index % 2 ? c.purple : c.green} />
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={ui.label}>{index % 2 ? 'NGƯỜI B' : 'NGƯỜI A'}</Text>
        <Text style={ui.h3}>{line.hanzi}</Text>
        <Text style={[ui.body, { color: c.green }]}>{line.pinyin}</Text>
        <Text style={ui.body}>{line.meaning}</Text>
      </View>
      <Speaker text={line.hanzi} />
    </View>)}
    {stage < 3 && <Button title={`Tiếp theo · ${stages[stage + 1]}`} icon="arrow-forward" onPress={() => setStage(stage + 1)} />}
    {stage === 3 && (finished ? <Notice>
      <Tile name={score === lesson.exercises.length ? 'trophy-outline' : 'ribbon-outline'} />
      <Text style={ui.h2}>Đã hoàn thành bài!</Text>
      <Text style={ui.body}>{score}/{lesson.exercises.length} câu đúng. Từ vựng đã được thêm vào bộ thẻ ôn tập.</Text>
      <View style={ui.wrap}>
        <Button title="Về lộ trình" onPress={close} />
        <Button title="Làm lại" variant="secondary" onPress={() => {
          setPosition(0); setScore(0); setFinished(false); setAttempt(value => value + 1);
        }} />
      </View>
    </Notice> : <>
      <Bar value={position / lesson.exercises.length} />
      <Text style={ui.label}>CÂU {position + 1} / {lesson.exercises.length}</Text>
      <Question key={`${attempt}:${position}`} exercise={lesson.exercises[position]} last={position + 1 === lesson.exercises.length}
        onNext={correct => {
          const total = score + Number(correct);
          setScore(total);
          if (position + 1 === lesson.exercises.length) {
            finish(total); setFinished(true);
          } else setPosition(position + 1);
        }} />
    </>)}
  </View>;
}

export function Question({ exercise, onNext, last = false }: { exercise: Exercise; onNext: (correct: boolean) => void; last?: boolean }) {
  const [answer, setAnswer] = useState('');
  const [order, setOrder] = useState<number[]>([]);
  const [checked, setChecked] = useState(false);
  const response = exercise.type === 'order' ? order.map(index => exercise.tokens[index]).join('') : answer.trim();
  const correct = response.normalize('NFC') === exercise.answer.normalize('NFC');
  const canCheck = exercise.type === 'order' ? order.length === exercise.tokens.length : Boolean(response);
  return <View style={[ui.card, { gap: 15 }]}>
    <Text accessibilityRole="header" style={ui.h3}>{exercise.prompt}</Text>
    {exercise.type === 'listen' && exercise.audio && <Speaker text={exercise.audio} />}
    {(exercise.type === 'choice' || exercise.type === 'listen') && <View style={{ gap: 8 }}>
      {exercise.options.map(option => <Pressable accessibilityRole="button" accessibilityState={{ selected: answer === option }} disabled={checked} key={option} onPress={() => setAnswer(option)}
        style={{ borderWidth: 1, borderColor: answer === option ? '#74b991' : c.line, borderRadius: 11, padding: 13, backgroundColor: answer === option ? c.mint : c.white }}>
        <Text style={ui.text}>{option}</Text>
      </Pressable>)}
    </View>}
    {exercise.type === 'blank' && <TextInput accessibilityLabel="Chữ Hán cần điền" placeholder="Nhập chữ Hán còn thiếu" placeholderTextColor={c.faint} value={answer} onChangeText={setAnswer}
      editable={!checked} style={ui.input} autoCorrect={false} />}
    {exercise.type === 'order' && <>
      <View style={[ui.wrap, { minHeight: 54, padding: 9, backgroundColor: c.pale, borderRadius: 10 }]}>
        {order.length === 0 && <Text style={ui.small}>Câu của bạn</Text>}
        {order.map(index => <Chip key={index} label={exercise.tokens[index]} onPress={() => !checked && setOrder(value => value.filter(item => item !== index))} active />)}
      </View>
      <View style={ui.wrap}>{exercise.tokens.map((token, index) => !order.includes(index) && <Chip key={index} label={token} onPress={() => !checked && setOrder(value => [...value, index])} />)}</View>
    </>}
    {checked && <View accessibilityLiveRegion="polite" style={[ui.row, { gap: 8 }]}>
      <Icon name={correct ? 'checkmark-circle' : 'information-circle'} color={correct ? c.green : c.red} size={20} />
      <Text style={[ui.text, { flex: 1, color: correct ? c.green : c.red }]}>{correct ? 'Chính xác!' : `Đáp án: ${exercise.answer}`}</Text>
    </View>}
    {checked ? <Button title={last ? 'Hoàn thành' : 'Câu tiếp theo'} onPress={() => onNext(correct)} icon="arrow-forward" />
      : <Button title="Kiểm tra" disabled={!canCheck} onPress={() => setChecked(true)} />}
  </View>;
}
