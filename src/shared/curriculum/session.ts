// Chooses what to practise: cards due for review first, then a few new ones
// from the skills that are furthest behind at the student's level.
import { Deck, dueItems, getCard, loadDeck, newItems, orderByPriority, shuffle } from "@/shared/srs/scheduler";
import { FAMILY_IDS, LevelId, Skill } from "./curriculum";

export interface Card {
  skill: Skill;
  item: string;
}

export interface Step extends Card {
  // teach: shown with its answer, not graded; retry: asked again after a mistake.
  mode: "teach" | "ask" | "retry";
}

export interface Plan {
  due: Card[];
  fresh: { skill: Skill; items: string[] }[];
}

const MAX_DUE = 12;
const NEW_SKILLS = 2;
const NEW_PER_SKILL = 3;
const SKILL_ROUND = 10;
const LEARNT_BOX = 3; // recalled after 10 minutes, then after a day

function deckReader() {
  const decks: Record<string, Deck> = {};
  return (key: string) => (decks[key] ??= loadDeck(key));
}

export interface SkillProgress {
  total: number;
  started: number;
  learnt: number;
}

export function progressOf(skills: Skill[]): SkillProgress {
  const read = deckReader();
  const cards = skills.flatMap((skill) =>
    skill.items.map((item) => getCard(read(skill.deck), item)),
  );
  return {
    total: cards.length,
    started: cards.filter((card) => card.reps > 0).length,
    learnt: cards.filter((card) => card.box >= LEARNT_BOX).length,
  };
}

// Cards whose question can be asked on this device.
const playable = (skills: Skill[], audio: boolean) =>
  skills.filter((skill) => audio || !skill.sound);

export function planDay(all: Skill[], level: LevelId, audio: boolean): Plan {
  const read = deckReader();
  const skills = playable(all, audio);
  const due = skills
    .flatMap((skill) =>
      dueItems(read(skill.deck), skill.items).map((item) => ({ skill, item })),
    )
    .sort(
      (a, b) =>
        getCard(read(a.skill.deck), a.item).due -
        getCard(read(b.skill.deck), b.item).due,
    )
    .slice(0, MAX_DUE);

  const fresh = FAMILY_IDS.map((family) => {
    const ofFamily = skills.filter((s) => s.level === level && s.family === family);
    const next = ofFamily.find((s) => newItems(read(s.deck), s.items).length > 0);
    const { started, total } = progressOf(ofFamily);
    return { next, ratio: started / total };
  })
    .filter((family) => family.next !== undefined)
    .sort((a, b) => a.ratio - b.ratio)
    .slice(0, NEW_SKILLS)
    .map(({ next }) => ({
      skill: next!,
      items: newItems(read(next!.deck), next!.items).slice(0, NEW_PER_SKILL),
    }));

  return { due, fresh };
}

// Practice of a single skill, whether or not its cards are due.
export function planSkill(skill: Skill): Plan {
  const deck = loadDeck(skill.deck);
  const items = newItems(deck, skill.items).slice(0, NEW_PER_SKILL);
  const studied = skill.items.filter((item) => getCard(deck, item).reps > 0);
  return {
    due: orderByPriority(deck, studied)
      .slice(0, SKILL_ROUND - items.length)
      .map((item) => ({ skill, item })),
    fresh: items.length > 0 ? [{ skill, items }] : [],
  };
}

// New cards are shown together, then asked, between two halves of the reviews.
export function planSteps({ due, fresh }: Plan): Step[] {
  const asks = shuffle(due).map((card): Step => ({ ...card, mode: "ask" }));
  const blocks = fresh.map(({ skill, items }) => [
    ...items.map((item): Step => ({ skill, item, mode: "teach" })),
    ...shuffle(items).map((item): Step => ({ skill, item, mode: "ask" })),
  ]);
  const half = Math.ceil(asks.length / 2);
  return [
    ...asks.slice(0, half),
    ...(blocks[0] ?? []),
    ...asks.slice(half),
    ...blocks.slice(1).flat(),
  ];
}
