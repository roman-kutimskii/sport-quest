import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { computeNominations, getActiveQuest, getLeaderboard, questDates } from "@/lib/quest";
import { BINGO_TASKS } from "@/lib/bingo";
import { NOMINATIONS } from "@/lib/nominations";
import { daysBetween, formatRuDate } from "@/lib/scoring/dates";
import { formatOutdoorTotals, Snowflakes } from "@/components/snowflakes";

export const dynamic = "force-dynamic";

export default async function ResultsPage() {
  const [viewer, quest] = await Promise.all([getCurrentUser(), getActiveQuest()]);
  const { end, today } = questDates(quest);
  const visible = quest.resultsPublished || today >= end || viewer?.isAdmin;
  if (!visible) {
    return (
      <div className="card mx-auto max-w-lg p-8 text-center">
        <div className="text-5xl">🎁</div>
        <h1 className="mt-3 text-2xl font-bold">Итоги — {formatRuDate(end)}</h1>
        <p className="mt-2 text-fgm">Осталось {daysBetween(today, end)} дней. Продолжаем собирать Снежинки!</p>
        <Link href="/" className="btn-primary mt-6">К таблице</Link>
      </div>
    );
  }
  const [rows, manual] = await Promise.all([
    getLeaderboard(quest),
    prisma.nominationResult.findMany({ where: { questId: quest.id } }),
  ]);
  const auto = computeNominations(rows);
  const byId = (id: string) => rows.find((r) => r.user.id === id)?.user;
  const winners = NOMINATIONS.map((n) => {
    const m = manual.find((x) => x.key === n.key);
    const user = m
      ? byId(m.userId)
      : n.key === "northLord" ? auto.northLord?.user
      : n.key === "yeti" ? auto.yeti?.user
      : n.key === "bingoMaster" ? auto.bingoMaster?.row.user
      : undefined;
    return { ...n, user, manual: !!m };
  });

  return (
    <div className="space-y-6">
      <header className="text-center">
        <h1 className="text-3xl font-bold">🎁 Итоги · {quest.title}</h1>
        {!quest.resultsPublished && today < end && <p className="mt-1 text-sm text-fgm">Предпросмотр для организатора — итоги ещё не опубликованы.</p>}
      </header>
      <div className="grid gap-4 sm:grid-cols-2">
        {winners.map((w) => (
          <div key={w.key} className="card p-6 text-center">
            <div className="text-5xl">{w.emoji}</div>
            <h2 className="mt-2 text-lg font-bold">«{w.title}»</h2>
            <p className="text-xs text-fgm">{w.subtitle}</p>
            <div className="mt-4 text-2xl font-bold">{w.user ? `${w.user.avatarEmoji} ${w.user.name}` : "—"}</div>
          </div>
        ))}
      </div>
      <section className="card overflow-hidden">
        <h2 className="border-b border-line px-5 py-3 font-bold">Финальная таблица</h2>
        <ol className="divide-y divide-line text-sm">
          {rows.map((r) => (
            <li key={r.user.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-2">
              <span className="w-6 text-fgm">{r.rank}</span>
              <span className="flex-1 font-semibold">{r.user.avatarEmoji} {r.user.name}</span>
              <span className="text-fgm">На улице: {formatOutdoorTotals(r.score.totalOutdoorSteps, r.score.totalOutdoorMeters)}</span>
              <span className="text-fgm">бинго {r.score.bingoCompleted.length}/{BINGO_TASKS.length}</span>
              <Snowflakes n={r.score.total} />
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
