"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { getActiveQuest } from "@/lib/quest";
import { saveProofs } from "@/lib/upload";
import { acceptsBingoProof, bingoProofHint, bingoProofKind } from "@/lib/bingo";
import { createReport } from "@/lib/reports/create";

export type LogState = { error?: string; ok?: boolean } | undefined;

export async function submitReport(_prev: LogState, formData: FormData): Promise<LogState> {
  const user = await requireUser();
  const quest = await getActiveQuest();

  const date = String(formData.get("date") ?? "");
  const activityTypes = formData.getAll("activityType").map(String).filter(Boolean);
  const stepsRaw = String(formData.get("steps") ?? "").replace(/\s/g, "");
  const outdoorStepsRaw = String(formData.get("outdoorSteps") ?? "").replace(/\s/g, "");
  const outdoorKmRaw = String(formData.get("outdoorKm") ?? "").trim().replace(",", ".");
  const comment = String(formData.get("comment") ?? "");
  const bingoKey = String(formData.get("bingoKey") ?? "");
  const files = formData.getAll("proof").filter((f): f is File => f instanceof File && f.size > 0);

  if ((stepsRaw && !/^\d+$/.test(stepsRaw)) || (outdoorStepsRaw && !/^\d+$/.test(outdoorStepsRaw))) {
    return { error: "Введи число шагов целым числом." };
  }
  if (outdoorKmRaw && !/^\d+(\.\d{1,3})?$/.test(outdoorKmRaw)) {
    return { error: "Введи расстояние в километрах с точностью до метра, например 5,25." };
  }
  const steps = stepsRaw ? Number(stepsRaw) : null;
  const outdoorSteps = outdoorStepsRaw ? Number(outdoorStepsRaw) : null;
  const outdoorMeters = outdoorKmRaw ? Math.round(Number(outdoorKmRaw) * 1000) : null;
  if (bingoKey && !files.some((file) => acceptsBingoProof(bingoKey, bingoProofKind(file.name, file.type)))) {
    return { error: bingoProofHint(bingoKey) };
  }

  let proofUrls: string[] = [];
  try {
    proofUrls = await saveProofs(files);
  } catch (e) {
    return { error: (e as Error).message };
  }

  const result = await createReport({ userId: user.id, quest, date, activityTypes, steps, outdoorSteps, outdoorMeters, bingoKey, comment, proofUrls, source: "WEB" });
  if (!result.ok) return { error: result.error };

  revalidatePath("/");
  revalidatePath(`/u/${user.id}`);
  redirect(`/u/${user.id}?saved=1`);
}

export async function deleteOwnReport(formData: FormData) {
  const user = await requireUser();
  const id = String(formData.get("id") ?? "");
  const report = await prisma.report.findUnique({ where: { id } });
  if (!report || report.userId !== user.id) return;
  await prisma.report.delete({ where: { id } });
  revalidatePath("/");
  revalidatePath(`/u/${user.id}`);
}
