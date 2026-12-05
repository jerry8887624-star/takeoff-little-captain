import { LIVERIES, STICKERS } from './course.js';

const KEY = 'takeoff-captain-v1';

function empty() {
  return { stars: [], scores: [], unlocked: 1, livery: 'cloud', sticker: 'none' };
}

export function createSave() {
  let data = empty();
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') data = { ...empty(), ...parsed };
    }
  } catch {
    /* private mode or blocked storage */
  }
  if (!Array.isArray(data.stars)) data.stars = [];
  if (!Array.isArray(data.scores)) data.scores = [];
  if (!Number.isFinite(data.unlocked) || data.unlocked < 1) data.unlocked = 1;

  function totalStars() {
    return data.stars.reduce((sum, n) => sum + (n || 0), 0);
  }

  function persist() {
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
    } catch {
      /* ignore quota / private mode */
    }
  }

  function liveryOk(id) {
    const item = LIVERIES.find((entry) => entry.id === id);
    return !!item && item.stars <= totalStars();
  }

  function stickerOk(id) {
    const item = STICKERS.find((entry) => entry.id === id);
    return !!item && item.stars <= totalStars();
  }

  if (!liveryOk(data.livery)) data.livery = 'cloud';
  if (!stickerOk(data.sticker)) data.sticker = 'none';

  return {
    totalStars,
    bestStars(index) {
      return data.stars[index] || 0;
    },
    isUnlocked(index) {
      return index >= 0 && index < data.unlocked;
    },
    livery() {
      return data.livery;
    },
    sticker() {
      return data.sticker;
    },
    canLivery: liveryOk,
    canSticker: stickerOk,
    setLivery(id) {
      if (!liveryOk(id)) return false;
      data.livery = id;
      persist();
      return true;
    },
    setSticker(id) {
      if (!stickerOk(id)) return false;
      data.sticker = id;
      persist();
      return true;
    },
    record(index, stars, score, levelCount) {
      const before = totalStars();
      const prev = data.stars[index] || 0;
      if (stars > prev) data.stars[index] = stars;
      if (score > (data.scores[index] || 0)) data.scores[index] = score;
      const justUnlocked = prev === 0 && stars > 0 && index + 1 < levelCount;
      if (stars > 0) data.unlocked = Math.min(levelCount, Math.max(data.unlocked, index + 2));
      const after = totalStars();
      const colors = LIVERIES.filter((item) => item.stars > before && item.stars <= after).map((item) => item.name);
      const stickers = STICKERS.filter((item) => item.stars > before && item.stars <= after).map((item) => item.name);
      persist();
      return { justUnlocked, colors, stickers };
    },
  };
}
