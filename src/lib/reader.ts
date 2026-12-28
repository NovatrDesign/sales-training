/** Sizes and scrolling for the library's PDF reader. */
export type PageSize = { w: number; h: number };
export type Fit = "page" | "width";

/** Lines get hard to read, and portrait pages get cut off, when they're wider than this. */
export const READING_WIDTH = 860;

/** How much to enlarge a page: "page" shows all of it, "width" fills the space up to a comfortable reading width. */
export function fitScale(page: PageSize, room: { w: number; h: number }, fit: Fit, gap: number): number {
  const w = Math.max(80, room.w - gap * 2);
  const width = Math.min(w, page.w >= page.h ? w : READING_WIDTH) / page.w;
  return fit === "width" ? width : Math.min(w / page.w, Math.max(80, room.h - gap * 2) / page.h);
}

/** The page being read: the last one whose top is above the middle of the screen, or the last page at the very end. */
export function pageAt(tops: number[], scrollTop: number, height: number, scrollHeight: number): number {
  if (!tops.length) return 1;
  if (scrollTop > 0 && scrollTop + height >= scrollHeight - 2) return tops.length;
  const middle = scrollTop + height / 2;
  let n = 1;
  tops.forEach((t, i) => t <= middle && (n = i + 1));
  return n;
}
