-- Historical step totals include indoor activity and cannot be attributed to outdoor routes.
ALTER TABLE "Report"
  ADD COLUMN "outdoorSteps" INTEGER,
  ADD COLUMN "outdoorMeters" INTEGER;
