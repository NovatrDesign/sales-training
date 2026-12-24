/**
 * Moving a batch to a newer version of its program. Each version has its own copies of the items,
 * questions and rubric lines, so trainees' records have to follow the copies.
 */

type Item = { id: string; originId: string | null; type: string; title: string };

/** Old item id → its copy in the new version. Items taken out of the program have no entry. */
export function matchItems(from: Item[], to: Item[]): Map<string, string> {
  const map = new Map<string, string>();
  const free = new Map(to.map((x) => [x.id, x]));
  const root = (x: Item) => x.originId ?? x.id;
  for (const a of from) {
    const hit = [...free.values()].find((x) => root(x) === root(a) && x.type === a.type);
    if (hit) (map.set(a.id, hit.id), free.delete(hit.id));
  }
  // deleted and added again under the same name: treat it as the same item
  for (const a of from) {
    if (map.has(a.id)) continue;
    const same = (x: Item) => x.type === a.type && x.title.trim().toLowerCase() === a.title.trim().toLowerCase();
    const hit = [...free.values()].filter(same);
    if (hit.length === 1) (map.set(a.id, hit[0]!.id), free.delete(hit[0]!.id));
  }
  return map;
}

type Question = { id: string; order: number; kind: "mcq" | "short"; text: string; options: string[] | null };
export type QuestionMap = Map<string, { id: string; /** old option index → new one, null when that option is gone */ option: (i: number) => number | null }>;

/** Old question id → the same question in the new version: by its wording, else (reworded) by its place. */
export function matchQuestions(from: Question[], to: Question[]): QuestionMap {
  const map: QuestionMap = new Map();
  const free = new Set(to);
  const norm = (t: string) => t.trim().toLowerCase();
  const link = (a: Question, b: Question) => {
    free.delete(b);
    map.set(a.id, {
      id: b.id,
      option: (i) => {
        const text = a.options?.[i];
        if (text == null) return null;
        if (b.options?.[i] != null && norm(b.options[i]) === norm(text)) return i;
        const at = (b.options ?? []).findIndex((o) => norm(o) === norm(text));
        return at === -1 ? null : at;
      },
    });
  };
  for (const a of from) {
    const b = [...free].find((x) => x.kind === a.kind && norm(x.text) === norm(a.text));
    if (b) link(a, b);
  }
  for (const a of from) {
    if (map.has(a.id)) continue;
    const b = [...free].find((x) => x.kind === a.kind && x.order === a.order);
    if (b) link(a, b);
  }
  return map;
}

/** Answers under the new question ids. An answer with no place in the new version stays under its old id. */
export function moveAnswers(answers: Record<string, number | string>, map: QuestionMap): Record<string, number | string> {
  const out: Record<string, number | string> = {};
  for (const [id, v] of Object.entries(answers)) {
    const m = map.get(id);
    const next = m && typeof v === "number" ? m.option(v) : v;
    if (m && next != null) out[m.id] = next;
    else out[id] = v;
  }
  return out;
}

/** Marks or rubric scores under the new ids; unknown ids are kept as they are. */
export const moveKeys = (scores: Record<string, number>, idOf: (id: string) => string | undefined) => Object.fromEntries(Object.entries(scores).map(([id, v]) => [idOf(id) ?? id, v]));

type Line = { id: string; order: number; label: string };
/** Old rubric line id → new one: by its label, else by its place. */
export function matchLines(from: Line[], to: Line[]): Map<string, string> {
  const map = new Map<string, string>();
  const free = new Set(to);
  for (const by of [(a: Line, b: Line) => a.label.trim().toLowerCase() === b.label.trim().toLowerCase(), (a: Line, b: Line) => a.order === b.order])
    for (const a of from) {
      if (map.has(a.id)) continue;
      const b = [...free].find((x) => by(a, x));
      if (b) (map.set(a.id, b.id), free.delete(b));
    }
  return map;
}
