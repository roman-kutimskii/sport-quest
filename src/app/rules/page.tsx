import Link from "next/link";
import { BINGO_POINTS, BINGO_TASKS } from "@/lib/bingo";
import { NOMINATIONS } from "@/lib/nominations";

export default function RulesPage() {
  return (
    <article className="prose-sm mx-auto max-w-3xl space-y-6">
      <header>
        <h1 className="text-3xl font-bold">❄️ Зимний спортивный квест «Операция „Анти-спячка“» ⛄️</h1>
        <p className="mt-1 text-fgm">С 1 декабря 2026 года по 28 февраля 2027 года</p>
        <p className="mt-3">
          Зима вступила в свои права, а это значит — сугробы, мороз, метели и непреодолимое желание
          залечь в берлогу до весны. Но медведи пусть спят, а мы объявляем охоту за Снежинками ❄️!
        </p>
        <p className="mt-2">В этом сезоне делаем упор на свежий морозный воздух, добрые дела и зимний драйв!</p>
      </header>

      <section className="card p-5">
        <h2 className="text-lg font-bold">1. Базовые активности — 1 ❄️ за день</h2>
        <p className="mt-2">Засчитывается любая физическая нагрузка от 20 минут.</p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li><b>Улица в приоритете!</b> Бег по снегу, лыжи, сноуборд, коньки, бодрая прогулка от 10 000 шагов.</li>
          <li><b>В зале и дома</b> — тренажёрный зал, бассейн, домашняя круговая тренировка, йога или растяжка.</li>
        </ul>
        <p className="mt-3">
          Добавь в отчёт скрин трекера или шагомера, морозное селфи с улицы или видеокружок из зала
          или с лыжни.
        </p>
        <Link href="/log" className="mt-2 inline-block font-semibold text-accent-strong underline">Добавить отчёт на tl-sport.ru</Link>
      </section>

      <section className="card p-5">
        <h2 className="text-lg font-bold">2. Стрик 🔥 — серия без пропусков</h2>
        <ul className="mt-2 space-y-1">
          <li>Выложил отчёты 3 дня подряд ➡️ <b>+2 ❄️</b></li>
          <li>Держишь темп 5 дней подряд ➡️ <b>+5 ❄️</b></li>
          <li>Вся неделя без пропусков ➡️ <b>+10 ❄️</b> и почётный титул «Ледокол» на неделю!</li>
        </ul>
        <p className="mt-2 text-sm text-fgm">
          За серию засчитывается самый высокий достигнутый бонус. После 7 дней или после пропуска
          отсчёт начинается заново.
        </p>
      </section>

      <section className="card p-5">
        <h2 className="text-lg font-bold">3. Зимнее Бинго — +{BINGO_POINTS} ❄️ за задание</h2>
        <p className="mt-2">
          За день можно закрыть одно спецзадание. Каждое из {BINGO_TASKS.length} заданий засчитывается
          один раз за всю зиму. Максимум за бинго — <b>+{BINGO_TASKS.length * BINGO_POINTS} ❄️</b>.
        </p>
        <p className="mt-2 text-sm text-fgm">
          Приложи фото или трек в подтверждение. День с засчитанным заданием считается активным и продлевает стрик.
        </p>
        <ul className="mt-3 grid gap-2 sm:grid-cols-3">
          {BINGO_TASKS.map((task) => (
            <li key={task.key} className="rounded-xl bg-muted p-3">
              <div className="font-semibold">{task.emoji} {task.title}</div>
              <p className="mt-1 text-sm text-fgm">{task.description}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="card p-5">
        <h2 className="text-lg font-bold">🎁 Финальные номинации и награды — 28 февраля</h2>
        <ul className="mt-2 space-y-2">
          {NOMINATIONS.map((award) => (
            <li key={award.key}>
              <b>{award.emoji} «{award.title}»</b>
              <p>{award.subtitle}</p>
            </li>
          ))}
        </ul>
      </section>

      <p>🚀 Не дадим себе замерзнуть и зарасти жирком к весне! Стартуем прямо сейчас! Скидывайте свои сегодняшние активности в чат и ловите первые морозные Снежинки! ❄️🔥💪</p>
    </article>
  );
}
