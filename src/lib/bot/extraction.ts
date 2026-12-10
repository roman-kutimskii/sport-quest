/** LLM extraction: prompt building, output validation, threshold decisions (spec §5). */
import { z } from "zod";
import { ACTIVITY_TYPES, BINGO_TASKS, acceptsBingoProof, isBingoKey, type BingoProofKind } from "@/lib/bingo";
import { formatRuDate } from "@/lib/scoring/dates";
import { THRESHOLDS } from "./config";
import type { LlmClient, LlmPart } from "./llm";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export const ExtractionSchema = z.object({
  is_report: z.boolean(),
  confidence: z.number().min(0).max(1),
  date: z.string().regex(DATE_RE).nullable(),
  activity_types: z.array(z.string()),
  steps: z.number().int().nullable(),
  outdoor_steps: z.number().int().positive().nullable().optional(),
  outdoor_meters: z.number().int().positive().nullable().optional(),
  bingo_key: z.string().nullable(),
  bingo_explicit: z.boolean(),
  bingo_confidence: z.number().min(0).max(1),
  summary_ru: z.string().max(80),
});
export type Extraction = z.infer<typeof ExtractionSchema>;

export function hasReportMetrics(e: Extraction): boolean {
  return Boolean(e.steps || e.outdoor_steps || e.outdoor_meters);
}

/** A user mentioned in the message (parsed from Telegram entities, never from free text). */
export type Mention = {
  /** Stable key for the mention: the handle, or `tg<id>` for a text mention without username. */
  ref: string;
  /** Display name for the prompt. */
  name: string;
  /** Linked to an active quest participant. */
  participant: boolean;
};

/** Tolerant pre-normalisation of typical LLM slips (numeric strings, "null" strings, missing optional fields). */
function normalizeRaw(raw: unknown): unknown {
  if (!raw || typeof raw !== "object") return raw;
  const o = { ...(raw as Record<string, unknown>) };
  const nullish = (v: unknown) => v === undefined || v === "" || v === "null" || v === "none" || v === "None";
  for (const k of ["date", "steps", "outdoor_steps", "outdoor_meters", "bingo_key"]) if (nullish(o[k])) o[k] = null;
  // Older stored extractions (and an LLM that ignores the schema) carry a single `activity_type`.
  if (o.activity_types === undefined) o.activity_types = o.activity_type;
  delete o.activity_type;
  if (o.activity_types === null || nullish(o.activity_types)) o.activity_types = [];
  else if (typeof o.activity_types === "string") o.activity_types = o.activity_types.split(/[,+]/);
  for (const k of ["steps", "outdoor_steps", "outdoor_meters"]) {
    const v = o[k];
    if (typeof v === "string" && /^\d+$/.test(v.replace(/[\s_]/g, ""))) o[k] = Number(v.replace(/[\s_]/g, ""));
    if (typeof o[k] === "number") {
      const count = Math.round(o[k]);
      o[k] = k !== "steps" && count <= 0 ? null : count;
    }
  }
  for (const k of ["confidence", "bingo_confidence"]) if (typeof o[k] === "string" && o[k] !== "") o[k] = Number(o[k]);
  if (o.bingo_explicit === undefined) o.bingo_explicit = false;
  if (o.bingo_confidence === undefined) o.bingo_confidence = 0;
  if (o.summary_ru === undefined || o.summary_ru === null) o.summary_ru = "";
  if (typeof o.summary_ru === "string" && o.summary_ru.length > 80) o.summary_ru = o.summary_ru.slice(0, 80);
  return o;
}

/**
 * Zod parse plus enum checks against code constants: unknown `activity_types` entries dropped; `bingo_key`
 * not among the author's open tasks → null (with `bingo_explicit=false`, `bingo_confidence=0`).
 * Throws ZodError on structural failure.
 */
export function coerceExtraction(raw: unknown, openBingoKeys: string[]): Extraction {
  const e = ExtractionSchema.parse(normalizeRaw(raw));
  const walkSteps = e.outdoor_steps ?? e.steps;
  const activity_types = [...new Set(e.activity_types.map((a) => a.trim().toLowerCase()))]
    .filter((a) => ACTIVITY_TYPES.some((t) => t.key === a) && (a !== "walk" || walkSteps === null || walkSteps >= 10000));
  const bingo = e.bingo_key?.trim().toLowerCase() ?? null;
  const bingoOk = bingo !== null && openBingoKeys.includes(bingo) && isBingoKey(bingo);
  return {
    ...e,
    activity_types,
    steps: e.steps !== null && e.steps >= 0 ? e.steps : null,
    bingo_key: bingoOk ? bingo : null,
    bingo_explicit: bingoOk ? e.bingo_explicit : false,
    bingo_confidence: bingoOk ? e.bingo_confidence : 0,
    summary_ru: e.summary_ru.trim(),
  };
}

/** Strips ```json fences and extracts the first {...} object; throws if nothing parses. */
export function parseJsonLoose(text: string): unknown {
  let s = text.trim();
  const fence = /^```[a-zA-Z]*\s*([\s\S]*?)\s*```$/.exec(s);
  if (fence) s = fence[1].trim();
  try {
    return JSON.parse(s);
  } catch {
    /* fall through */
  }
  const start = s.indexOf("{");
  const end = s.lastIndexOf("}");
  if (start === -1 || end <= start) throw new Error("no JSON object in LLM output");
  return JSON.parse(s.slice(start, end + 1));
}

export type PromptContext = {
  todayDate: string;
  messageDate: string;
  /** HH:MM Moscow */
  messageTime: string;
  questStart: string;
  questEnd: string;
  openBingoKeys: string[];
  senderName: string;
  text: string | null;
  mediaKinds: string[];
  imageCount: number;
  forwarded: boolean;
  /** Users mentioned in the message; empty when there are none. */
  mentions?: Mention[];
};

const MEDIA_RU: Record<string, string> = { photo: "фото", video: "видео", document: "файл" };

export function buildSystemPrompt(ctx: PromptContext): string {
  const activities = ACTIVITY_TYPES.map((t) => `- "${t.key}" — ${t.title}`).join("\n");
  const open = new Set(ctx.openBingoKeys);
  const bingo = BINGO_TASKS.map((t) => `- "${t.key}" — «${t.title}»: ${t.description}${open.has(t.key) ? "" : " [уже закрыто — НЕ использовать]"}`).join("\n");
  const allowedBingo = ctx.openBingoKeys.length ? ctx.openBingoKeys.map((k) => `"${k}"`).join(", ") : "(нет открытых заданий — bingo_key всегда null)";
  const ymd = (d: string) => `${d} (${formatRuDate(d)})`;

  return `Ты — помощник спортивного квеста в Telegram-чате. Тебе дают одно сообщение участника (текст и/или фото). Определи, является ли оно ОТЧЁТОМ О ВЫПОЛНЕННОЙ АКТИВНОСТИ автора, и извлеки поля. Отвечай ТОЛЬКО одним JSON-объектом без пояснений.

Контекст:
- Сегодня: ${ymd(ctx.todayDate)}. Сообщение отправлено ${ymd(ctx.messageDate)} в ${ctx.messageTime} (Europe/Moscow).
- Квест идёт с ${ctx.questStart} по ${ctx.questEnd}.

Типы активности (activity_types):
${activities}
Базовая активность — физическая нагрузка от 20 минут за одну тренировку. Если автор или трекер разбил тренировку на отрезки, сложи время движения во всех её отрезках по тексту и скриншотам, в том числе при смене упражнения. Например, 12 минут бега и 8 минут силовых подряд дают 20 минут за тренировку. При достижении порога запиши виды активности, которые в неё вошли. Каждый отрезок учитывай один раз: итог тренировки уже включает её отрезки, а одна запись может повторяться в подписи и на фото. Пропускай время отдыха. Отдельные тренировки оценивай по отдельности.
Сравнивай фактическую сумму с 20:00 без округления. Если известная длительность всей тренировки меньше, учитывай только другие подходящие основания для отчёта (шаги, уличную дистанцию, бинго). Не придумывай длительность для текста или фото без такой информации.
Если автор сделал несколько разных активностей за день («утром бег, вечером йога») — перечисли все ключи; иначе один. Беговые и горные лыжи → "ski", коньки → "skate", сноуборд → "snowboard". Бодрая прогулка от 10 000 шагов → "walk". Если шагов меньше или число не установлено, запиши известные показатели без "walk". Дневной шагомер сам по себе не доказывает прогулку на улице. Рядом с другой активностью («бег 6 км, 11 200 шагов») число шагов также не добавляет "walk".
Силовая в зале → "gym"; турники/отжимания → "workout"; круговая дома → "home"; другой вид спорта (теннис, танцы и т.п.) → "other". Тяжёлый ФИЗИЧЕСКИЙ ТРУД (например, 30 минут уборки снега лопатой) → "other". Обычные бытовые дела (приготовил ужин, сходил в магазин) и сидячая работа — не активность.

Задания зимнего бинго (bingo_key) подтверждаются фото или треком. В один день можно закрыть одно задание; одно и то же задание закрывают один раз за весь квест.
${bingo}
Разрешённые значения bingo_key для этого автора: ${allowedBingo}. Любое другое → null.

Схема ответа (все ключи обязательны):
{
  "is_report": boolean,        // автор СДЕЛАЛ активность (прошлое или настоящее время)
  "confidence": number,        // 0..1 — уверенность, что это отчёт
  "date": "YYYY-MM-DD" | null, // дата активности; null = дата сообщения
  "activity_types": string[],  // ключи из списка выше (обычно один; несколько, если было несколько активностей); [] если ничего
  "steps": integer | null,     // количество шагов: из текста или со скриншота шагомера
  "outdoor_steps": integer | null,   // шаги автора именно на уличной прогулке или пробежке
  "outdoor_meters": integer | null,  // явно указанная дистанция уличной прогулки или пробежки в метрах
  "bingo_key": string | null,  // ключ открытого задания бинго или null
  "bingo_explicit": boolean,   // автор сам НАЗВАЛ задание в тексте
  "bingo_confidence": number,  // 0..1 — уверенность, что задание выполнено
  "summary_ru": string         // краткое описание по-русски, до 80 символов
}

Правила:
1. is_report = true только для отчёта самого автора о подходящей активности, измеренных показателях или открытом задании бинго. Если нагрузка короче порога и других оснований для отчёта нет, is_report = false. Примеры отчётов: «пробежал 5 км», «сегодня зал», «12 000 шагов», фото с тренировки, «весь день таскал мешки с цементом», фото ведра с раствором и подпись про ремонт. НЕ отчёт: планы и намерения («завтра побегу», «собираюсь в зал»), поддержка и реакции («молодцы!», «красава», «🔥»), вопросы, обсуждение правил, шутки, еда, пересланные чужие сообщения, отчёты о чужих тренировках.
Показ еды или ужина после занятия без описания самой выполненной активности — не отчёт: упоминание «после тренировки» само по себе не подтверждает тренировку. Отдельно учитывай выполненное открытое бинго (например, фото кормушки с кормом или чай из термоса сразу после уличной тренировки). У задания может не быть отдельной базовой активности: оставь activity_types пустым.
2. confidence: ≥ 0.9 — явный отчёт с деталями; 0.75–0.9 — отчёт, но без части деталей (например, фото без подписи, где видна тренировка); 0.45–0.75 — неясно, отчёт ли это (нужно уточнить у автора); < 0.45 — скорее не отчёт. Если не уверен — покажи это через confidence, не выдумывай.
3. date: если дата не названа — null (будет взята дата сообщения). Относительные слова считай от ДАТЫ СООБЩЕНИЯ, а не от сегодня: «вчера» = день до даты сообщения, «позавчера» = два дня до, «в субботу»/«во вторник» = ближайший такой день ДО или В дату сообщения, «утром»/«вечером» = дата сообщения. Явно названная дата («3 декабря») важнее относительных слов. Если сообщение отправлено ночью (00:00–04:00) и автор пишет про «сегодня вечером»/«только что», ставь предыдущий день.
4. steps — число шагов. Бери его из двух источников:
   а) текст: «12 000 шагов», «15к шагов» → 15000, «шаги: 8543»;
   б) приложенный СКРИНШОТ ШАГОМЕРА (Mi Fitness, Health, Шаги, Google Fit, Samsung Health и т. п.), где видно дневное число шагов — обычно крупное число рядом со словом «шаги»/«steps» или столбчатым графиком по часам.
   Из скриншота бери число ТОЛЬКО если оно подписано как шаги и это итог за день. Если на скриншоте видна дата и она не совпадает с датой активности из этого сообщения — steps = null.
   НИКОГДА не считай шагами другие числа: килокалории (kcal, ккал), пульс (BPM), километры и метры, минуты и время тренировки, этажи, вес, проценты, заряд батареи, часы на экране. Скриншот тренировки (пульс, калории, длительность) шагов НЕ содержит — steps = null.
   Если явного числа шагов нет — null. Шаги могут быть отчётом сами по себе (activity_types может быть пустым).
5. Для номинации «Йети» считай только шаги и дистанцию именно пешком или бегом на улице. «В парке пробежал 4,2 км, трек показывает 5 300 шагов» → outdoor_meters = 4200, outdoor_steps = 5300. «В зале на дорожке 5 км», лыжи, велосипед, дневной итог шагомера без привязки к уличной ходьбе/бегу → оба поля null. Шаги за весь день не подменяют шаги отдельной прогулки. Не пересчитывай шаги в метры или обратно. Если известно только одно значение, другое оставь null. Если автор привёл уличный итог за день, используй его. Если в одном сообщении несколько отдельных прогулок или пробежек, сложи явно указанные дистанции и шаги для каждой величины отдельно. Число одной тренировки — нижняя граница дневного итога. Если автор позже уточнит общий результат, сохраняется больший итог за день. Короткая уличная прогулка с измеренной дистанцией или шагами — отчёт о показателях, даже когда не выполнен порог базовой активности.
6. bingo_key: выбирай только открытое задание, условия которого выполнены. Проверь пороги в описании (например, 30 минут на лыжах или для зимних забав, −5 °C и холоднее с селфи). Если подходит несколько, предпочти названное автором. bingo_explicit = true, если автор назвал задание или прямо описал выполненные условия; если ты узнаёшь задание только по фото, bingo_explicit = false. Если автор описал выполнение без вложения, всё равно укажи bingo_key: бот попросит подтверждение. Совместная тренировка или упоминание человека сами по себе не дают бинго.
7. summary_ru: короткая фраза вида «бег 5 км в парке», «зал, ноги», «12 000 шагов». Для не-отчёта — «не отчёт» или краткая суть.
8. Если сообщение переслано (forwarded) — is_report = false.`;
}

export function buildUserParts(ctx: PromptContext, images: { mime: string; data: Buffer }[]): LlmPart[] {
  const media = ctx.mediaKinds.length ? ctx.mediaKinds.map((k) => MEDIA_RU[k] ?? k).join(", ") : "нет";
  const lines = [
    `Отправитель: ${ctx.senderName}`,
    `Дата сообщения: ${ctx.messageDate} ${ctx.messageTime}`,
    `Вложения: ${media}${ctx.imageCount ? ` (изображений приложено: ${ctx.imageCount})` : ""}`,
    `Переслано: ${ctx.forwarded ? "да" : "нет"}`,
    `Упомянутые: ${ctx.mentions?.length ? ctx.mentions.map((m) => `${m.ref} (${m.name}, ${m.participant ? "участник квеста" : "НЕ участник квеста"})`).join("; ") : "нет"}`,
    `Текст сообщения:`,
    ctx.text ? `"""\n${ctx.text}\n"""` : "(без текста)",
  ];
  const parts: LlmPart[] = [{ type: "text", text: lines.join("\n") }];
  for (const img of images) parts.push({ type: "image", mime: img.mime, data: img.data });
  return parts;
}

function describeError(e: unknown): string {
  if (e instanceof z.ZodError) return e.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`).join("; ");
  return e instanceof Error ? e.message : String(e);
}

/** Calls the LLM and validates the output; one retry with the validation error appended to the user message. */
export async function extractReport(llm: LlmClient, ctx: PromptContext, images: { mime: string; data: Buffer }[]): Promise<{ extraction: Extraction; raw: string }> {
  const system = buildSystemPrompt(ctx);
  const user = buildUserParts(ctx, images);
  let lastError: unknown;
  let parts = user;
  for (let attempt = 0; attempt < 2; attempt++) {
    const { text } = await llm.complete({ system, user: parts, json: true });
    try {
      return { extraction: coerceExtraction(parseJsonLoose(text), ctx.openBingoKeys), raw: text };
    } catch (e) {
      lastError = e;
      parts = [
        ...user,
        { type: "text", text: `Предыдущий ответ не прошёл проверку: ${describeError(e)}. Ответ был:\n${text.slice(0, 1000)}\nВерни корректный JSON строго по схеме.` },
      ];
    }
  }
  throw new Error(`LLM output failed validation twice: ${describeError(lastError)}`);
}

export type Decision = { action: "save" | "ask" | "skip"; bingo: "save" | "offer" | "none"; bingoNeedsPhotoNote: boolean };

/** Threshold decisions per spec §5.3. */
export function decide(e: Extraction, proofKinds: BingoProofKind[]): Decision {
  if (!e.activity_types.length && !hasReportMetrics(e) && !e.bingo_key) {
    return { action: "skip", bingo: "none", bingoNeedsPhotoNote: false };
  }
  let action: Decision["action"] = "skip";
  if (e.is_report && e.confidence >= THRESHOLDS.save) action = "save";
  else if (e.is_report && e.confidence >= THRESHOLDS.ask) action = "ask";

  const key = e.bingo_key;
  const candidate = key !== null && e.bingo_confidence >= THRESHOLDS.bingoOffer;
  const hasProof = key !== null && proofKinds.some((kind) => acceptsBingoProof(key, kind));
  let bingo: Decision["bingo"] = "none";
  if (hasProof) {
    if (e.bingo_explicit && e.bingo_confidence >= THRESHOLDS.bingoExplicit) bingo = "save";
    else if (e.bingo_confidence >= THRESHOLDS.bingoOffer) bingo = "offer";
  }
  return { action, bingo, bingoNeedsPhotoNote: candidate && !hasProof };
}

/** Resolves the report date: explicit date or message date; rejects future and out-of-quest dates. */
export function resolveDate(e: Extraction, messageDate: string, questStart: string, questEnd: string, today: string): { date: string } | { error: "future" | "outside" } {
  const date = e.date ?? messageDate;
  if (date > today) return { error: "future" };
  if (date < questStart || date > questEnd) return { error: "outside" };
  return { date };
}
