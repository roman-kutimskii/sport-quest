BEGIN;

INSERT INTO "Quest" ("id", "title", "startDate", "endDate", "autoApprove")
VALUES (
  'winter-2026-27', 'Операция «Анти-спячка»', DATE '2026-12-01', DATE '2027-02-28',
  COALESCE((
    SELECT "autoApprove" FROM "Quest"
    WHERE "isActive" AND "endDate" < DATE '2026-12-01'
    ORDER BY "startDate" DESC, "id" LIMIT 1
  ), true)
);

UPDATE "Quest" SET "isActive" = false
WHERE "isActive" AND "endDate" < DATE '2026-12-01';

COMMIT;
