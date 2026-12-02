export const NOMINATIONS = [
  { key: "northLord", emoji: "👑", title: "Владыка Севера", subtitle: "абсолютный чемпион по сумме всех набранных Снежинок ❄️ за зиму." },
  { key: "yeti", emoji: "👣", title: "Йети: Повелитель сугробов", subtitle: "главный ходок/бегун зимы (абсолютный рекордсмен по километражу/шагам, намотанным на улице)." },
  { key: "bingoMaster", emoji: "🎯", title: "Мастер Зимнего Бинго", subtitle: "первый, кто закроет все 9 заданий квеста." },
  { key: "snowman", emoji: "⛄️", title: "Снеговик Года", subtitle: "автор самого креативного, эпичного или смешного снеговика (победителя выберем общим голосованием в чате!)." },
] as const;
export type NominationKey = (typeof NOMINATIONS)[number]["key"];
