/**
 * Eval set for the LLM extraction prompt (see SPEC-TELEGRAM-BOT.md §9). Run with `npm run bot:eval`.
 * Cases are text-only unless they name fixture `images` (see scripts/fixtures/README.md);
 * `expect` lists what a correct extraction must satisfy.
 * Default message date: Thursday, 10 December 2026, 19:00 Moscow.
 */
import type { Mention } from "@/lib/bot/extraction";

export type EvalCase = {
  text: string;
  mediaKinds?: ("photo" | "video")[];
  /** Image fixtures sent with the message, as file names under scripts/fixtures/. A case whose
   *  fixtures are missing is skipped by the runner (the files are local, not committed). */
  images?: string[];
  /** Overrides MESSAGE_DATE for this case (image fixtures carry their own date on screen). */
  messageDate?: string;
  /** Users mentioned in the text (what the bot parses from entities), as passed to the prompt. */
  mentions?: Mention[];
  expect: {
    is_report: boolean;
    /** Expected band when is_report: "save" (≥0.75) | "ask" (0.45–0.75); omitted → any. */
    band?: "save" | "ask";
    activity_types?: string[];
    steps?: number | null;
    outdoor_steps?: number | null;
    outdoor_meters?: number | null;
    date?: string;
    bingo_key?: string | null;
    bingo_explicit?: boolean;
  };
};

export const MESSAGE_DATE = "2026-12-10";
export const MESSAGE_TIME = "19:00";
const MASHA: Mention = { ref: "masha", name: "Маша", participant: true };
export const EVAL_SET: EvalCase[] = [
  // clear reports
  { text: "Пробежал 5 км ❄️", mediaKinds: ["photo"], expect: { is_report: true, band: "save", activity_types: ["run"], date: "2026-12-10" } },
  { text: "Сегодня зал, ноги 💪", expect: { is_report: true, band: "save", activity_types: ["gym"] } },
  { text: "Йога 30 минут перед сном", expect: { is_report: true, band: "save", activity_types: ["yoga"] } },
  { text: "Проехал на веле 20 км до работы и обратно", expect: { is_report: true, band: "save", activity_types: ["bike"] } },
  { text: "Бассейн, 1 км", expect: { is_report: true, band: "save", activity_types: ["swim"] } },
  { text: "Зарядка дома сделана ✅", expect: { is_report: true, band: "save", activity_types: ["home"] } },
  { text: "Турники во дворе, 5 подходов подтягиваний", expect: { is_report: true, band: "save", activity_types: ["workout"] } },
  { text: "Прогулка 12 000 шагов", expect: { is_report: true, band: "save", activity_types: ["walk"], steps: 12000 } },
  { text: "14 532 шага за день", expect: { is_report: true, steps: 14532 } },
  { text: "12к шагов сегодня", expect: { is_report: true, steps: 12000 } },
  { text: "Отчёт: бег 6 км, 11 200 шагов", expect: { is_report: true, band: "save", activity_types: ["run"], steps: 11200 } },
  { text: "Утром пробежка 5 км, вечером йога полчаса", expect: { is_report: true, band: "save", activity_types: ["run", "yoga"] } },
  { text: "Зал + бассейн сегодня, устал 😅", expect: { is_report: true, band: "save", activity_types: ["gym", "swim"] } },
  // photo without caption — any band, the model decides from the image alone
  { text: "", mediaKinds: ["photo"], images: ["photo-workout.jpg"], expect: { is_report: true } },
  { text: "Час в тренажёрке", mediaKinds: ["photo"], expect: { is_report: true, band: "save", activity_types: ["gym"] } },
  { text: "Сходила на пилатес", expect: { is_report: true, band: "save" } },
  { text: "Погоняли в футбол с ребятами", expect: { is_report: true, band: "save" } },

  // heavy physical work counts as «other», even when the author says it was not sport
  { text: "Спортивных достижений сегодня нет, но есть небольшие строительные ⚒️", mediaKinds: ["photo"], expect: { is_report: true, band: "save", activity_types: ["other"] } },
  { text: "Весь день штукатурила стены на даче, руки отваливаются", expect: { is_report: true, band: "save", activity_types: ["other"] } },
  { text: "Переезд: таскали шкафы на 5 этаж без лифта", mediaKinds: ["photo"], expect: { is_report: true, band: "save", activity_types: ["other"] } },
  { text: "Два часа копал грядки в огороде", expect: { is_report: true, band: "save", activity_types: ["other"] } },
  { text: "Помыла посуду и приготовила ужин, устала", expect: { is_report: false } },
  { text: "Весь день на работе за компом, никакого спорта", expect: { is_report: false } },

  // relative dates
  { text: "Вчера пробежала 3 км, забыла написать", expect: { is_report: true, activity_types: ["run"], date: "2026-12-09" } },
  { text: "Позавчера был зал", expect: { is_report: true, activity_types: ["gym"], date: "2026-12-08" } },
  { text: "В понедельник бегал 5 км", expect: { is_report: true, activity_types: ["run"], date: "2026-12-07" } },
  { text: "Утром сделал зарядку", expect: { is_report: true, activity_types: ["home"], date: "2026-12-10" } },
  { text: "8 декабря — велик 15 км", expect: { is_report: true, activity_types: ["bike"], date: "2026-12-08" } },

  // Each winter task has its own proof and conditions. A bingo can be reported on its own.
  { text: "Шеф-повар для пернатых — наполнил кормушку семечками, вот фото", mediaKinds: ["photo"], expect: { is_report: true, activity_types: [], bingo_key: "birds", bingo_explicit: true } },
  { text: "Снежный скульптор: во время прогулки слепили снеговика ⛄️", mediaKinds: ["photo"], expect: { is_report: true, bingo_key: "snowman", bingo_explicit: true } },
  { text: "Повелитель скольжения! 30 минут катался на коньках", mediaKinds: ["photo"], expect: { is_report: true, activity_types: ["skate"], bingo_key: "glide", bingo_explicit: true } },
  { text: "Иней на ресницах: 40 минут бегал на улице в −5 °C, вот селфи", mediaKinds: ["photo"], expect: { is_report: true, activity_types: ["run"], bingo_key: "frost", bingo_explicit: true } },
  { text: "Царь Горы: пять раз забежала на снежную горку", mediaKinds: ["photo"], expect: { is_report: true, bingo_key: "hill", bingo_explicit: true } },
  { text: "Пар изо рта — пью морс из термоса на улице сразу после пробежки", mediaKinds: ["photo"], expect: { is_report: true, bingo_key: "thermos", bingo_explicit: true } },
  { text: "Полярная ночь: пробежал 5 км по тёмному парку с фонариком", mediaKinds: ["photo"], expect: { is_report: true, activity_types: ["run"], bingo_key: "polar", bingo_explicit: true } },
  { text: "Билет в детство — полчаса играли в снежки во дворе", mediaKinds: ["photo"], expect: { is_report: true, bingo_key: "sled", bingo_explicit: true } },
  { text: "Великое оттаивание: после бега по парку прогрелся в сауне", mediaKinds: ["photo"], expect: { is_report: true, bingo_key: "thaw", bingo_explicit: true } },
  { text: "На лыжах катался ровно 20 минут", mediaKinds: ["photo"], expect: { is_report: true, activity_types: ["ski"], bingo_key: null } },
  { text: "25 минут на сноуборде", mediaKinds: ["photo"], expect: { is_report: true, activity_types: ["snowboard"], bingo_key: null } },
  { text: "Пробежка в парке 25 минут при −3 °C, селфи", mediaKinds: ["photo"], expect: { is_report: true, bingo_key: null } },
  { text: "Зарядка всего 15 минут", expect: { is_report: true, band: "save" } },

  // Short and segmented workouts earn the same daily credit.
  { text: "Сегодня на дорожке часы разбили пробежку на отрезки 07:00, 17:24, 03:03 и 05:00.", expect: { is_report: true, band: "save", activity_types: ["run"] } },
  { text: "Моя тренировка: бег на дорожке 08:15, сразу после — велотренажёр 11:45.", expect: { is_report: true, band: "save", activity_types: ["run", "bike"] } },
  { text: "Комплекс дома занял 19 минут 54 секунды.", expect: { is_report: true, band: "save", activity_types: ["home"] } },
  { text: "Бегал на дорожке 18 минут всего: два отрезка по 9 минут, между ними 5 минут отдыха.", expect: { is_report: true, band: "save", activity_types: ["run"] } },
  { text: "Покрутил педали на велотренажёре всего минуту.", expect: { is_report: true, band: "save", activity_types: ["bike"] } },
  {
    text: "Побегал, офп ну и походил)", mediaKinds: ["photo"], images: ["segmented-workout.jpg"], messageDate: "2026-12-08",
    expect: { is_report: true, band: "save", activity_types: ["run", "other"], date: "2026-12-08", steps: null, outdoor_meters: null, bingo_key: null },
  },
  {
    text: "Сегодняшний комплекс", mediaKinds: ["photo"], images: ["workout-19m54s.jpg"], messageDate: "2026-12-09",
    expect: { is_report: true, band: "save", date: "2026-12-09", steps: null, bingo_key: null },
  },

  // Mentions do not award a winter bingo. Only explicit outdoor on-foot totals count for the Yeti title.
  { text: "Пробежали 5 км по парку с @masha за полчаса ❄️", mentions: [MASHA], expect: { is_report: true, activity_types: ["run"], outdoor_meters: 5000, outdoor_steps: null, bingo_key: null } },
  { text: "Прогулялся по набережной: 11 000 шагов на улице, 7,5 км", expect: { is_report: true, activity_types: ["walk"], steps: 11000, outdoor_steps: 11000, outdoor_meters: 7500 } },
  { text: "Моя прогулка на улице: 7 000 шагов", expect: { is_report: true, activity_types: [], steps: 7000, outdoor_steps: 7000 } },
  { text: "5 км на беговой дорожке в зале за 30 минут", expect: { is_report: true, outdoor_steps: null, outdoor_meters: null } },
  { text: "Лыжная тренировка по лесу, прошёл 7 км за час", expect: { is_report: true, activity_types: ["ski"], outdoor_steps: null, outdoor_meters: null } },
  { text: "@masha завтра идём в зал?", mentions: [MASHA], expect: { is_report: false } },

  // steps from an attached pedometer screenshot (rule 4b). The fixtures are screenshots of
  // 2026-09-07, so these cases run with that message date — see `messageDate`.
  {
    text: "Всем добрый вечер! А я сегодня в перерыве между работой сделал растяжку.",
    mediaKinds: ["photo"], images: ["steps-7264.png"], messageDate: "2026-09-07",
    expect: { is_report: true, band: "save", activity_types: ["yoga"], steps: 7264, date: "2026-09-07" },
  },
  {
    // 7264 is under the 10 000 that makes a day a «прогулка», so this is a steps-only report
    text: "Шаги за сегодня",
    mediaKinds: ["photo"], images: ["steps-7264.png"], messageDate: "2026-09-07",
    expect: { is_report: true, band: "save", activity_types: [], steps: 7264 },
  },
  // same screenshot posted in December: the date on screen no longer matches → no steps
  {
    text: "Сегодня был зал",
    mediaKinds: ["photo"], images: ["steps-7264.png"],
    expect: { is_report: true, activity_types: ["gym"], steps: null, date: "2026-12-10" },
  },
  // a workout summary screenshot has kcal / BPM / duration but no steps → steps stays null
  {
    text: "Сделал растяжку в перерыве",
    mediaKinds: ["photo"], images: ["workout-flexibility.png"], messageDate: "2026-09-07",
    expect: { is_report: true, band: "save", activity_types: ["yoga"], steps: null },
  },
  {
    text: "Итоги тренировки",
    mediaKinds: ["photo"], images: ["workout-flexibility.png", "streak-congrats.png"], messageDate: "2026-09-07",
    expect: { is_report: true, steps: null },
  },

  // text-only regression: numbers that are not steps must never land in steps
  { text: "Пробежал 6 км, сжёг 173 ккал, средний пульс 86", expect: { is_report: true, activity_types: ["run"], steps: null } },
  { text: "Тренировка 24 минуты, 131 ккал", expect: { is_report: true, steps: null } },
  { text: "Полчаса ходил по лестнице, поднялся на 9 этаж", mediaKinds: ["photo"], expect: { is_report: true, steps: null } },

  // not reports: chatter, encouragement, plans, questions
  { text: "Молодцы! 🔥", expect: { is_report: false } },
  { text: "Завтра побегу, обещаю", expect: { is_report: false } },
  { text: "Кто-нибудь идёт в зал в субботу?", expect: { is_report: false } },
  { text: "Какая же красивая зима сегодня", expect: { is_report: false } },
  { text: "Как считаются баллы за стрик?", expect: { is_report: false } },
  { text: "Огонь, так держать 💪", expect: { is_report: false } },
  { text: "Всем привет, я новенький", expect: { is_report: false } },
  { text: "Планирую с понедельника йогу по утрам", expect: { is_report: false } },
  { text: "Ох, болит спина после вчерашнего", expect: { is_report: false } },
  { text: "Ужин после тренировки 🍝", mediaKinds: ["photo"], expect: { is_report: false } },
  { text: "Кто хочет со мной на пробежку в 7 утра?", expect: { is_report: false } },
  { text: "Ссылка на правила: tl-sport.ru/rules", expect: { is_report: false } },
  { text: "Хочу на плавание записаться, посоветуйте бассейн", expect: { is_report: false } },

  // future / edge dates
  { text: "В воскресенье пробегу 10 км", expect: { is_report: false } },
  { text: "30 ноября пробежал 5 км", expect: { is_report: true, activity_types: ["run"], date: "2026-11-30" } }, // pre-quest → the worker drops it
];
