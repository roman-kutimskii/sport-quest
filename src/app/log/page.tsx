import { requireUser } from "@/lib/auth";
import { getActiveQuest, getUserBreakdown, questDates } from "@/lib/quest";
import { formatRuDate } from "@/lib/scoring/dates";
import { LogForm } from "./log-form";

export const dynamic = "force-dynamic";

export default async function LogPage() {
  const user = await requireUser();
  const quest = await getActiveQuest();
  const { start, end, today } = questDates(quest);
  if (today < start) {
    return <p className="card mx-auto max-w-2xl p-5">Отчёты можно будет добавлять с {formatRuDate(start)}.</p>;
  }
  const data = await getUserBreakdown(quest, user.id);
  const doneBingo = data?.score.bingoCompleted.map((b) => b.key) ?? [];
  const pendingBingo = data?.reports.filter((r) => r.kind === "BINGO" && r.status === "PENDING").map((r) => r.bingoKey!) ?? [];
  const bingoDates = data?.reports.filter((r) => r.kind === "BINGO" && r.status !== "REJECTED").map((r) => r.date.toISOString().slice(0, 10)) ?? [];
  const activeDays = data?.score.activeDays ?? [];

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="text-2xl font-bold">Записать отчёт ❄️</h1>
      {!quest.autoApprove && (
        <p className="text-sm text-fgm">Отчёт попадёт на проверку организатору и засчитается после одобрения.</p>
      )}
      <LogForm
        min={start}
        max={today < end ? today : end}
        doneBingo={[...doneBingo, ...pendingBingo]}
        bingoDates={bingoDates}
        activeDays={activeDays}
      />
    </div>
  );
}
