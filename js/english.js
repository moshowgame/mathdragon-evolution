// 英语乐园：左侧学习（字母墙 / 单词卡点读）+ 右侧练习（听发音猜单词 / 猜中文 / 选字母）
// 发音：优先播预编译 MP3（Edge TTS en-US-AnaNeural 预生成 112 个），缺失时回退浏览器 speechSynthesis

import { sfx, speak } from './audio.js';
import { nextPraise } from './praise.js';
import { setMood, playFX } from './dragon.js';
import { recordQuizResult } from './storage.js';
import { LETTERS, WORDS } from './english-data.js';

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);
const rand = (n) => Math.floor(Math.random() * n);
const TOTAL = 10;

let player = null;
let state = null;
let inited = false;
let lastCat = 'animal';

/** 播一个预编译音频（缺失时 TTS 保底） */
function playEn(file, ttsText) {
  try { if (player) player.pause(); } catch { /* 静默 */ }
  player = new Audio(`./assets/audio/english/${file}.mp3`);
  const p = player;
  p.play().catch(() => speak(ttsText, { lang: 'en-US' }));
}

const playWord = (w) => playEn(`word-${w.en}`, w.en);
const playLetterName = (L) => playEn(`letter-${L.l}`, L.u);
const playLetterSound = (L) => playEn(`sound-${L.l}`, L.example);

/** 字母卡点读：字母名 → 拼读音 → 例词，三连播 */
function playLetterChain(L) {
  playLetterName(L);
  setTimeout(() => playLetterSound(L), 1100);
  setTimeout(() => playWord({ en: L.example }), 2400);
}

// ---------- 左侧：学习区 ----------

function renderWall() {
  const wall = $('#en-wall');
  wall.innerHTML = '';
  LETTERS.forEach((L) => {
    const card = document.createElement('button');
    card.className = 'en-letter';
    card.innerHTML = `<span class="en-upper">${L.u}</span><span class="en-lower">${L.l}</span><span class="en-eg">${L.emoji} ${L.example}</span>`;
    card.addEventListener('click', () => {
      sfx.pickup();
      playLetterChain(L);
      [...wall.children].forEach(c => c.classList.remove('speaking'));
      card.classList.add('speaking');
      setTimeout(() => card.classList.remove('speaking'), 3600);
    });
    wall.appendChild(card);
  });
}

function renderCats() {
  const cats = $('#en-cats');
  cats.innerHTML = '';
  Object.entries(WORDS).forEach(([key, cat]) => {
    const tab = document.createElement('button');
    tab.className = 'py-pool-tab';
    tab.textContent = cat.label.replace(/ \S+$/, '');
    tab.dataset.cat = key;
    tab.addEventListener('click', () => {
      lastCat = key;
      [...cats.children].forEach(t => t.classList.toggle('active', t.dataset.cat === key));
      renderWordGrid();
      sfx.pickup();
    });
    cats.appendChild(tab);
  });
  cats.firstChild?.classList.add('active');
}

function renderWordGrid() {
  const grid = $('#en-word-grid');
  grid.innerHTML = '';
  (WORDS[lastCat] || WORDS.animal).items.forEach((w) => {
    const card = document.createElement('button');
    card.className = 'en-word-card';
    card.innerHTML = `<span class="en-word-emoji">${w.emoji}</span><span class="en-word-en">${w.en}</span><span class="en-word-zh">${w.zh}</span><span class="en-word-ipa">${w.ipa}</span>`;
    card.addEventListener('click', () => {
      sfx.pickup();
      playWord(w);
      [...grid.children].forEach(c => c.classList.remove('speaking'));
      card.classList.add('speaking');
      setTimeout(() => card.classList.remove('speaking'), 1600);
    });
    grid.appendChild(card);
  });
}

function switchTab(tab) {
  $('#en-abc').classList.toggle('hidden', tab !== 'abc');
  $('#en-words').classList.toggle('hidden', tab !== 'words');
  $$('#en-learn .en-tab').forEach(t => t.classList.toggle('active', t.dataset.tab === tab));
}

// ---------- 右侧：练习区 ----------

function pickDistracts(items, key, exclude) {
  return items.filter(x => x[key] !== exclude[key]).sort(() => Math.random() - 0.5).slice(0, 3);
}

function genQuestion(mode) {
  if (mode === 'letter') {
    // 听发音选字母：50% 字母名、50% 自然拼读音
    const idx = rand(LETTERS.length);
    const L = LETTERS[idx];
    const bySound = Math.random() < 0.5;
    const distract = pickDistracts(LETTERS.filter(x => x !== L), 'u', L.u);
    return { mode, L, bySound, options: [L, ...distract].sort(() => Math.random() - 0.5) };
  }
  // 单词两玩法：从全部分类抽词，干扰项优先同分类（提高辨音难度）
  const cats = Object.values(WORDS);
  const cat = cats[rand(cats.length)];
  const w = cat.items[rand(cat.items.length)];
  const distract = pickDistracts(cat.items, 'en', w.en);
  return { mode, w, options: [w, ...distract].sort(() => Math.random() - 0.5) };
}

function startRound(mode) {
  state = { mode, idx: 0, correct: 0 };
  $('#en-right-home').classList.add('hidden');
  $('#en-game').classList.remove('hidden');
  $('#en-finish').classList.add('hidden');
  nextQuestion();
}

function nextQuestion() {
  state.idx++;
  state.current = genQuestion(state.mode);
  const q = state.current;
  const modeName = q.mode === 'letter' ? '听发音选字母' : q.mode === 'word' ? '听发音猜单词' : '听发音猜中文';
  $('#en-progress').textContent = `第 ${state.idx} / ${TOTAL} 题 · ${modeName}`;
  $('#en-note').classList.add('hidden');

  // 大喇叭 + 题面提示（听音猜，不直接显示答案）
  $('#en-target').textContent = q.mode === 'letter' ? '🔤' : '🔊';
  $('#en-prompt').textContent = q.mode === 'letter' ? (q.bySound ? '听拼读音，选字母' : '听字母名，选字母') : '听一听，是哪个单词？';
  setTimeout(() => q.mode === 'letter' ? (q.bySound ? playLetterSound(q.L) : playLetterName(q.L)) : playWord(q.w), 350);

  const box = $('#en-options');
  box.innerHTML = '';
  q.options.forEach((opt) => {
    const btn = document.createElement('button');
    btn.className = 'en-option';
    if (q.mode === 'letter') btn.innerHTML = `<span class="en-opt-letter">${opt.u}${opt.l}</span>`;
    else if (q.mode === 'word') btn.innerHTML = `<span class="en-opt-emoji">${opt.emoji}</span><span class="en-opt-word">${opt.en}</span>`;
    else btn.innerHTML = `<span class="en-opt-emoji">${opt.emoji}</span><span class="en-opt-word zh">${opt.zh}</span>`;
    btn.addEventListener('click', () => {
      // 点单词选项先发音，让孩子把音和形对上
      if (q.mode === 'word') { playWord(opt); setTimeout(() => answer(opt, btn), 1100); }
      else answer(opt, btn);
    });
    box.appendChild(btn);
  });
}

function answer(opt, btn) {
  const q = state.current;
  const isRight = q.mode === 'letter' ? opt.u === q.L.u : opt.en === q.w.en;
  const bubble = $('#en-bubble');

  if (isRight) {
    state.correct++;
    sfx.correct();
    setMood('happy');
    playFX('confetti', 1000);
    const praise = nextPraise();
    speak(praise.text, { lang: praise.tts });
    bubble.textContent = praise.text;
    btn.classList.add('right');
  } else {
    sfx.wrong();
    setMood('sad');
    btn.classList.add('wrong');
    bubble.textContent = '再听一听～';
    const rightText = q.mode === 'letter'
      ? `<strong>${q.L.u} ${q.L.l}</strong> · ${q.L.sound} · ${q.L.emoji} ${q.L.example}`
      : `<strong>${q.w.en}</strong> ${q.w.ipa} · ${q.w.zh} ${q.w.emoji}`;
    $('#en-note').innerHTML = `正确答案是 ${rightText}`;
    $('#en-note').classList.remove('hidden');
    // 重播正确答案发音（两遍加深印象）
    if (q.mode === 'letter') { setTimeout(() => (q.bySound ? playLetterSound(q.L) : playLetterName(q.L)), 500); setTimeout(() => playLetterName(q.L), 1900); }
    else { setTimeout(() => playWord(q.w), 500); setTimeout(() => playWord(q.w), 2100); }
  }
  [...$('#en-options').children].forEach(b => b.disabled = true);

  setTimeout(() => {
    [...$('#en-options').children].forEach(b => { b.classList.remove('right', 'wrong'); b.disabled = false; });
    if (state.idx >= TOTAL) finishRound();
    else nextQuestion();
  }, isRight ? 1300 : 2700);
}

function finishRound() {
  const level = { letter: 30, word: 31, mean: 32 }[state.mode];
  const rate = Math.round(state.correct / TOTAL * 100);
  const { starsEarned, streakDays } = recordQuizResult({
    module: 'en', level, correct: state.correct, total: TOTAL, wrongs: [],
  });
  $('#en-game').classList.add('hidden');
  const fin = $('#en-finish');
  fin.classList.remove('hidden');
  fin.innerHTML = `
    <div class="py-finish-title">${state.correct >= 8 ? '🎉 Amazing！太厉害啦！' : state.correct >= 6 ? '💪 Good job！很不错！' : '📚 继续加油！'}</div>
    <div class="py-finish-score">答对 <strong>${state.correct}</strong> / ${TOTAL} 题（${rate}%）</div>
    <div class="py-finish-stars">⭐ +${starsEarned} ${starsEarned >= 2 ? '（今日首次完成翻倍）' : ''} · 已连续打卡 ${streakDays} 天</div>
    <div class="py-finish-actions">
      <button class="btn-start small" id="en-again">🔄 再来一轮</button>
      <button class="btn-start small" id="en-modes">📖 玩法选择</button>
      <button class="btn-start small" id="en-back">🏠 返回首页</button>
    </div>`;
  const mode = state.mode;
  $('#en-again').addEventListener('click', () => { sfx.pickup(); startRound(mode); });
  $('#en-modes').addEventListener('click', () => {
    sfx.pickup();
    fin.classList.add('hidden');
    $('#en-right-home').classList.remove('hidden');
  });
  $('#en-back').addEventListener('click', goHome);
  if (state.correct >= 8) playFX('confetti', 1600);
  speak(`本轮答对${state.correct}题，${rate >= 80 ? '太棒啦！' : '继续练习哦！'}`);
  state = null;
}

function goHome() {
  document.dispatchEvent(new CustomEvent('en:home'));
}

/** 初始化英语乐园（懒加载，只绑一次） */
export function initEnglish() {
  if (inited) return;
  inited = true;

  // 左侧学习区
  renderWall();
  renderCats();
  renderWordGrid();
  $$('#en-learn .en-tab').forEach(t => t.addEventListener('click', () => { sfx.pickup(); switchTab(t.dataset.tab); }));

  // 右侧练习区
  $('#en-btn-word').addEventListener('click', () => { sfx.pickup(); startRound('word'); });
  $('#en-btn-mean').addEventListener('click', () => { sfx.pickup(); startRound('mean'); });
  $('#en-btn-letter').addEventListener('click', () => { sfx.pickup(); startRound('letter'); });
  $('#en-replay').addEventListener('click', () => {
    if (!state?.current) return;
    const q = state.current;
    if (q.mode === 'letter') q.bySound ? playLetterSound(q.L) : playLetterName(q.L);
    else playWord(q.w);
  });
  $('#en-target').addEventListener('click', () => $('#en-replay').click());
}
