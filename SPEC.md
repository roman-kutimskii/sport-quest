# Sport Quest Tracker — Specification

Online tracker for the winter sport quest «Операция „Анти-спячка“», running from 1 December 2026
to 28 February 2027. Participants log activities on [tl-sport.ru](https://tl-sport.ru). The tracker
awards Snowflakes (❄️) and shows streaks, bingo progress and the leaderboard.

## 1. Scope

**In scope (v1)**
- Participants log activities and bingo tasks with photos, videos or GPX tracks according to the task.
- Automatic scoring per the quest rules (section 3).
- Leaderboard and per-participant profile.
- Outdoor walking and running totals for the «Йети: Повелитель сугробов» nomination.
- Admin moderation: approve / reject reports, adjust points manually, manage participants.

**Out of scope (v1)**
- Integration with Strava / Apple Health / Google Fit (possible v2).
- Telegram bot ingestion of chat posts — specified separately in [SPEC-TELEGRAM-BOT.md](SPEC-TELEGRAM-BOT.md).
- Participants vote for «Снеговик Года» in the chat. The organizer records the winner in the tracker.

## 2. Roles

| Role | Can do |
|---|---|
| Participant | Log own activities, upload proof, view leaderboard and profiles |
| Admin (quest organizer) | Everything a participant can, plus moderation, manual point adjustments, managing participants and quest dates, awarding final nominations |
| Viewer (optional) | Read-only leaderboard via public link |

Authentication: magic link by email or Telegram login. Keep it simple; one admin flag on the user.

## 3. Scoring Rules (source of truth)

All dates are calendar days in the quest timezone (configurable, default Europe/Moscow).
Quest range: 2026-12-01 to 2027-02-28 inclusive.

### 3.1 Base activity — 1 ❄️ per active day
A day is *active* if at least one approved activity report exists for that date.
Multiple activities on one day still give exactly 1 ❄️.

Any physical activity of at least 20 minutes qualifies. For a workout recorded in segments,
add their active durations across exercises and apply the threshold once to the whole workout.
Outdoor examples include running in snow,
skiing, snowboarding, skating and brisk walks of at least 10,000 steps. Indoor activities include
gym workouts, swimming, home circuits, yoga and stretching. Participants submit a tracker or
pedometer screenshot, an outdoor selfie or a short video from their workout.

### 3.2 Streak bonuses 🔥
A streak is a run of consecutive active days. Bonuses are awarded when a streak *reaches* a length:

| Streak length reached | Bonus |
|---|---|
| 3 days | +2 ❄️ |
| 5 days | +5 ❄️ |
| 7 days | +10 ❄️ and title «Ледокол» for 7 days |

Interpretation decisions (confirmed with the organizer, 2026-09-04):
- Only the **highest** milestone reached within one streak counts: a 7-day streak yields 10 bonus ❄️
  (not 2 + 5 + 10). Reaching 5 replaces the +2 with +5; reaching 7 replaces the +5 with +10.
- After 7 days the counter **resets** and the next 7 consecutive days award the bonuses again
  (day 10 gives +2, day 12 gives +5 instead, day 14 gives +10 instead, etc.).
- One missed day breaks the streak; bonuses already earned are kept, the next active day starts a new streak at 1.
- The «Ледокол» title is displayed on the profile and leaderboard for 7 days from the award date.

### 3.3 Winter Bingo — +3 ❄️ per task
Nine tasks, each completable **once** per quest, **at most one task per calendar day** per participant.
Maximum +27 ❄️.

| Key | Task | Typical proof |
|---|---|---|
| `birds` | 🐦 «Шеф-повар для пернатых» — fill a park bird feeder with seeds or grain, or make and hang a feeder | photo of the filled feeder or birds |
| `snowman` | ⛄️ «Снежный скульптор» — build a snowman during an outdoor workout or walk. Entries qualify for «Снеговик Года» | photo |
| `glide` | 🎿 «Повелитель скольжения» — at least 30 minutes of cross-country or downhill skiing, skating or snowboarding | photo/track |
| `frost` | ❄️ «Иней на ресницах» — outdoor activity at −5 °C or colder | outdoor selfie |
| `hill` | 🏔 «Царь Горы» — climb a snowy hill at least five times or follow a trail through snowdrifts | photo/track |
| `thermos` | ☕️ «Пар изо рта» — hot tea, fruit drink or coffee from a thermos outside immediately after an outdoor workout | photo |
| `polar` | 🔦 «Полярная ночь» — outdoor run or brisk walk after dark under streetlights or with a headlamp | photo/track |
| `sled` | 🛷 «Билет в детство» — at least 30 minutes of active outdoor play, such as sledding, snow tubing or a snowball fight | photo/track |
| `thaw` | 🧖‍♂️ «Великое оттаивание» — warm up after outdoor exercise in a bathhouse, sauna or hot bath, or stretch at home by candlelight or string lights | photo |

The feeder and frost selfie tasks require a photo. The other tasks accept a photo, a tracker screenshot
or a GPX file. Approved and pending bingo reports reserve the task and date for that participant.

An approved bingo task **does** mark the day active (confirmed with the organizer, 2026-09-04),
so a bingo day earns the base ❄️ and extends the streak like any activity.

### 3.4 Outdoor steps and distance
Participants can record daily totals for outdoor walks and runs in steps or kilometres. For each
unit the largest total submitted for a date counts. The tracker compares the
two season totals separately. When different participants lead in steps and distance, the organizer
selects the «Йети: Повелитель сугробов» winner. To log a qualifying brisk walk as an active day,
select the walk activity.

### 3.5 Manual adjustments
Admin can add or subtract ❄️ for a participant with a mandatory comment. Adjustments appear in the
participant's history.

### 3.6 Total score
```
total = active_days
      + sum(streak_bonuses)
      + 3 * approved_bingo_tasks
      + sum(manual_adjustments)
```
Scores are recomputed from the event log on every change (no stored running totals as source of
truth); cache the result per participant.

## 4. Final Nominations (28 February 2027)

| Nomination | Rule | Computed |
|---|---|---|
| 👑 «Владыка Севера» | Highest total Snowflakes | Automatic |
| 👣 «Йети: Повелитель сугробов» | Most outdoor walking/running, measured in steps or kilometres | Automatic when the metrics agree or only one is available. Organizer chooses between different leaders |
| 🎯 «Мастер Зимнего Бинго» | First to have all 9 bingo tasks approved (by date of the 9th task, ties by submission time) | Automatic |
| ⛄️ «Снеговик Года» | Most creative, epic or funny snowman | Participants vote in chat, organizer records the winner |

Admin can override any automatic winner. Results open on 28 February, or earlier if the organizer publishes them.

## 5. Data Model

```
User
  id, name, avatar_url, telegram_handle?, email?, is_admin, created_at

Quest
  id, title, start_date, end_date, timezone, is_active

Report                       -- every submitted claim, immutable except status
  id, user_id, quest_id
  kind: 'activity' | 'bingo' | 'steps'
  date                       -- the day being claimed
  activity_types[]           -- for kind = activity; several when the day had more than one
  bingo_key?                 -- for kind = bingo
  steps?                     -- daily step count
  outdoor_steps?, outdoor_meters?  -- daily outdoor walking/running totals
  comment?, proof_urls[]
  status: 'pending' | 'approved' | 'rejected'
  reviewed_by?, reviewed_at?, reject_reason?
  created_at

Adjustment
  id, user_id, quest_id, delta, comment, created_by, created_at

Award                        -- derived, rebuilt by the scoring job
  id, user_id, quest_id
  type: 'streak_3' | 'streak_5' | 'streak_7' | 'icebreaker_title'
  date_awarded, points, valid_until?

NominationResult
  quest_id, nomination_key, user_id, is_manual_override, published_at
```

Constraints:
- One completion per `(user_id, quest_id, bingo_key)`.
- At most one approved bingo report per `(user_id, quest_id, date)`.
- `date` must fall within the quest range.

## 6. Scoring Engine

Pure function `computeScore(reports[], adjustments[], quest) -> ScoreBreakdown`:

1. Build `activeDays: Set<date>` from approved reports where `kind ∈ {activity, bingo}`.
2. Walk days from `start_date` to `min(today, end_date)`; maintain current streak length.
   On reaching 3 / 5 / 7 emit awards whose value is the increment over the previous milestone
   (2, 3, 5) so the streak total equals the highest milestone; on 7 reset streak counter to 0.
3. Collect approved bingo reports → 3 ❄️ each.
4. Sum adjustments.
5. Return `{ activeDays, streakBonus, bingoPoints, adjustments, total, currentStreak, awards[] }`.

Must be deterministic and covered by unit tests, including:
- 7-day streak → 10 bonus, title valid 7 days.
- 8-day streak → 10; 10-day streak → 12; 14-day streak → 20.
- Gap of one day resets streak.
- Two bingo tasks on one day → second rejected.
- Retroactive approval of an earlier day recomputes streaks correctly.

## 7. Pages

### 7.1 Leaderboard (home)
- Table: rank, avatar + name, total ❄️, active days, current streak 🔥, bingo progress (n/9),
  outdoor totals, badges («Ледокол» if active).
- Sort by total (default), steps, bingo, streak.
- Quest countdown («N days left») and quest dates.
- Highlight the current user's row.

### 7.2 Participant profile
- Score breakdown (base / streak / bingo / adjustments).
- Calendar heatmap for December through February showing active days, streak bonuses, bingo days, pending/rejected marks.
- Bingo card: 3×3 grid, completed cells with date and proof thumbnail.
- Step chart per week.
- Full report history with proof gallery.

### 7.3 Log activity (participant)
- Form fields include the date, activity types, steps, outdoor steps or kilometres, comment
  and supporting photo, video or GPX uploads (up to 50 MB per file).
- Optional bingo task selector; validation errors shown inline (already done / another task today).
- Submissions go to `pending` unless quest setting `auto_approve = true`.

### 7.4 Admin
- Moderation queue: pending reports with proof preview, approve / reject with reason, bulk approve.
- Participants: deactivate, toggle admin.
- Adjustments: add delta with comment.
- Quest settings: dates, timezone, auto-approve, publish results.
- Nominations: view computed winners, override, publish.

### 7.5 Results (after publication)
- Four nomination cards with winners, top-3 for score and steps, full bingo masters list.

## 8. Notifications (v1 minimal)
- Email/Telegram message on report approval or rejection.
- Daily reminder at 20:00 to participants with no report today (opt-in).
- Streak milestone message («7 дней! Ты — Ледокол 🔥»).

## 9. Non-functional
- Mobile-first UI; most reports will be submitted from a phone.
- Proof storage: object storage (S3-compatible) with signed URLs; thumbnails generated on upload.
- Expected load: ≤ 50 participants, ≤ 200 reports/day. A single small server and Postgres suffice.
- Russian UI text; the code and keys in English.
- Export: CSV of all reports and the final leaderboard.

## 10. Suggested Stack
- Next.js (App Router) + TypeScript, Tailwind.
- Postgres + Prisma (or Drizzle).
- Auth: NextAuth with email magic link and Telegram provider.
- Storage: S3 / Cloudflare R2.
- Hosting: Vercel or a single VPS with Docker Compose.

## 11. Open Questions for the Organizer

All resolved with the organizer on 2026-09-04 (implemented):

1. Streak bonuses: only the highest milestone reached counts; the counter resets after day 7 or on a missed day.
2. A bingo task alone counts as the day's activity.
3. Steps ≥10 000 plus a workout on the same day give only 1 ❄️.
4. Reports are auto-approved with post-hoc rejection (admin can switch to moderation).
5. Backfilling: any date within the quest, up to today.
6. Single quest timezone (Europe/Moscow).

Auth is Telegram OpenID Connect; any Telegram account may sign in and gets a participant created. Notifications and CSV export are not built yet.

## 12. Milestones
1. **M1 — Core (week 1):** auth, data model, log activity, scoring engine with tests, leaderboard.
2. **M2 — Bingo & profile (week 2):** bingo card, calendar heatmap, proof gallery, admin moderation.
3. **M3 — Polish (week 3):** notifications, steps chart, results page, CSV export, mobile QA.
