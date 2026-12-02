import { isGpxTrack, isVideoUrl } from "./media";

export const BINGO_TASKS = [
  {
    key: "birds", emoji: "🐦", title: "Шеф-повар для пернатых",
    description: "подкормить птиц зимой! Насыпать семечек/зерна в готовую кормушку в парке или сделать и повесить свою (подтверждение — фото кормушки с кормом или пернатых гостей).",
  },
  {
    key: "snowman", emoji: "⛄️", title: "Снежный скульптор",
    description: "слепить снеговика во время уличной тренировки или прогулки. Классический, авангардный, микро-снеговик или великан — главное, чтобы с душой! (Идёт в зачёт номинации на лучшего снеговика!)",
  },
  {
    key: "glide", emoji: "🎿", title: "Повелитель скольжения",
    description: "тренировка на зимнем инвентаре: беговые или горные лыжи, коньки, сноуборд (от 30 минут).",
  },
  {
    key: "frost", emoji: "❄️", title: "Иней на ресницах",
    description: "уличная активность при отрицательной температуре (от -5°C и ниже) с морозным румяным селфи.",
  },
  {
    key: "hill", emoji: "🏔", title: "Царь Горы",
    description: "забегание/заход в снежную гору (минимум 5 подъёмов) или трейл по сугробам.",
  },
  {
    key: "thermos", emoji: "☕️", title: "Пар изо рта",
    description: "горячий чай, морс или кофе из термоса прямо на улице сразу после завершения уличной тренировки.",
  },
  {
    key: "polar", emoji: "🔦", title: "Полярная ночь",
    description: "уличная пробежка или активная прогулка в тёмное время суток (при свете фонарей или с налобным фонариком).",
  },
  {
    key: "sled", emoji: "🛷", title: "Билет в детство",
    description: "активные зимние забавы на улице: катание с горок на ледянках/ватрушках, игра в снежки (не менее 30 минут чистого фана и движения).",
  },
  {
    key: "thaw", emoji: "🧖‍♂️", title: "Великое оттаивание",
    description: "заслуженный прогрев после уличного спорта: баня, сауна, горячая ванна или уютная домашняя растяжка при свечах/гирляндах.",
  },
] as const;

export type BingoKey = (typeof BINGO_TASKS)[number]["key"];
export const BINGO_POINTS = 3;
export const BINGO_KEYS = BINGO_TASKS.map((t) => t.key);
export function isBingoKey(k: string): k is BingoKey {
  return BINGO_TASKS.some((t) => t.key === k);
}

export type BingoProofKind = "photo" | "track" | "video" | "other";

export function bingoProofKind(name: string, mime?: string | null): BingoProofKind {
  const path = name.split(/[?#]/, 1)[0];
  if (isGpxTrack(path, mime)) return "track";
  if (mime) {
    if (mime.startsWith("image/")) return "photo";
    if (mime.startsWith("video/")) return "video";
    return "other";
  }
  if (/\.(jpe?g|png|webp|heic|gif)$/i.test(path)) return "photo";
  return isVideoUrl(path) ? "video" : "other";
}

const PHOTO_PROOF_HINTS: Partial<Record<BingoKey, string>> = {
  birds: "Приложи фото кормушки с кормом или пернатых гостей.",
  frost: "Приложи морозное селфи с уличной тренировки.",
};

export function acceptsBingoProof(key: string, kind: BingoProofKind): boolean {
  return isBingoKey(key) && (kind === "photo" || (kind === "track" && !PHOTO_PROOF_HINTS[key]));
}

export function bingoProofHint(key: string): string {
  return (isBingoKey(key) && PHOTO_PROOF_HINTS[key]) || "Приложи фото, скриншот трека или файл GPX.";
}

export const ACTIVITY_TYPES: { key: string; emoji: string; title: string }[] = [
  { key: "run",      emoji: "🏃", title: "Бег" },
  { key: "ski",      emoji: "🎿", title: "Лыжи" },
  { key: "snowboard", emoji: "🏂", title: "Сноуборд" },
  { key: "skate",    emoji: "⛸️", title: "Коньки" },
  { key: "walk",     emoji: "🚶", title: "Прогулка / 10 000+ шагов" },
  { key: "gym",      emoji: "🏋️", title: "Тренажёрный зал" },
  { key: "swim",     emoji: "🏊", title: "Плавание" },
  { key: "home",     emoji: "🏠", title: "Домашняя тренировка" },
  { key: "yoga",     emoji: "🧘", title: "Йога / растяжка" },
  { key: "bike",     emoji: "🚴", title: "Велосипед" },
  { key: "workout",  emoji: "💪", title: "Воркаут" },
  { key: "other",    emoji: "✨", title: "Другое" },
];

export function activityLabel(keys: string[]): { emoji: string; title: string } {
  const found = keys.map((k) => ACTIVITY_TYPES.find((t) => t.key === k)).filter((t) => t !== undefined);
  if (!found.length) return { emoji: "✨", title: "Активность" };
  return { emoji: found.map((t) => t.emoji).join(""), title: found.map((t) => t.title).join(" + ") };
}
