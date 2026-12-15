/**
 * 素材清单与加载：动作帧全是修复并无损压缩过的原版 PNG（30fps / 88 帧），原声是原版 WAV。
 *
 * 加载分两档：
 *  - 眨眼 / 转眼只有二十来张，进页面先等它们，首帧就能互动；
 *  - 大笑 88 帧（约 4.4MB）首屏只预取前 3 帧，悬停 / 点击后再按 4 并发补齐；
 *    播放时缺帧就停在最近一张已加载帧上，不会卡住主线程，也不会白屏。
 */
import metadata from '../source/metadata.json';

export interface PetMetadata {
  width: number;
  height: number;
  fps: number;
  frames: number;
  duration: number;
  eyeFrames: number;
  blinkFrames: number;
  blinkFps: number;
}

export const PET_META = metadata as PetMetadata;

const imageModules = import.meta.glob<string>('../source/**/*.png', {
  eager: true,
  query: '?url',
  import: 'default',
});

const audioModules = import.meta.glob<string>('../source/*.wav', {
  eager: true,
  query: '?url',
  import: 'default',
});

const imageEntries = Object.entries(imageModules);
const audioEntries = Object.entries(audioModules);

const urlsMatching = (pattern: RegExp): string[] =>
  imageEntries
    .filter(([path]) => pattern.test(path))
    .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))
    .map(([, url]) => url);

const oneUrl = (pattern: RegExp): string =>
  imageEntries.find(([path]) => pattern.test(path))?.[1] ?? '';

export const PET_URLS = {
  idle: oneUrl(/\/idle\.png$/),
  eyes: urlsMatching(/\/look\/\d+\.png$/),
  blink: [
    urlsMatching(/\/blink\/0\/\d+\.png$/),
    urlsMatching(/\/blink\/1\/\d+\.png$/),
  ] as [string[], string[]],
  laugh: urlsMatching(/\/laugh\/\d+\.png$/),
  audio: audioEntries[0]?.[1] ?? '',
};

export const loadImage = (url: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = 'async';
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`奶蛙素材加载失败：${url}`));
    image.src = url;
  });

const loadOptional = (url: string): Promise<HTMLImageElement | null> =>
  url ? loadImage(url).catch(() => null) : Promise.resolve(null);

export interface PetAssets {
  idle: HTMLImageElement;
  eyes: HTMLImageElement[];
  blink: [HTMLImageElement[], HTMLImageElement[]];
  laugh: (HTMLImageElement | null)[];
}

export async function loadCoreAssets(): Promise<PetAssets | null> {
  const [idle, eyes, blink0, blink1] = await Promise.all([
    loadOptional(PET_URLS.idle),
    Promise.all(PET_URLS.eyes.map(loadOptional)),
    Promise.all(PET_URLS.blink[0].map(loadOptional)),
    Promise.all(PET_URLS.blink[1].map(loadOptional)),
  ]);

  if (!idle) return null;

  return {
    idle,
    eyes: eyes.filter((image): image is HTMLImageElement => image !== null),
    blink: [
      blink0.filter((image): image is HTMLImageElement => image !== null),
      blink1.filter((image): image is HTMLImageElement => image !== null),
    ],
    laugh: PET_URLS.laugh.map(() => null),
  };
}

/**
 * 并发预热大笑帧：默认全部，也可以只预热前几帧（首屏只预取前 3 帧）。
 * 已经占位的帧直接跳过，所以「先预取 3 帧，悬停后再补齐全部」不会重复请求。
 */
export function preloadLaughFrames(assets: PetAssets, count = assets.laugh.length): void {
  const { laugh } = assets;
  const total = Math.min(count, laugh.length);
  let next = 0;

  const work = (): void => {
    if (next >= total) return;
    const index = next;
    next += 1;

    /* 这一帧已经在加载或已加载：跳过，接着排下一帧 */
    if (laugh[index]) {
      work();
      return;
    }

    const image = new Image();
    image.decoding = 'async';
    laugh[index] = image;
    image.onload = () => work();
    image.onerror = () => {
      laugh[index] = null;
      work();
    };
    image.src = PET_URLS.laugh[index]!;
  };

  const workers = Math.min(4, total);
  for (let worker = 0; worker < workers; worker += 1) work();
}

