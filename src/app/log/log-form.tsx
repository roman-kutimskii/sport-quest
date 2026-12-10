"use client";

import { useActionState, useState } from "react";
import { isVideoUrl } from "@/lib/media";
import { ACTIVITY_TYPES, BINGO_TASKS, bingoProofHint } from "@/lib/bingo";
import { submitReport, type LogState } from "./actions";

type Props = { min: string; max: string; doneBingo: string[]; bingoDates: string[]; activeDays: string[] };

export function LogForm({ min, max, doneBingo, bingoDates, activeDays }: Props) {
  const [state, action, pending] = useActionState<LogState, FormData>(submitReport, undefined);
  const [date, setDate] = useState(max);
  const [bingoKey, setBingoKey] = useState("");
  const [showBingo, setShowBingo] = useState(false);
  const [activityTypes, setActivityTypes] = useState<string[]>([]);
  const toggleActivity = (key: string) => setActivityTypes((cur) => (cur.includes(key) ? cur.filter((k) => k !== key) : [...cur, key]));
  const [picked, setPicked] = useState<{ name: string; preview: string | null }[]>([]);

  const dayHasBingo = bingoDates.includes(date);
  const dayActive = activeDays.includes(date);

  return (
    <form action={action} className="card space-y-6 p-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="date">Дата</label>
          <input id="date" name="date" type="date" className="input" value={date} min={min} max={max} onChange={(e) => {
            setDate(e.target.value);
            if (bingoDates.includes(e.target.value)) setBingoKey("");
          }} required />
          {dayActive && <p className="mt-1 text-xs text-ok">Активность за этот день уже засчитана.</p>}
        </div>
        <div>
          <label className="label" htmlFor="steps">Всего шагов за день (если считаешь)</label>
          <input id="steps" name="steps" inputMode="numeric" className="input" placeholder="10 000" />
        </div>
      </div>

      {!showBingo && (
        <button type="button" onClick={() => setShowBingo(true)} className="btn-ghost w-full">
          🎯 Добавить задание «Зимнего Бинго» (+3 ❄️)
        </button>
      )}

      {showBingo && (
      <fieldset className="space-y-3">
        <div className="flex items-center justify-between">
          <legend className="label">Задание бинго</legend>
          <button type="button" onClick={() => { setShowBingo(false); setBingoKey(""); }} className="text-xs text-fgm hover:text-fg">Убрать</button>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {BINGO_TASKS.map((t) => {
            const done = doneBingo.includes(t.key);
            const sel = bingoKey === t.key;
            return (
              <button
                key={t.key}
                type="button"
                disabled={done || dayHasBingo}
                aria-pressed={sel}
                onClick={() => setBingoKey(t.key)}
                title={done ? "Уже закрыто" : dayHasBingo ? "В этот день уже есть бинго" : t.description}
                className={`rounded-xl border p-2 text-left text-xs transition disabled:opacity-40 ${sel ? "border-accent bg-accent-soft" : "border-line bg-elev hover:bg-muted"}`}
              >
                <div className="text-lg">{t.emoji}</div>
                <div className="font-semibold leading-tight">{t.title}</div>
                {done && <div className="mt-0.5 text-ok">✓ закрыто</div>}
              </button>
            );
          })}
        </div>
        <input type="hidden" name="bingoKey" value={bingoKey} />
        {bingoKey && <p className="text-xs text-fgm">{BINGO_TASKS.find((t) => t.key === bingoKey)?.description}</p>}
        {dayHasBingo && <p className="text-xs text-fgm">На этот день бинго уже записано — по правилам одно задание в день.</p>}
      </fieldset>
      )}

      <fieldset className="space-y-3">
        <legend className="label">Активность <span className="font-normal text-fgm">— можно выбрать несколько</span></legend>
        <p className="text-xs text-fgm">Отметь тренировку любой длительности. Для бодрой прогулки нужно пройти от 10 000 шагов. За день активности начисляется 1 ❄️.</p>
        {bingoKey && <p className="text-xs text-fgm">Бинго засчитывает день активности. Если была тренировка, отметь её для статистики.</p>}
        <div className="grid grid-cols-3 gap-2">
          {ACTIVITY_TYPES.map((t) => (
            <button
              key={t.key}
              type="button"
              aria-pressed={activityTypes.includes(t.key)}
              onClick={() => toggleActivity(t.key)}
              className={`rounded-xl border p-2 text-left text-xs transition ${activityTypes.includes(t.key) ? "border-accent bg-accent-soft" : "border-line bg-elev hover:bg-muted"}`}
            >
              <div className="text-lg">{t.emoji}</div>
              <div className="font-semibold leading-tight">{t.title}</div>
            </button>
          ))}
        </div>
        {activityTypes.map((k) => <input key={k} type="hidden" name="activityType" value={k} />)}
      </fieldset>

      <fieldset className="space-y-2">
        <legend className="label">Уличная ходьба и бег для номинации «Йети»</legend>
        <p className="text-xs text-fgm">Укажи шаги или километры за весь день на улице. Уличные шаги автоматически войдут в общий счёт.</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="outdoorSteps">Шаги на улице</label>
            <input id="outdoorSteps" name="outdoorSteps" inputMode="numeric" className="input" placeholder="10 000"
              onChange={(e) => {
                if (Number(e.target.value.replace(/\s/g, "")) >= 10000 && activityTypes.length === 0) setActivityTypes(["walk"]);
              }}
            />
          </div>
          <div>
            <label className="label" htmlFor="outdoorKm">Расстояние на улице, км</label>
            <input id="outdoorKm" name="outdoorKm" inputMode="decimal" className="input" placeholder="5,2" />
          </div>
        </div>
      </fieldset>

      <div>
        <label className="label" htmlFor="proof">{bingoKey ? bingoProofHint(bingoKey) : "Подтверждение — скрин трекера, селфи, видеокружок или GPX"}</label>
        <input
          id="proof" name="proof" type="file" accept="image/*,video/*,.gpx,application/gpx+xml" multiple required={!!bingoKey} className="input file:mr-3 file:rounded-lg file:border-0 file:bg-accent-soft file:px-3 file:py-1 file:text-xs file:font-semibold file:text-accent-strong"
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []).filter((f) => f.size > 0);
            setPicked(files.map((f) => ({ name: f.name, preview: f.type.startsWith("image/") ? URL.createObjectURL(f) : null })));
          }}
        />
        {picked.length > 0 && (
          <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4">
            {picked.map((f, i) =>
              f.preview ? (
                // Local blob: preview of a not-yet-uploaded file; next/image cannot optimize it.
                // eslint-disable-next-line @next/next/no-img-element
                <img key={`${f.name}-${i}`} src={f.preview} alt="" className="aspect-square w-full rounded-xl object-cover" />
              ) : (
                <div key={`${f.name}-${i}`} className="flex aspect-square w-full items-center justify-center rounded-xl bg-muted text-3xl">{isVideoUrl(f.name) ? "🎬" : "📎"}</div>
              ),
            )}
          </div>
        )}
      </div>

      <div>
        <label className="label" htmlFor="comment">Комментарий</label>
        <textarea id="comment" name="comment" rows={2} className="input" placeholder="Пробежал по заснеженному парку и выпил чай из термоса ❄️" />
      </div>

      {state?.error && <p className="rounded-xl bg-danger-soft p-3 text-sm text-danger">{state.error}</p>}

      <button className="btn-primary w-full" disabled={pending}>
        {pending ? "Сохраняю…" : "Сохранить отчёт ❄️"}
      </button>
    </form>
  );
}
