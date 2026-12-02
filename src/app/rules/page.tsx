import { BINGO_TASKS } from "@/lib/bingo";
import { NOMINATIONS } from "@/lib/nominations";

export default function RulesPage() {
  return (
    <article className="prose-sm mx-auto max-w-3xl space-y-6">
      <header>
        <h1 className="text-3xl font-bold">❄️ ЗИМНИЙ СПОРТИВНЫЙ КВЕСТ: «ОПЕРАЦИЯ „АНТИ-СПЯЧКА“» ⛄️</h1>
        <p className="mt-1 text-fgm">⏱️ Сроки проведения: с 1 декабря по 28 февраля</p>
        <p className="mt-1">
          Отчёты добавляем сюда: <a href="http://tl-sport.ru" className="font-semibold text-accent-strong underline">http://tl-sport.ru</a>
        </p>
        <p className="mt-3">Зима вступила в свои права, а это значит — сугробы, мороз, метели и непреодолимое желание залечь в берлогу до весны. Но медведи пусть спят, а мы объявляем охоту за Снежинками ❄️!</p>
        <p className="mt-2">В этом сезоне делаем упор на свежий морозный воздух, добрые дела и зимний драйв!</p>
      </header>

      <section className="space-y-4">
        <h2 className="text-xl font-bold">⚙️ Как фармить Снежинки ❄️:</h2>
        <section className="card p-5">
          <h3 className="text-lg font-bold">1. Базовые активности (1 день активности = 1 ❄️):</h3>
          <p className="mt-2">Засчитывается любая физическая нагрузка от 20 минут:</p>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li><b>Улица (в приоритете!):</b> бег по снегу, лыжи, сноуборд, коньки, бодрая прогулка от 10 000+ шагов.</li>
            <li><b>Зал и дом:</b> тренажёрный зал, бассейн, домашняя круговая, йога/растяжка.</li>
          </ul>
          <p className="mt-3"><b>Формат отчёта:</b> скрин трекера/шагомера, морозное селфи с улицы или видеокружок из зала/с лыжни.</p>
        </section>

        <section className="card p-5">
          <h3 className="text-lg font-bold">2. Комбо-множители за серию без пропусков (Стрик 🔥):</h3>
          <ul className="mt-2 space-y-1">
            <li>Выложил отчёты 3 дня подряд ➡️ <b>+2 ❄️</b></li>
            <li>Держишь темп 5 дней подряд ➡️ <b>+5 ❄️</b></li>
            <li>Вся неделя без пропусков (7 дней подряд) ➡️ <b>+10 ❄️</b> и почётный титул «Ледокол» на неделю!</li>
          </ul>
        </section>

        <section className="card p-5">
          <h3 className="text-lg font-bold">3. «Зимнее Бинго» (+3 ❄️ за каждое задание):</h3>
          <h4 className="mt-3 font-semibold">⚠️ Важные правила Бинго:</h4>
          <p className="mt-1">В один день можно закрыть только 1 спец-задание.</p>
          <p className="mt-1">Каждое задание выполняется и засчитывается только 1 раз за всю зиму (всего 9 заданий, максимум +27 ❄️ в личный зачёт).</p>
          <h4 className="mt-4 font-semibold">Список заданий (подтверждение фото или треком):</h4>
          <ul className="mt-2 grid gap-2 sm:grid-cols-2">
            {BINGO_TASKS.map((task) => (
              <li key={task.key} className="rounded-xl bg-muted p-3 text-sm">
                <b>{task.emoji} «{task.title}»</b> — {task.description}
              </li>
            ))}
          </ul>
        </section>
      </section>

      <section className="card p-5">
        <h2 className="text-lg font-bold">🎁 Финальные номинации и награды (28 февраля):</h2>
        <ul className="mt-2 space-y-2">
          {NOMINATIONS.map((award) => (
            <li key={award.key}>
              <b>{award.emoji} «{award.title}»</b> — {award.subtitle}
            </li>
          ))}
        </ul>
      </section>

      <p>🚀 Не дадим себе замерзнуть и зарасти жирком к весне! Стартуем прямо сейчас! Скидывайте свои сегодняшние активности в чат и ловите первые морозные Снежинки! ❄️🔥💪</p>
    </article>
  );
}
