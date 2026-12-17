export type StickerId = 'party' | 'love' | 'cool' | 'laugh' | 'wave' | 'fire';

export const STICKERS: ReadonlyArray<{ id: StickerId; emoji: string; label: string }> = [
  { id: 'party', emoji: '🥳', label: 'Party' },
  { id: 'love', emoji: '🥰', label: 'Love' },
  { id: 'cool', emoji: '😎', label: 'Cool' },
  { id: 'laugh', emoji: '🤣', label: 'Laugh' },
  { id: 'wave', emoji: '👋', label: 'Wave' },
  { id: 'fire', emoji: '🔥', label: 'Fire' },
];

const stickerMap = new Map(STICKERS.map((sticker) => [sticker.id, sticker]));

export function stickerToken(id: StickerId) {
  return `[[sticker:${id}]]`;
}

export function parseSticker(text: string) {
  const match = /^\[\[sticker:(party|love|cool|laugh|wave|fire)\]\]$/.exec(text);
  return match ? stickerMap.get(match[1] as StickerId) : undefined;
}
