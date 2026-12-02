export const NOMINATIONS = [
  { key: "northLord", emoji: "👑", title: "Владыка Севера", subtitle: "Абсолютный чемпион по сумме Снежинок за зиму." },
  { key: "yeti", emoji: "👣", title: "Йети: Повелитель сугробов", subtitle: "Ходок или бегун с рекордом по километрам или шагам на улице." },
  { key: "bingoMaster", emoji: "🎯", title: "Мастер Зимнего Бинго", subtitle: "Первый участник, который закрыл все девять заданий." },
  { key: "snowman", emoji: "⛄️", title: "Снеговик Года", subtitle: "Автора самого креативного, эпичного или смешного снеговика выбираем общим голосованием в чате." },
] as const;
export type NominationKey = (typeof NOMINATIONS)[number]["key"];
