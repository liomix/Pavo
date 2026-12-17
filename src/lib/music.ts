/**
 * 音乐播放：全站唯一一只 <audio>，也是唯一的播放状态。
 *
 * 设计原则和 `lib/theme.ts` 一样 —— 只有这一份真相：
 *  · 播放/暂停/切歌/音量/模式全部经过这里，界面不许自己动 audio；
 *  · 状态变化用一个自定义事件广播（`music:change`），导航按钮和侧栏卡片
 *    各自订阅、各自更新，谁都不需要知道对方存在；
 *  · 进度、音量、模式、去留位置写进 localStorage，刷新接着放。
 */
import { musicConfig, type PlayMode, type Track } from '@/config/music';

export interface MusicState {
  /** 元数据是否就绪（拿到时长之前，进度条不可拖） */
  ready: boolean;
  playing: boolean;
  /** 当前曲目下标 */
  index: number;
  /** 已播秒数 */
  time: number;
  /** 总秒数 */
  duration: number;
  /** 0–1 */
  volume: number;
  mode: PlayMode;
  /** 进站是否自动播放（偏好，存在 localStorage） */
  autoPlay: boolean;
}

/** 状态变化的广播名；订阅方接 `onMusicChange` 就行 */
export const MUSIC_EVENT = 'music:change';

const STORAGE_KEY = 'pavo:music';
/**
 * 会话级「手动暂停」标记：本站每页都是新文档，翻页时靠它判断还要不要自动续播。
 * 放在 sessionStorage（同一标签页内跨页有效）：手动暂停后翻页保持安静，手动播放后恢复续播。
 */
const PAUSED_KEY = 'pavo:music-paused';
/** 进度落盘的节流：每 5 秒一次，切走时补一次 */
const SAVE_EVERY_MS = 5_000;

const playlist = musicConfig.playlist;

let audio: HTMLAudioElement | undefined;
let savedAt = 0;

let state: MusicState = {
  ready: false,
  playing: false,
  index: 0,
  time: 0,
  duration: 0,
  volume: musicConfig.volume,
  mode: musicConfig.playMode,
  autoPlay: musicConfig.autoPlay,
};

/** 当前状态快照（只读副本，别让调用方改到内部对象） */
export function musicState(): MusicState {
  return { ...state };
}

/** 当前曲目；列表为空时返回 null */
export function currentTrack(): Track | null {
  return playlist[state.index] ?? null;
}

/** 订阅状态变化，返回退订函数 */
export function onMusicChange(listener: (next: MusicState) => void): () => void {
  const handler = (event: Event): void => {
    listener((event as CustomEvent<MusicState>).detail);
  };
  window.addEventListener(MUSIC_EVENT, handler);
  return () => window.removeEventListener(MUSIC_EVENT, handler);
}

/**
 * 预取元数据：界面挂载时调一次，先拿到时长与上次听到的位置；
 * 开了进站自动播放、且用户这次会话里没手动暂停过，就顺带起播（跨页连续播放）。
 */
export function primeMusic(): void {
  ensureAudio();
  if (state.autoPlay && !isPausedByUser()) requestAutoPlay();
}

/** 进站自动播放：被浏览器拦截时，等一次真正的用户交互再试（只试一次，不跟用户抢） */
function requestAutoPlay(): void {
  if (state.playing) return;
  const player = ensureAudio();

  void player.play().catch(() => {
    const retry = (event: Event): void => {
      const target = event.target instanceof Element ? event.target : null;

      /* 在设置/弹窗/右键菜单/播放器里的操作不算「想听歌」的那次交互，继续等下一次 */
      if (target?.closest('dialog, [data-context-menu], [data-mini-player]')) return;
      /* 单纯 Tab/快捷键切换焦点不算 */
      if (event instanceof KeyboardEvent && event.key !== 'Enter' && event.key !== ' ') return;

      window.removeEventListener('click', retry);
      window.removeEventListener('keydown', retry);

      /* 延到下一个宏任务：让这次交互自己的默认行为（比如按播放键、点链接）先结算，
         再按最新状态决定要不要起播 */
      window.setTimeout(() => {
        if (!state.autoPlay || state.playing || isPausedByUser()) return;
        void player.play().catch(() => {});
      });
    };

    window.addEventListener('click', retry);
    window.addEventListener('keydown', retry);
  });
}

/* ── 对外动作 ─────────────────────────────────────────── */

export function toggleMusic(): void {
  const player = ensureAudio();
  if (state.playing) {
    setPausedByUser(true);
    player.pause();
  } else {
    setPausedByUser(false);
    void play();
  }
}

export function nextTrack(): void {
  jump(state.index + 1);
}

export function prevTrack(): void {
  /* 播过 3 秒以上，上一首 = 回到开头（和播放器通行的习惯一致） */
  if (state.time > 3) {
    seekMusic(0);
    return;
  }
  jump(state.index - 1);
}

/** 选中列表里的某一首并立即播放 */
export function selectTrack(index: number): void {
  setPausedByUser(false);
  jump(index, true);
}

/** 拖进度：ratio 0–1 */
export function seekMusic(ratio: number): void {
  const player = ensureAudio();
  if (!state.ready) return;
  const clamped = Math.min(1, Math.max(0, ratio));
  player.currentTime = clamped * state.duration;
  state = { ...state, time: player.currentTime };
  emit();
  save(true);
}

export function setMusicVolume(volume: number): void {
  const clamped = Math.min(1, Math.max(0, volume));
  state = { ...state, volume: clamped };
  if (audio) audio.volume = clamped;
  emit();
  save(true);
}

/** 直接切到某个播放模式（设置面板用） */
export function setMusicMode(mode: PlayMode): void {
  if (mode === state.mode) return;
  state = { ...state, mode };
  emit();
  save(true);
}

/** 列表循环 → 单曲循环 → 随机，转一圈 */
export function cyclePlayMode(): void {
  const order: PlayMode[] = ['list', 'one', 'random'];
  setMusicMode(order[(order.indexOf(state.mode) + 1) % order.length]);
}

/** 进站自动播放偏好：存下来，下次进站生效 */
export function setMusicAutoPlay(autoPlay: boolean): void {
  state = { ...state, autoPlay };
  /* 重新打开就清掉会话里的「手动暂停」：下一次进站 / 翻页应该重新响起 */
  if (autoPlay) setPausedByUser(false);
  emit();
  save(true);
}

/* ── 会话级手动暂停标记 ───────────────────────────────── */

function isPausedByUser(): boolean {
  try {
    return sessionStorage.getItem(PAUSED_KEY) === '1';
  } catch {
    return false;
  }
}

function setPausedByUser(paused: boolean): void {
  try {
    if (paused) sessionStorage.setItem(PAUSED_KEY, '1');
    else sessionStorage.removeItem(PAUSED_KEY);
  } catch {
    /* 存不了只影响跨页续播，不影响当前页播放 */
  }
}

/* ── 内部 ─────────────────────────────────────────────── */

function ensureAudio(): HTMLAudioElement {
  if (audio) return audio;

  const player = new Audio();
  player.preload = 'metadata';
  player.volume = state.volume;

  player.addEventListener('loadedmetadata', () => {
    state = { ...state, ready: true, duration: player.duration || 0 };
    /* 上次听到哪儿，接着来 —— 但要等元数据就绪才好设 currentTime */
    const resume = readSaved()?.time ?? 0;
    if (resume > 0 && resume < player.duration - 1) player.currentTime = resume;
    emit();
    describeMediaSession();
  });

  player.addEventListener('play', () => {
    state = { ...state, playing: true };
    emit();
    if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'playing';
  });

  player.addEventListener('pause', () => {
    state = { ...state, playing: false };
    emit();
    save(true);
    if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'paused';
  });

  player.addEventListener('timeupdate', () => {
    state = { ...state, time: player.currentTime };
    emit();
    save();
  });

  player.addEventListener('ended', () => {
    if (state.mode === 'one') {
      seekMusic(0);
      void play();
      return;
    }
    jump(state.index + 1);
  });

  player.addEventListener('error', () => {
    /* 文件缺失或解码失败：别停在"假装在播"的状态 */
    state = { ...state, playing: false, ready: false };
    emit();
  });

  audio = player;
  load(player);
  setupMediaSession();
  return player;
}

/** 把 state.index 对应的曲子装进 audio；不自动播 */
function load(player: HTMLAudioElement): void {
  const track = currentTrack();
  if (!track) return;
  state = { ...state, ready: false, time: 0, duration: 0 };
  player.src = track.url;
  emit();
}

async function play(): Promise<void> {
  /* 走这里起播的都是「用户要听」：清掉会话里的手动暂停标记，后续翻页继续续播 */
  setPausedByUser(false);
  const player = ensureAudio();
  try {
    await player.play();
  } catch {
    /* 自动播放被拦：保持"暂停"状态，等用户再点一次 */
    state = { ...state, playing: false };
    emit();
  }
}

/** 切到某一首（direction 只是符号：±1 表示下一首/上一首） */
function jump(target: number, force = false): void {
  if (playlist.length === 0) return;

  const index =
    state.mode === 'random' && playlist.length > 1
      ? pickRandom(state.index)
      : (target + playlist.length) % playlist.length;

  state = { ...state, index, time: 0 };
  load(ensureAudio());
  save(true);

  const wasPlaying = state.playing || force;
  if (wasPlaying) void play();
  /* 暂停状态下切歌，也要让界面知道"换了一首" */
  else emit();
}

function pickRandom(exclude: number): number {
  if (playlist.length < 2) return exclude;
  let next = exclude;
  while (next === exclude) next = Math.floor(Math.random() * playlist.length);
  return next;
}

function emit(): void {
  window.dispatchEvent(new CustomEvent<MusicState>(MUSIC_EVENT, { detail: musicState() }));
}

/* ── 落盘 ─────────────────────────────────────────────── */

interface SavedMusic {
  index: number;
  volume: number;
  mode: PlayMode;
  time: number;
  autoPlay: boolean;
}

function readSaved(): SavedMusic | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const saved = JSON.parse(raw) as Partial<SavedMusic>;
    return {
      index: typeof saved.index === 'number' ? saved.index : 0,
      volume: typeof saved.volume === 'number' ? saved.volume : musicConfig.volume,
      mode: saved.mode === 'one' || saved.mode === 'random' ? saved.mode : 'list',
      time: typeof saved.time === 'number' ? saved.time : 0,
      autoPlay: typeof saved.autoPlay === 'boolean' ? saved.autoPlay : musicConfig.autoPlay,
    };
  } catch {
    return null;
  }
}

function save(force = false): void {
  const now = Date.now();
  if (!force && now - savedAt < SAVE_EVERY_MS) return;
  savedAt = now;

  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        index: state.index,
        volume: state.volume,
        mode: state.mode,
        time: state.time,
        autoPlay: state.autoPlay,
      }),
    );
  } catch {
    /* 私密模式写不进去就算了，本次会话照样能播 */
  }
}

/* ── 启动时接上上次的状态 ─────────────────────────────── */

function restore(): void {
  const saved = readSaved();
  if (!saved) return;
  state = {
    ...state,
    index: Math.min(saved.index, Math.max(playlist.length - 1, 0)),
    volume: saved.volume,
    mode: saved.mode,
    autoPlay: saved.autoPlay,
  };
}

/** 媒体面板（锁屏、蓝牙按键）跟着走 */
function describeMediaSession(): void {
  if (!('mediaSession' in navigator)) return;
  const track = currentTrack();
  if (!track) return;

  navigator.mediaSession.metadata = new MediaMetadata({
    title: track.name,
    artist: track.artist,
    album: 'Pavo',
    artwork: [{ src: track.cover ?? musicConfig.defaultCover, sizes: '512x512', type: 'image/svg+xml' }],
  });
}

function setupMediaSession(): void {
  if (!('mediaSession' in navigator)) return;

  const actions: [MediaSessionAction, MediaSessionActionHandler][] = [
    ['play', () => void play()],
    [
      'pause',
      () => {
        setPausedByUser(true);
        audio?.pause();
      },
    ],
    ['previoustrack', prevTrack],
    ['nexttrack', nextTrack],
    [
      'seekto',
      (details) => {
        if (details.seekTime === undefined) return;
        seekMusic(details.seekTime / (state.duration || 1));
      },
    ],
  ];

  for (const [action, handler] of actions) {
    try {
      navigator.mediaSession.setActionHandler(action, handler);
    } catch {
      /* 个别动作某些浏览器不支持，忽略即可 */
    }
  }
}

if (typeof window !== 'undefined') {
  restore();
  window.addEventListener('pagehide', () => save(true));
  /* 回来时把状态广播一次，晚挂载的界面也能拿到当前值 */
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) emit();
  });
}
