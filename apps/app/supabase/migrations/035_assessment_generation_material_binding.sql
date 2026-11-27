-- =============================================================================
-- 035: bind assessment generation to the owned material (S1)
-- =============================================================================
--
-- The four-argument enqueue let a caller pass any material id alongside their
-- own assessment id. The RPC checked only that the caller owned the
-- assessment, so a direct PostgREST call could queue a generation against
-- another user's material; the worker then read that material with the
-- service role and generated a question grounded in it.
--
-- The assessment row is now the only owner of material identity. The three-
-- argument function reads `user_id` and `material_id` from the owned
-- assessment, refuses an assessment whose material the caller does not own,
-- keeps the per-material advisory lock from 032, and sends no material id on
-- the queue. The worker reads the material from the assessment row and keeps
-- a fail-closed owner check as defense in depth.
--
-- Rejected shape: keep the four-argument function and add a join check in the
-- RPC. That leaves two sources for the material and keeps an invalid state
-- representable.

CREATE OR REPLACE FUNCTION public.enqueue_assessment_generation(
  p_assessment_id TEXT,
  p_job_id TEXT,
  p_correlation_id TEXT
) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, pgmq
AS $$
DECLARE
  v_user_id UUID;
  v_material_id TEXT;
  v_attempt INTEGER;
BEGIN
  -- Both owner checks in one read: the caller must own the assessment, and
  -- the assessment's material must belong to the same caller. A missing or
  -- foreign material collapses to the same not-found answer.
  SELECT a.user_id, a.material_id
    INTO v_user_id, v_material_id
    FROM public.assessments AS a
    JOIN public.materials AS m ON m.id = a.material_id
   WHERE a.id = p_assessment_id
     AND a.user_id = auth.uid()
     AND m.user_id = a.user_id;

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'assessment not found' USING ERRCODE = 'P0002';
  END IF;

  -- Serialize read-then-insert per material (released at commit).
  PERFORM pg_advisory_xact_lock(
    hashtext('enqueue_assessment_generation:' || v_material_id)
  );

  SELECT COALESCE(MAX(attempt), 0) + 1
    INTO v_attempt
    FROM public.ingestion_jobs
   WHERE material_id = v_material_id
     AND kind = 'generation';

  INSERT INTO public.ingestion_jobs
    (id, user_id, material_id, kind, status, attempt, correlation_id, result_id)
  VALUES
    (p_job_id, v_user_id, v_material_id, 'generation', 'queued', v_attempt,
     p_correlation_id, p_assessment_id);

  PERFORM pgmq.send('assessment_generate', jsonb_build_object(
    'jobId', p_job_id,
    'assessmentId', p_assessment_id,
    'correlationId', p_correlation_id
  ));

  RETURN jsonb_build_object(
    'id', p_job_id,
    'user_id', v_user_id,
    'material_id', v_material_id,
    'kind', 'generation',
    'status', 'queued',
    'attempt', v_attempt,
    'correlation_id', p_correlation_id,
    'result_id', p_assessment_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.enqueue_assessment_generation(TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.enqueue_assessment_generation(TEXT, TEXT, TEXT) TO authenticated;

-- The four-argument overload is the vulnerable surface; remove it.
DROP FUNCTION IF EXISTS public.enqueue_assessment_generation(TEXT, TEXT, TEXT, TEXT);
