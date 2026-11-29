// 英语音频预生成脚本（Edge TTS 预编译方案）
// 用法：node tools/gen-english-audio.mjs
// 输出 assets/audio/english/：
//   letter-a.mp3 … letter-z.mp3   字母名（"A" "B" …）
//   sound-a.mp3 … sound-z.mp3     自然拼读音（/æ/ /b/ …，用近似拼读文本合成）
//   word-apple.mp3 … word-aunt.mp3 60 个单词发音
// 音色：en-US-AnaNeural（微软儿童音色），失败依次回退 Aria / Jenny
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
import { mkdirSync, createWriteStream, statSync } from 'fs';
import { pipeline } from 'stream/promises';
import { Readable } from 'stream';

const OUT_DIR = 'assets/audio/english';
const VOICES = ['en-US-AnaNeural', 'en-US-AriaNeural', 'en-US-JennyNeural'];

// 字母 → [字母名文本, 拼读音候选文本列表]
// 拼读音用近似拼读（如 b → "buh"），TTS 合成不出就依次换下一个候选
const LETTERS = {
  a: ['A', ['ah', 'a as in apple']],
  b: ['B', ['buh', 'b']],
  c: ['C', ['kuh', 'c']],
  d: ['D', ['duh', 'd']],
  e: ['E', ['eh', 'e']],
  f: ['F', ['fuh', 'f']],
  g: ['G', ['guh', 'g']],
  h: ['H', ['huh', 'h']],
  i: ['I', ['ih', 'i']],
  j: ['J', ['juh', 'j']],
  k: ['K', ['kuh', 'k']],
  l: ['L', ['luh', 'l']],
  m: ['M', ['muh', 'm']],
  n: ['N', ['nuh', 'n']],
  o: ['O', ['aw', 'o']],
  p: ['P', ['puh', 'p']],
  q: ['Q', ['kwuh', 'q']],
  r: ['R', ['ruh', 'r']],
  s: ['S', ['sss', 'suh', 's']],
  t: ['T', ['tuh', 't']],
  u: ['U', ['uh', 'u']],
  v: ['V', ['vuh', 'v']],
  w: ['W', ['wuh', 'w']],
  x: ['X', ['kss', 'ks', 'x']],
  y: ['Y', ['yuh', 'y']],
  z: ['Z', ['zuh', 'z']],
};

// 60 个单词（与 js/english-data.js 的 WORDS 保持一致）
const WORDS = [
  'dog', 'cat', 'bird', 'fish', 'panda', 'tiger', 'monkey', 'elephant', 'rabbit', 'duck',
  'apple', 'banana', 'grape', 'orange', 'pear', 'peach', 'watermelon', 'strawberry', 'mango', 'lemon',
  'red', 'blue', 'green', 'yellow', 'purple', 'pink', 'black', 'white', 'brown', 'grey',
  'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
  'eye', 'ear', 'nose', 'mouth', 'hand', 'foot', 'arm', 'leg', 'finger', 'hair',
  'dad', 'mom', 'brother', 'sister', 'grandpa', 'grandma', 'baby', 'family', 'uncle', 'aunt',
];

/** 构建清单：键=文件名，值=候选文本数组 */
const ITEMS = {};
for (const [letter, [name, sounds]] of Object.entries(LETTERS)) {
  ITEMS[`letter-${letter}`] = [name];
  ITEMS[`sound-${letter}`] = sounds;
}
for (const w of WORDS) ITEMS[`word-${w}`] = [w];

mkdirSync(OUT_DIR, { recursive: true });

const tts = new MsEdgeTTS();
let voice = null;
for (const v of VOICES) {
  try {
    await tts.setMetadata(v, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
    voice = v;
    break;
  } catch { /* 试下一个音色 */ }
}
if (!voice) { console.error('无可用英文音色'); process.exit(1); }
console.log('voice =', voice);

let ok = 0;
const failed = [];
for (const [name, candidates] of Object.entries(ITEMS)) {
  const file = `${OUT_DIR}/${name}.mp3`;
  let done = false;
  for (const text of candidates) {
    try {
      const { audioStream } = await tts.toStream(text);
      await pipeline(Readable.from(audioStream), createWriteStream(file));
      if (statSync(file).size > 1024) {
        ok++;
        done = true;
        break;
      }
    } catch { /* 换下一个候选 */ }
  }
  console.log(done ? '✓' : '✗', name, '←', candidates[0]);
  if (!done) failed.push(name);
}
await tts.close();
console.log(`done: ${ok}/${Object.keys(ITEMS).length} files${failed.length ? '，FAILED: ' + failed.join(', ') : ''}`);
