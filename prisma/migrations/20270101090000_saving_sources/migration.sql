-- A single atomic statement. Reapplying it must preserve subsequent user edits.
DO $migration$
BEGIN
  IF NOT EXISTS (
    SELECT FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'investments' AND column_name = 'source_type'
  ) THEN
    ALTER TABLE public.investments ADD COLUMN source_type text NOT NULL DEFAULT 'saving'
      CHECK (source_type IN ('saving', 'overdraft'));

    -- The September book and all other deposits keep the saving default.
    UPDATE public.investments SET source_type = 'overdraft'
    WHERE type = 'SAVING' AND name ILIKE '%cake%' AND quantity = 1 AND "interestRate" = 8.9
      AND ((date = DATE '2026-07-05' AND "purchasePrice" = 200000000 AND term = '6')
        OR (date = DATE '2026-07-04' AND "purchasePrice" = 50000000 AND term = '12'));
  END IF;
END
$migration$;
