/**
 * All Russian text rendering for the Telegram bot. Pure functions, plain text (no HTML parse mode).
 */

import { REACTIONS } from "./config";

import { bingoProofHint } from "@/lib/bingo";

const RU_MONTHS_SHORT = ["янв", "фев", "мар", "апр", "мая", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"] as const;

/** Russian plural: pluralRu(1,"день","дня","дней") → "1 день"; 2 → "2 дня"; 5 → "5 дней"; 11 → "11 дней"; 21 → "21 день". */
export function pluralRu(n: number, one: string, few: string, many: string): string {
  const abs = Math.abs(n);
  const mod10 = abs % 10;
  const mod100 = abs % 100;
  let word = many;
  if (mod100 < 11 || mod100 > 14) {
    if (mod10 === 1) word = one;
    else if (mod10 >= 2 && mod10 <= 4) word = few;
  }
  return `${n} ${word}`;
}

/** 12000 → "12 000" (non-breaking thin group separator is avoided; plain space for Telegram). */
export function fmtSteps(n: number): string {
  const s = String(Math.trunc(Math.abs(n)));
  const grouped = s.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return n < 0 ? `-${grouped}` : grouped;
}

/** "2026-09-04" → "4 сен" */
export function fmtDateShort(d: string): string {
  const [, m, day] = d.split("-").map(Number);
  return `${day} ${RU_MONTHS_SHORT[m - 1] ?? ""}`.trim();
}

const days = (n: number) => pluralRu(n, "день", "дня", "дней");
const streakPart = (n: number) => (n > 0 ? `стрик ${n} 🔥` : null);
const join = (parts: (string | null | undefined)[]) => parts.filter(Boolean).join(" · ");
const lower = (s: string) => s.split(" + ").map((x) => (x ? x[0].toLowerCase() + x.slice(1) : x)).join(" + ");

export function renderReplySaved(p: {
  activityTitle?: string | null;
  activityEmoji?: string | null;
  date: string;
  dayAlreadyActive: boolean;
  total: number;
  streak: number;
  steps?: number | null;
  outdoorMeters?: number | null;
  bingoSaved?: { emoji: string; title: string } | null;
  bingoOffer?: { emoji: string; title: string } | null;
  bingoNeedsPhoto?: { title: string; key: string } | null;
  videoTooLarge: boolean;
  summary?: string | null;
}): string {
  const emoji = p.activityEmoji ?? (p.steps || p.outdoorMeters ? "🚶" : "✅");
  const date = fmtDateShort(p.date);
  const steps = p.steps ? `${fmtSteps(p.steps)} шагов` : null;
  const distance = p.outdoorMeters ? `${(p.outdoorMeters / 1000).toLocaleString("ru-RU")} км на улице` : null;
  const metrics = join([steps, distance]);
  const lines: string[] = [];

  if (p.dayAlreadyActive) {
    lines.push(join([`${emoji} День ${date} уже засчитан ✅`, metrics, `${p.total} ❄️`, streakPart(p.streak)]));
  } else if (p.activityTitle) {
    lines.push(join([`${emoji} Записал: ${lower(p.activityTitle)}, ${date}`, "+1 ❄️", metrics, streakPart(p.streak)]));
  } else if (metrics) {
    lines.push(join([`${emoji} Записал: ${metrics}, ${date}`, `${p.total} ❄️`, streakPart(p.streak)]));
  } else if (!p.bingoOffer && !p.bingoNeedsPhoto) {
    lines.push(join([`${emoji} Записал за ${date}`, `${p.total} ❄️`, streakPart(p.streak)]));
  }

  if (p.bingoSaved) lines.push(`${p.bingoSaved.emoji} Бинго «${p.bingoSaved.title}» +3 ❄️`);
  if (p.bingoOffer) lines.push(`${p.bingoOffer.emoji} Похоже на бинго «${p.bingoOffer.title}» — засчитать?`);
  if (p.bingoNeedsPhoto) {
    lines.push(`🎯 Бинго «${p.bingoNeedsPhoto.title}». ${bingoProofHint(p.bingoNeedsPhoto.key)}`);
  }
  if (p.videoTooLarge) lines.push("📎 Файл больше 20 МБ — прикрепи его на сайте, если нужно");
  return lines.join("\n");
}

export function renderReplyAsk(): string {
  return "Это отчёт о тренировке?";
}

export function renderReplyUndone(): string {
  return "Отменено";
}

export function renderReplyDateError(kind: "future" | "outside"): string {
  return kind === "future"
    ? "🗓 Дата в будущем — так не считаем. Если это про сегодня, напиши без даты."
    : "🗓 Эта дата вне квеста — записать не получится.";
}

export function renderMe(p: {
  name: string;
  total: number;
  streak: number;
  bingo: number;
  bingoTotal: number;
  steps: number;
  rank: number;
  activeDays: number;
}): string {
  return [
    `${p.name} — ${p.rank} место · ${p.total} ❄️`,
    `Активных дней: ${p.activeDays} · стрик ${p.streak} 🔥`,
    `Бинго: ${p.bingo}/${p.bingoTotal} 🎯 · шагов: ${fmtSteps(p.steps)}`,
  ].join("\n");
}

export function renderTop(rows: { rank: number; name: string; avatarEmoji: string; total: number; streak: number }[]): string {
  if (!rows.length) return "🏆 Пока никто не отметился — будь первым!";
  const lines = rows.slice(0, 10).map((r) => join([`${r.rank}. ${r.avatarEmoji} ${r.name} — ${r.total} ❄️`, streakPart(r.streak)]));
  return ["🏆 Топ-10", ...lines].join("\n");
}

export function renderHelp(siteUrl?: string): string {
  const site = siteUrl ?? "https://tl-sport.ru";
  return (
    "Я записываю отчёты из группы. Напиши про тренировку любой длительности, например «сегодня 10 минут на лыжах». " +
    "Приложи скрин трекера, селфи или видеокружок. Для заданий бинго подойдут фото или GPX-трек по правилам задания. " +
    "Если за день было несколько прогулок или пробежек, для «Йети» укажи их общий километраж или число шагов за день на улице. " +
    `Твой первый зачтённый отчёт за день отмечаю ${REACTIONS.saved}, а каждый следующий за ту же дату — ${REACTIONS.alreadyCounted}. ` +
    "Отвечаю сообщением, только если нужно что-то уточнить. Если что-то не так — поправить детали можно на сайте. " +
    "/me — твой счёт, /top — топ-10, /help — это сообщение. " +
    `Таблица, бинго и профиль: ${site}`
  );
}

export function renderPrivateOnlyGroup(): string {
  return "Я работаю только в группе квеста ❄️";
}

export { days as pluralDays };
