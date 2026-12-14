export type Word = { hanzi: string; pinyin: string; meaning: string; example?: string };
export type Line = { hanzi: string; pinyin: string; meaning: string };
export type Exercise =
  | { type: 'choice' | 'listen'; prompt: string; options: string[]; answer: string; audio?: string }
  | { type: 'blank'; prompt: string; answer: string }
  | { type: 'order'; prompt: string; tokens: string[]; answer: string };

export type Lesson = {
  id: string;
  level: number;
  title: string;
  subtitle: string;
  icon: string;
  words: Word[];
  grammar: { title: string; note: string; example: string };
  dialogue: Line[];
  exercises: Exercise[];
};

type WordRow = [string, string, string, string];
type LineRow = [string, string, string];

function lesson(
  level: number, number: number, title: string, subtitle: string, icon: string,
  vocabulary: WordRow[], grammar: [string, string, string], lines: LineRow[],
  blank: [string, string], sequence: string[],
): Lesson {
  const words = vocabulary.map(([hanzi, pinyin, meaning, example]) => ({ hanzi, pinyin, meaning, example }));
  const [first, second, third] = words;
  const options = [first.meaning, second.meaning, third.meaning];
  if (number % 2) options.push(options.shift()!);
  const dialogue = lines.map(([hanzi, pinyin, meaning]) => ({ hanzi, pinyin, meaning }));
  return {
    id: `hsk${level}_${String(number).padStart(2, '0')}`, level, title, subtitle, icon, words,
    grammar: { title: grammar[0], note: grammar[1], example: grammar[2] }, dialogue,
    exercises: [
      { type: 'choice', prompt: `“${first.hanzi}” nghĩa là gì?`, options, answer: first.meaning },
      { type: 'blank', prompt: blank[0], answer: blank[1] },
      { type: 'order', prompt: 'Chạm vào từng cụm từ để sắp xếp thành câu.', tokens: [...sequence].reverse(), answer: sequence.join('') },
      { type: 'listen', prompt: 'Nghe câu và chọn bản dịch đúng.', audio: dialogue[0].hanzi, options: [...dialogue].reverse().map(line => line.meaning), answer: dialogue[0].meaning },
    ],
  };
}

export const lessons = [
  lesson(1, 1, 'Xin chào!', 'Chào hỏi và giới thiệu bản thân', 'chatbubbles-outline',
    [['你好', 'nǐ hǎo', 'xin chào', '你好！我是学生。'], ['谢谢', 'xiè xie', 'cảm ơn', '谢谢你！'], ['再见', 'zài jiàn', 'tạm biệt', '老师，再见！'], ['学生', 'xué sheng', 'học sinh', '我是学生。']],
    ['Giới thiệu với 是', 'Dùng chủ ngữ + 是 + danh từ để giới thiệu tên, nghề nghiệp hoặc thân phận.', '我是学生。 · Tôi là học sinh.'],
    [['你好！我是学生。', 'Nǐ hǎo! Wǒ shì xuésheng.', 'Xin chào! Tôi là học sinh.'], ['你好！我是老师。', 'Nǐ hǎo! Wǒ shì lǎoshī.', 'Xin chào! Tôi là giáo viên.'], ['老师，再见！', 'Lǎoshī, zàijiàn!', 'Tạm biệt thầy/cô!']],
    ['我 ___ 学生。 · Tôi là học sinh.', '是'], ['我', '是', '学生']),
  lesson(1, 2, 'Bạn tên gì?', 'Hỏi tên và làm quen', 'person-outline',
    [['叫', 'jiào', 'tên là', '我叫小明。'], ['什么', 'shén me', 'cái gì', '你叫什么名字？'], ['名字', 'míng zi', 'tên', '我的名字是小明。'], ['你', 'nǐ', 'bạn', '你好吗？']],
    ['Câu hỏi với 什么', 'Đặt 什么 ngay tại vị trí của thông tin cần hỏi. Trong ví dụ này, 什么 đứng trước 名字.', '你叫什么名字？ · Bạn tên gì?'],
    [['你叫什么名字？', 'Nǐ jiào shénme míngzi?', 'Bạn tên gì?'], ['我叫小明。你呢？', 'Wǒ jiào Xiǎomíng. Nǐ ne?', 'Tôi tên Tiểu Minh. Còn bạn?']],
    ['我 ___ 小明。 · Tôi tên là Tiểu Minh.', '叫'], ['你', '叫', '什么', '名字']),
  lesson(1, 3, 'Đếm cùng mình', 'Số đếm và tuổi', 'calculator-outline',
    [['三', 'sān', 'ba', '我有三本书。'], ['十', 'shí', 'mười', '我十岁。'], ['岁', 'suì', 'tuổi', '你几岁？'], ['几', 'jǐ', 'mấy', '你几岁？']],
    ['Nói tuổi', 'Đặt 岁 sau số đếm để nói tuổi. 十三 là mười ba, còn 三十 là ba mươi.', '我十三岁。 · Tôi 13 tuổi.'],
    [['你几岁？', 'Nǐ jǐ suì?', 'Bạn mấy tuổi?'], ['我十三岁。', 'Wǒ shísān suì.', 'Tôi 13 tuổi.']],
    ['我十三 ___。 · Tôi 13 tuổi.', '岁'], ['我', '十三', '岁']),
  lesson(1, 4, 'Gia đình của mình', 'Các thành viên trong gia đình', 'people-outline',
    [['妈妈', 'mā ma', 'mẹ', '这是我妈妈。'], ['爸爸', 'bà ba', 'bố', '我爸爸是老师。'], ['家', 'jiā', 'nhà, gia đình', '我家有三口人。'], ['有', 'yǒu', 'có', '我有一个姐姐。']],
    ['Sở hữu với 的', 'Đặt 的 giữa người sở hữu và danh từ. Với người thân, có thể lược bỏ 的 trong cách nói thường ngày.', '这是我的妈妈。 · Đây là mẹ tôi.'],
    [['这是谁？', 'Zhè shì shéi?', 'Đây là ai?'], ['这是我的妈妈。', 'Zhè shì wǒ de māma.', 'Đây là mẹ tôi.']],
    ['这 ___ 我的妈妈。 · Đây là mẹ tôi.', '是'], ['这', '是', '我', '的', '妈妈']),
  lesson(1, 5, 'Hôm nay thứ mấy?', 'Ngày trong tuần và thời gian', 'calendar-outline',
    [['今天', 'jīn tiān', 'hôm nay', '今天是星期一。'], ['明天', 'míng tiān', 'ngày mai', '明天我去学校。'], ['星期', 'xīng qī', 'tuần', '今天星期几？'], ['昨天', 'zuó tiān', 'hôm qua', '昨天我在家。']],
    ['Thứ trong tuần', 'Dùng 星期 + số từ 一 đến 六. Chủ nhật thường gọi là 星期天 hoặc 星期日.', '今天是星期一。 · Hôm nay là thứ Hai.'],
    [['今天星期几？', 'Jīntiān xīngqī jǐ?', 'Hôm nay là thứ mấy?'], ['今天是星期一。', 'Jīntiān shì xīngqīyī.', 'Hôm nay là thứ Hai.']],
    ['今天是 ___ 一。 · Hôm nay là thứ Hai.', '星期'], ['今天', '是', '星期一']),
  lesson(1, 6, 'Mình muốn uống trà', 'Gọi món và nói điều mình muốn', 'cafe-outline',
    [['茶', 'chá', 'trà', '我想喝茶。'], ['水', 'shuǐ', 'nước', '请给我一杯水。'], ['喝', 'hē', 'uống', '你喝什么？'], ['想', 'xiǎng', 'muốn', '我想吃米饭。']],
    ['Nói mong muốn với 想', 'Đặt 想 trước động từ chính để diễn đạt điều bạn muốn làm.', '我想喝茶。 · Tôi muốn uống trà.'],
    [['你想喝什么？', 'Nǐ xiǎng hē shénme?', 'Bạn muốn uống gì?'], ['我想喝茶。', 'Wǒ xiǎng hē chá.', 'Tôi muốn uống trà.']],
    ['我想 ___ 茶。 · Tôi muốn uống trà.', '喝'], ['我', '想', '喝', '茶']),
  lesson(1, 7, 'Bao nhiêu tiền?', 'Hỏi giá khi mua sắm', 'cart-outline',
    [['多少', 'duō shao', 'bao nhiêu', '这个多少钱？'], ['钱', 'qián', 'tiền', '我没有钱。'], ['块', 'kuài', 'tệ (khẩu ngữ)', '十块。'], ['买', 'mǎi', 'mua', '我想买书。']],
    ['Hỏi giá với 多少钱', 'Đặt tên món hàng trước 多少钱. Trong lời nói thường ngày, 块 chỉ đơn vị nhân dân tệ.', '这本书多少钱？ · Sách này bao nhiêu tiền?'],
    [['这个多少钱？', 'Zhège duōshao qián?', 'Cái này bao nhiêu tiền?'], ['这个十块。', 'Zhège shí kuài.', 'Cái này 10 tệ.']],
    ['这个 ___ 钱？ · Cái này bao nhiêu tiền?', '多少'], ['这个', '多少', '钱']),
  lesson(1, 8, 'Bạn đang ở đâu?', 'Nói về vị trí và nơi chốn', 'location-outline',
    [['在', 'zài', 'ở', '我在学校。'], ['学校', 'xué xiào', 'trường học', '我去学校。'], ['哪儿', 'nǎr', 'ở đâu', '你在哪儿？'], ['去', 'qù', 'đi', '我去商店。']],
    ['Vị trí với 在', 'Dùng 在 trước địa điểm để nói ai đó đang ở đâu.', '我在学校。 · Tôi đang ở trường.'],
    [['你在哪儿？', 'Nǐ zài nǎr?', 'Bạn đang ở đâu?'], ['我在学校。', 'Wǒ zài xuéxiào.', 'Tôi đang ở trường.']],
    ['我 ___ 学校。 · Tôi đang ở trường.', '在'], ['我', '在', '学校']),
  lesson(1, 9, 'Trời đẹp quá!', 'Nói về thời tiết', 'sunny-outline',
    [['天气', 'tiān qì', 'thời tiết', '今天天气很好。'], ['热', 'rè', 'nóng', '今天很热。'], ['冷', 'lěng', 'lạnh', '昨天很冷。'], ['下雨', 'xià yǔ', 'mưa', '今天下雨了。']],
    ['Tính từ với 很', 'Trong câu miêu tả cơ bản, 很 thường đứng trước tính từ. Tùy ngữ cảnh, 很 có thể chỉ nối chủ ngữ và tính từ hoặc nhấn mạnh mức độ.', '今天很热。 · Hôm nay trời nóng.'],
    [['今天天气怎么样？', 'Jīntiān tiānqì zěnmeyàng?', 'Thời tiết hôm nay thế nào?'], ['今天很热。', 'Jīntiān hěn rè.', 'Hôm nay trời nóng.']],
    ['今天很 ___。 · Hôm nay trời nóng.', '热'], ['今天', '很', '热']),
  lesson(1, 10, 'Cuối tuần vui vẻ', 'Chia sẻ sở thích và kế hoạch', 'heart-outline',
    [['喜欢', 'xǐ huan', 'thích', '我喜欢看电影。'], ['电影', 'diàn yǐng', 'phim', '我们去看电影。'], ['看', 'kàn', 'xem, nhìn', '我看书。'], ['一起', 'yì qǐ', 'cùng nhau', '我们一起去吧。']],
    ['Nói về sở thích', 'Sau 喜欢 có thể là danh từ hoặc một cụm động từ. Ví dụ, 看电影 là xem phim.', '我喜欢看电影。 · Tôi thích xem phim.'],
    [['你喜欢做什么？', 'Nǐ xǐhuan zuò shénme?', 'Bạn thích làm gì?'], ['我喜欢看电影。', 'Wǒ xǐhuan kàn diànyǐng.', 'Tôi thích xem phim.']],
    ['我 ___ 看电影。 · Tôi thích xem phim.', '喜欢'], ['我', '喜欢', '看', '电影']),
  lesson(2, 1, 'Đi nhanh hơn một chút', 'So sánh hai phương tiện', 'train-outline',
    [['快', 'kuài', 'nhanh', '地铁很快。'], ['比', 'bǐ', 'hơn (so sánh)', '地铁比公交车快。'], ['地铁', 'dì tiě', 'tàu điện ngầm', '我坐地铁去上班。']],
    ['So sánh với 比', 'Dùng A + 比 + B + tính từ để nói A có mức độ cao hơn B.', '地铁比公交车快。 · Tàu điện ngầm nhanh hơn xe buýt.'],
    [['地铁比公交车快吗？', 'Dìtiě bǐ gōngjiāochē kuài ma?', 'Tàu điện ngầm nhanh hơn xe buýt à?'], ['对，我们坐地铁吧。', 'Duì, wǒmen zuò dìtiě ba.', 'Đúng, mình đi tàu điện ngầm nhé.']],
    ['地铁 ___ 公交车快。 · Tàu điện ngầm nhanh hơn xe buýt.', '比'], ['地铁', '比', '公交车', '快']),
  lesson(3, 1, 'Đổi lịch hẹn', 'Giải thích lý do và hẹn lại', 'time-outline',
    [['会议', 'huì yì', 'cuộc họp', '我下午有一个会议。'], ['因为', 'yīn wèi', 'vì', '因为下雨，我不去了。'], ['所以', 'suǒ yǐ', 'vì vậy', '我很忙，所以不能去。']],
    ['Nối nguyên nhân và kết quả', 'Dùng 因为 + nguyên nhân, 所以 + kết quả. Trong hội thoại, có thể lược bỏ một từ nối khi ý đã rõ.', '因为有会议，所以我不能来。 · Vì có cuộc họp nên tôi không đến được.'],
    [['你下午能来吗？', 'Nǐ xiàwǔ néng lái ma?', 'Chiều nay bạn đến được không?'], ['因为有会议，所以我不能来。', 'Yīnwèi yǒu huìyì, suǒyǐ wǒ bù néng lái.', 'Vì có cuộc họp nên tôi không đến được.']],
    ['因为有会议，___ 我不能来。 · Vì có cuộc họp nên tôi không đến được.', '所以'], ['因为', '有会议', '，', '所以', '我不能来']),
  lesson(4, 1, 'Kế hoạch đi chơi', 'Đề xuất phương án dự phòng', 'map-outline',
    [['建议', 'jiàn yì', 'đề xuất', '我建议坐火车。'], ['即使', 'jí shǐ', 'ngay cả khi', '即使下雨，我们也去。'], ['取消', 'qǔ xiāo', 'hủy', '活动取消了吗？']],
    ['Giả định với 即使…也…', 'Dùng 即使 trước tình huống giả định và 也 để báo rằng kết quả vẫn xảy ra.', '即使下雨，我们也去。 · Ngay cả khi trời mưa, chúng tôi vẫn đi.'],
    [['下雨的话，活动会取消吗？', 'Xiàyǔ de huà, huódòng huì qǔxiāo ma?', 'Nếu trời mưa thì sự kiện có bị hủy không?'], ['即使下雨，我们也去。', 'Jíshǐ xiàyǔ, wǒmen yě qù.', 'Ngay cả khi trời mưa, chúng tôi vẫn đi.']],
    ['___ 下雨，我们也去。 · Ngay cả khi trời mưa, chúng tôi vẫn đi.', '即使'], ['即使', '下雨', '，', '我们', '也去']),
  lesson(5, 1, 'Thói quen xanh', 'Nêu biện pháp và lợi ích', 'leaf-outline',
    [['资源', 'zī yuán', 'tài nguyên', '我们应该节约资源。'], ['措施', 'cuò shī', 'biện pháp', '学校采取了新措施。'], ['减少', 'jiǎn shǎo', 'giảm bớt', '我们可以减少浪费。']],
    ['Diễn đạt phương tiện với 通过', 'Dùng 通过 + hành động hoặc phương tiện để giải thích cách đạt kết quả.', '通过分类回收，我们可以减少浪费。 · Qua việc phân loại để tái chế, chúng ta có thể giảm lãng phí.'],
    [['我们怎样才能减少浪费？', 'Wǒmen zěnyàng cái néng jiǎnshǎo làngfèi?', 'Làm thế nào để giảm lãng phí?'], ['我们可以先做好垃圾分类。', 'Wǒmen kěyǐ xiān zuò hǎo lājī fēnlèi.', 'Trước hết chúng ta có thể phân loại rác cho tốt.']],
    ['我们应该节约 ___。 · Chúng ta nên tiết kiệm tài nguyên.', '资源'], ['我们', '应该', '节约', '资源']),
  lesson(6, 1, 'Đánh giá một lập luận', 'Trình bày ý kiến có điều kiện', 'reader-outline',
    [['论据', 'lùn jù', 'luận cứ', '这项论据很有说服力。'], ['局限', 'jú xiàn', 'hạn chế', '这项研究有一定的局限。'], ['严谨', 'yán jǐn', 'chặt chẽ', '他的推理十分严谨。']],
    ['Bổ sung khía cạnh với 与此同时', 'Dùng 与此同时 để chuyển sang một sự việc diễn ra đồng thời hoặc thêm một khía cạnh vào lập luận.', '论据很有说服力。与此同时，我们也要考虑它的局限。 · Luận cứ khá thuyết phục. Đồng thời, ta cũng cần xem xét các hạn chế của nó.'],
    [['你如何评价这项论据？', 'Nǐ rúhé píngjià zhè xiàng lùnjù?', 'Bạn đánh giá luận cứ này thế nào?'], ['论据很有说服力，但我们也要考虑它的局限。', 'Lùnjù hěn yǒu shuōfúlì, dàn wǒmen yě yào kǎolǜ tā de júxiàn.', 'Luận cứ khá thuyết phục, nhưng ta cũng cần xem xét hạn chế của nó.']],
    ['他的推理十分 ___。 · Suy luận của anh ấy rất chặt chẽ.', '严谨'], ['他的', '推理', '十分', '严谨']),
];

export const tones = [
  { title: 'Thanh 1', symbol: 'mā', hanzi: '妈', shape: 'Ngang cao', description: 'Giữ giọng cao và đều.', meaning: 'mẹ' },
  { title: 'Thanh 2', symbol: 'má', hanzi: '麻', shape: 'Đi lên', description: 'Nâng giọng từ trung bình lên cao.', meaning: 'cây gai' },
  { title: 'Thanh 3', symbol: 'mǎ', hanzi: '马', shape: 'Hạ rồi lên', description: 'Hạ giọng thấp rồi nâng lên khi đọc riêng.', meaning: 'ngựa' },
  { title: 'Thanh 4', symbol: 'mà', hanzi: '骂', shape: 'Đi xuống', description: 'Hạ giọng nhanh, dứt khoát.', meaning: 'mắng' },
  { title: 'Thanh nhẹ', symbol: 'ma', hanzi: '嘛', shape: 'Nhẹ và ngắn', description: 'Ví dụ: âm cuối trong 妈妈 đọc ngắn và nhẹ.', meaning: 'trợ từ cuối câu' },
];

export const syllableGroups = [
  { title: 'Thanh mẫu', description: 'Âm đầu của âm tiết.', pairs: [
    ['b','八'], ['p','趴'], ['m','妈'], ['f','发'], ['d','搭'], ['t','他'], ['n','拿'], ['l','拉'],
    ['g','哥'], ['k','科'], ['h','喝'], ['j','鸡'], ['q','七'], ['x','西'], ['zh','知'], ['ch','吃'],
    ['sh','诗'], ['r','日'], ['z','资'], ['c','次'], ['s','丝'], ['y','衣'], ['w','乌'],
  ] },
  { title: 'Vận mẫu', description: 'Phần vần của âm tiết.', pairs: [
    ['a','啊'], ['o','哦'], ['e','饿'], ['i','衣'], ['u','乌'], ['ü','鱼'], ['ai','爱'], ['ei','诶'],
    ['ui','对'], ['ao','熬'], ['ou','欧'], ['iu','牛'], ['ie','叶'], ['üe','月'], ['er','儿'],
    ['an','安'], ['en','恩'], ['in','音'], ['un','温'], ['ün','云'], ['ang','昂'], ['eng','灯'],
    ['ing','英'], ['ong','东'], ['ia','鸭'], ['iao','腰'], ['ian','烟'], ['iang','央'], ['iong','用'],
    ['ua','蛙'], ['uo','我'], ['uai','歪'], ['uan','弯'], ['uang','汪'], ['ueng','翁'], ['üan','冤'],
  ] },
];

export const unitTitles = ['Những bước đầu tiên', 'Giao tiếp cơ bản', 'Ứng biến hằng ngày', 'Giao tiếp tự tin', 'Mở rộng vốn từ', 'Lập luận và diễn đạt'];
