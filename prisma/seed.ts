import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, ReportKind, ReportStatus } from "../src/generated/prisma/client";
import { todayInTz } from "../src/lib/scoring/dates";

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

/** UTC-midnight date for a `@db.Date` column. */
const d = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

type Sample = {
  date: string;
  activityType: string;
  outdoorSteps?: number;
  bingoKey?: string;
};

const participants: Array<{
  id: string;
  name: string;
  avatarEmoji: string;
  samples: Sample[];
}> = [
  {
    id: "sample-anya",
    name: "Аня",
    avatarEmoji: "🦊",
    samples: [
      { date: "2026-12-01", activityType: "run", outdoorSteps: 12400 },
      { date: "2026-12-02", activityType: "walk", outdoorSteps: 14800, bingoKey: "birds" },
      { date: "2026-12-03", activityType: "yoga" },
      { date: "2026-12-04", activityType: "run", outdoorSteps: 11300 },
      { date: "2026-12-05", activityType: "gym" },
      { date: "2026-12-06", activityType: "ski", bingoKey: "glide" },
      { date: "2026-12-07", activityType: "run", outdoorSteps: 10500 },
    ],
  },
  {
    id: "sample-dima",
    name: "Дима",
    avatarEmoji: "🐻",
    samples: [
      { date: "2026-12-01", activityType: "gym" },
      { date: "2026-12-02", activityType: "walk", outdoorSteps: 13200, bingoKey: "snowman" },
      { date: "2026-12-05", activityType: "run", outdoorSteps: 11900 },
    ],
  },
  {
    id: "sample-katya",
    name: "Катя",
    avatarEmoji: "🦉",
    samples: [
      { date: "2026-12-01", activityType: "run", outdoorSteps: 12100, bingoKey: "thermos" },
      { date: "2026-12-02", activityType: "walk", outdoorSteps: 14100 },
      { date: "2026-12-03", activityType: "yoga" },
    ],
  },
];

async function main() {
  const quest = await prisma.quest.findUniqueOrThrow({ where: { id: "winter-2026-27" } });
  const today = todayInTz(quest.timezone);
  const withSamples = process.env.SEED_SAMPLES !== "0";
  for (const { id: userId, name, avatarEmoji, samples } of withSamples ? participants : []) {
    await prisma.user.upsert({
      where: { id: userId }, create: { id: userId, name, avatarEmoji }, update: {},
    });
    const reports = samples.filter((s) => s.date <= today).flatMap((s) => {
      const base = {
        userId, questId: quest.id, date: d(s.date), status: ReportStatus.APPROVED, reviewedAt: d(s.date),
      };
      const id = `${quest.id}-${userId}-${s.date}`;
      return [
        {
          ...base, id: `${id}-activity`, kind: ReportKind.ACTIVITY, activityTypes: [s.activityType],
          steps: s.outdoorSteps, outdoorSteps: s.outdoorSteps,
        },
        ...(s.bingoKey ? [{ ...base, id: `${id}-bingo`, kind: ReportKind.BINGO, bingoKey: s.bingoKey }] : []),
      ];
    });
    await prisma.report.createMany({ data: reports, skipDuplicates: true });
  }

  const reportCount = await prisma.report.count({ where: { questId: quest.id } });
  console.log(`Quest "${quest.title}" (${quest.id}) — ${reportCount} reports\n`);
  console.log("Sign in via Telegram; usernames in TELEGRAM_ADMIN_USERNAMES become admins.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
