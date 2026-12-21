-- PressDesk Free-Tier PostgreSQL Schema (Supabase compatible)
-- Decouples heavy 51+ regional e-paper OCR/translation/categorization from Vercel.
-- Preserves existing public.editions, public.smart_news_preferences, and public.smart_news_articles.

CREATE SCHEMA IF NOT EXISTS private;

-- ============================================================
-- 1. ePapers Catalog (52 active regional newspapers across 13 languages)
-- ============================================================
CREATE TABLE IF NOT EXISTS public.epapers (
  id text PRIMARY KEY,
  name text NOT NULL,
  language text NOT NULL,
  region_state text NOT NULL DEFAULT 'National',
  source_url text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_epapers_lang_active
  ON public.epapers (language, is_active);

CREATE INDEX IF NOT EXISTS idx_epapers_region_state
  ON public.epapers (region_state)
  WHERE is_active = true;

-- ============================================================
-- 2. Pre-Processed Articles (OCR + English Translation + Category)
-- ============================================================
CREATE TABLE IF NOT EXISTS public.articles (
  id text PRIMARY KEY,
  epaper_id text NOT NULL REFERENCES public.epapers(id) ON DELETE CASCADE,
  published_date date NOT NULL,
  original_language text NOT NULL,
  original_headline text NOT NULL DEFAULT '',
  original_content text NOT NULL DEFAULT '',
  english_headline text NOT NULL,
  english_summary text NOT NULL,
  english_content text NOT NULL,
  category text NOT NULL,
  page_number integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Required composite index for instant user filtering by date, category & language
CREATE INDEX IF NOT EXISTS idx_articles_date_category_lang
  ON public.articles (published_date DESC, category, original_language);

-- Foreign-key & per-paper lookup index
CREATE INDEX IF NOT EXISTS idx_articles_epaper_date
  ON public.articles (epaper_id, published_date DESC);

-- Recent-feed ordering index
CREATE INDEX IF NOT EXISTS idx_articles_created_at
  ON public.articles (created_at DESC);

-- ============================================================
-- 3. User Preferences (Lightweight filtering profile per reader)
-- ============================================================
CREATE TABLE IF NOT EXISTS public.user_preferences (
  user_id text PRIMARY KEY,
  preferred_categories text[] NOT NULL DEFAULT '{}'::text[],
  preferred_languages text[] NOT NULL DEFAULT '{}'::text[],
  preferred_states text[] NOT NULL DEFAULT '{}'::text[],
  keywords text[] NOT NULL DEFAULT '{}'::text[],
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ============================================================
-- 4. Row-Level Security (RLS)
-- ============================================================
ALTER TABLE public.epapers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.articles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_preferences ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read epapers" ON public.epapers;
CREATE POLICY "Public read epapers"
  ON public.epapers FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Public read articles" ON public.articles;
CREATE POLICY "Public read articles"
  ON public.articles FOR SELECT
  TO anon, authenticated
  USING (true);

-- user_preferences has RLS enabled with no direct anon policies;
-- reads/writes go through token-gated SECURITY DEFINER RPCs or service_role.

-- ============================================================
-- 5. Token-Gated RPCs (for GitHub Actions & Next.js server routes)
-- ============================================================
CREATE OR REPLACE FUNCTION public.sync_pipeline_articles(
  p_token text,
  p_rows jsonb,
  p_keep_days integer DEFAULT 2
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_expected text;
  v_upserted integer := 0;
  v_deleted integer := 0;
  v_cutoff date;
BEGIN
  SELECT value INTO v_expected FROM private.app_secrets WHERE name = 'harvest_sync_token';
  IF v_expected IS NULL OR p_token IS NULL OR p_token <> v_expected THEN
    RAISE EXCEPTION 'Unauthorized token' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.articles (
    id, epaper_id, published_date, original_language,
    original_headline, original_content,
    english_headline, english_summary, english_content,
    category, page_number, created_at
  )
  SELECT
    r.id,
    r.epaper_id,
    r.published_date::date,
    r.original_language,
    COALESCE(r.original_headline, ''),
    COALESCE(r.original_content, ''),
    r.english_headline,
    r.english_summary,
    r.english_content,
    r.category,
    GREATEST(1, COALESCE(r.page_number, 1)),
    COALESCE(r.created_at::timestamptz, now())
  FROM jsonb_to_recordset(COALESCE(p_rows, '[]'::jsonb)) AS r(
    id text,
    epaper_id text,
    published_date text,
    original_language text,
    original_headline text,
    original_content text,
    english_headline text,
    english_summary text,
    english_content text,
    category text,
    page_number integer,
    created_at text
  )
  WHERE r.id IS NOT NULL
    AND r.epaper_id IS NOT NULL
    AND r.published_date ~ '^\d{4}-\d{2}-\d{2}$'
    AND EXISTS (SELECT 1 FROM public.epapers e WHERE e.id = r.epaper_id)
  ON CONFLICT (id) DO UPDATE SET
    original_headline = EXCLUDED.original_headline,
    original_content = EXCLUDED.original_content,
    english_headline = EXCLUDED.english_headline,
    english_summary = EXCLUDED.english_summary,
    english_content = EXCLUDED.english_content,
    category = EXCLUDED.category,
    page_number = EXCLUDED.page_number,
    created_at = EXCLUDED.created_at;

  GET DIAGNOSTICS v_upserted = ROW_COUNT;

  IF p_keep_days IS NOT NULL AND p_keep_days > 0 THEN
    v_cutoff := (now() AT TIME ZONE 'Asia/Kolkata')::date - (p_keep_days - 1);
    DELETE FROM public.articles WHERE published_date < v_cutoff;
    GET DIAGNOSTICS v_deleted = ROW_COUNT;
  END IF;

  RETURN jsonb_build_object(
    'upserted', v_upserted,
    'deleted', v_deleted,
    'cutoff', v_cutoff
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_user_preferences(
  p_token text,
  p_user_id text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_expected text;
  v_row public.user_preferences%ROWTYPE;
BEGIN
  SELECT value INTO v_expected FROM private.app_secrets WHERE name = 'harvest_sync_token';
  IF v_expected IS NULL OR p_token IS NULL OR p_token <> v_expected THEN
    RAISE EXCEPTION 'Unauthorized token' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_row FROM public.user_preferences WHERE user_id = p_user_id;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  RETURN jsonb_build_object(
    'user_id', v_row.user_id,
    'preferred_categories', v_row.preferred_categories,
    'preferred_languages', v_row.preferred_languages,
    'preferred_states', v_row.preferred_states,
    'keywords', v_row.keywords,
    'updated_at', v_row.updated_at
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.upsert_user_preferences(
  p_token text,
  p_user_id text,
  p_categories text[] DEFAULT '{}'::text[],
  p_languages text[] DEFAULT '{}'::text[],
  p_states text[] DEFAULT '{}'::text[],
  p_keywords text[] DEFAULT '{}'::text[]
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_expected text;
  v_row public.user_preferences%ROWTYPE;
BEGIN
  SELECT value INTO v_expected FROM private.app_secrets WHERE name = 'harvest_sync_token';
  IF v_expected IS NULL OR p_token IS NULL OR p_token <> v_expected THEN
    RAISE EXCEPTION 'Unauthorized token' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.user_preferences (
    user_id, preferred_categories, preferred_languages, preferred_states, keywords, updated_at
  )
  VALUES (
    p_user_id,
    COALESCE(p_categories, '{}'::text[]),
    COALESCE(p_languages, '{}'::text[]),
    COALESCE(p_states, '{}'::text[]),
    COALESCE(p_keywords, '{}'::text[]),
    now()
  )
  ON CONFLICT (user_id) DO UPDATE SET
    preferred_categories = EXCLUDED.preferred_categories,
    preferred_languages = EXCLUDED.preferred_languages,
    preferred_states = EXCLUDED.preferred_states,
    keywords = EXCLUDED.keywords,
    updated_at = now()
  RETURNING * INTO v_row;

  RETURN jsonb_build_object(
    'user_id', v_row.user_id,
    'preferred_categories', v_row.preferred_categories,
    'preferred_languages', v_row.preferred_languages,
    'preferred_states', v_row.preferred_states,
    'keywords', v_row.keywords,
    'updated_at', v_row.updated_at
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.sync_pipeline_articles(text, jsonb, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sync_pipeline_articles(text, jsonb, integer) TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.get_user_preferences(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_user_preferences(text, text) TO anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.upsert_user_preferences(text, text, text[], text[], text[], text[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.upsert_user_preferences(text, text, text[], text[], text[], text[]) TO anon, authenticated, service_role;

-- ============================================================
-- 6. Seed 52 Indian Regional ePapers
-- ============================================================
INSERT INTO public.epapers (id, name, language, region_state, source_url, is_active) VALUES
  ('business-standard', 'Business Standard', 'English', 'Maharashtra', 'https://dailyepaper.in/business-standard-epaper-feb-2026/', true),
  ('deccan-herald', 'Deccan Herald', 'English', 'Karnataka', 'https://dailyepaper.in/deccan-herald-epaper-feb-2026/', true),
  ('hindustan-times', 'Hindustan Times', 'English', 'Delhi', 'https://dailyepaper.in/hindustan-times-epaper-download-2026/', true),
  ('economic-times', 'The Economic Times', 'English', 'Maharashtra', 'https://dailyepaper.in/economic-times-newspaper-today-2026/', true),
  ('times-of-india', 'The Times of India', 'English', 'National', 'https://dailyepaper.in/times-of-india-epaper-pdf-free-download-2026/', true),
  ('amar-ujala', 'Amar Ujala', 'Hindi', 'Uttar Pradesh', 'https://dailyepaper.in/amar-ujala-newspaper-free-download-2026/', true),
  ('dainik-bhaskar', 'Dainik Bhaskar', 'Hindi', 'Madhya Pradesh', 'https://dailyepaper.in/dainik-bhaskar-epaper-free-downlaod-2026/', true),
  ('dainik-jagran', 'Dainik Jagran', 'Hindi', 'Uttar Pradesh', 'https://dailyepaper.in/dainik-jagran-newspaper-free-download-2026/', true),
  ('hindustan-hindi', 'Hindustan Hindi', 'Hindi', 'Delhi', 'https://dailyepaper.in/hindustan-epaper-2025/', true),
  ('navbharat-times', 'Navbharat Times', 'Hindi', 'Delhi', 'https://dailyepaper.in/navbharat-times-epaper-free-download-2026/', true),
  ('dina-thanthi', 'Dina Thanthi', 'Tamil', 'Tamil Nadu', 'https://dailyepaper.in/daily-thanthi-epaper-pdf/', true),
  ('dinakaran', 'Dinakaran', 'Tamil', 'Tamil Nadu', 'https://dailyepaper.in/dinakaran-epaper-free-download-2026/', true),
  ('dinamani', 'Dinamani', 'Tamil', 'Tamil Nadu', 'https://dailyepaper.in/dinamani-epaper-free-download-2026/', true),
  ('the-hindu-tamil', 'Hindu Tamil Thisai', 'Tamil', 'Tamil Nadu', 'https://dailyepaper.in/the-hindu-tamil-epaper-free-download-2026/', true),
  ('andhra-jyothy', 'Andhra Jyothy', 'Telugu', 'Telangana', 'https://dailyepaper.in/andhra-jyothi-epaper-free-download-2026/', true),
  ('eenadu', 'Eenadu', 'Telugu', 'Telangana', 'https://dailyepaper.in/eenadu-epaper-free-download-2026/', true),
  ('namasthe-telangana', 'Namasthe Telangana', 'Telugu', 'Telangana', 'https://dailyepaper.in/namasthe-telangana-epaper-free-download-2026/', true),
  ('sakshi', 'Sakshi', 'Telugu', 'Andhra Pradesh', 'https://dailyepaper.in/sakshi-epaper-free-download-2026/', true),
  ('visalaandhra', 'Visalaandhra', 'Telugu', 'Andhra Pradesh', 'https://dailyepaper.in/visalaandhra-epaper-free-download-2026/', true),
  ('chandrika', 'Chandrika', 'Malayalam', 'Kerala', 'https://dailyepaper.in/chandrika-epaper-free-download-2026/', true),
  ('janmabhumi', 'Janmabhumi', 'Malayalam', 'Kerala', 'https://dailyepaper.in/janmabhumi-epaper-free-download-2026/', true),
  ('madhyamam', 'Madhyamam', 'Malayalam', 'Kerala', 'https://dailyepaper.in/madhyamam-epaper-free-download-2026/', true),
  ('malayala-manorama', 'Malayala Manorama', 'Malayalam', 'Kerala', 'https://dailyepaper.in/malayala-manorama-epaper-today-download-2026/', true),
  ('suprabhaatham', 'Suprabhaatham', 'Malayalam', 'Kerala', 'https://dailyepaper.in/suprabhaatham-epaper-free-download-2026/', true),
  ('kannada-prabha', 'Kannada Prabha', 'Kannada', 'Karnataka', 'https://dailyepaper.in/kannada-prabha-epaper-free-download-2026/', true),
  ('prajavani', 'Prajavani', 'Kannada', 'Karnataka', 'https://dailyepaper.in/prajavani-epaper-free-download-2026/', true),
  ('udayavani', 'Udayavani', 'Kannada', 'Karnataka', 'https://dailyepaper.in/udayavani-epaper-free-download-2026/', true),
  ('vartha-bharati', 'Vartha Bharati', 'Kannada', 'Karnataka', 'https://dailyepaper.in/vartha-bharati-epaper-free-download-2026/', true),
  ('vijaya-karnataka', 'Vijaya Karnataka', 'Kannada', 'Karnataka', 'https://dailyepaper.in/vijay-karnataka-epaper-free-download-2026/', true),
  ('divya-marathi', 'Divya Marathi', 'Marathi', 'Maharashtra', 'https://dailyepaper.in/divya-marathi-epaper-free-download-2026/', true),
  ('lokmat', 'Lokmat', 'Marathi', 'Maharashtra', 'https://dailyepaper.in/lokmat-epaper-download-2026/', true),
  ('loksatta', 'Loksatta', 'Marathi', 'Maharashtra', 'https://dailyepaper.in/loksatta-newspaper-free-download-2026/', true),
  ('maharashtra-times', 'Maharashtra Times', 'Marathi', 'Maharashtra', 'https://dailyepaper.in/maharashtra-times-epaper-free-download-2026/', true),
  ('pudhari', 'Pudhari', 'Marathi', 'Maharashtra', 'https://dailyepaper.in/pudhari-epaper-free-download-2026/', true),
  ('anandabazar-patrika', 'Anandabazar Patrika', 'Bengali', 'West Bengal', 'https://dailyepaper.in/anandabazar-patrika-epaper-free-download-2026/', true),
  ('ei-samay', 'Ei Samay', 'Bengali', 'West Bengal', 'https://dailyepaper.in/ei-samay-epaper-free-download-2026/', true),
  ('sangbad-pratidin', 'Sangbad Pratidin', 'Bengali', 'West Bengal', 'https://dailyepaper.in/sangbad-pratidin-epaper-free-download-2026/', true),
  ('divya-bhaskar', 'Divya Bhaskar', 'Gujarati', 'Gujarat', 'https://dailyepaper.in/divya-bhaskar-epaper-today-download-2026/', true),
  ('gujarat-samachar', 'Gujarat Samachar', 'Gujarati', 'Gujarat', 'https://dailyepaper.in/gujarat-samachar-epaper-free-download-2026/', true),
  ('navgujarat-samay', 'NavGujarat Samay', 'Gujarati', 'Gujarat', 'https://dailyepaper.in/navgujarat-samay-epaper-free-download-2026/', true),
  ('sandesh', 'Sandesh', 'Gujarati', 'Gujarat', 'https://dailyepaper.in/sandesh-epaper-free-download-2026/', true),
  ('ajit', 'Ajit', 'Punjabi', 'Punjab', 'https://dailyepaper.in/ajit-punjabi-epaper-pdf-free-download-2026/', true),
  ('jag-bani', 'Jag Bani', 'Punjabi', 'Punjab', 'https://dailyepaper.in/jagbani-epaper-free-download-2026/', true),
  ('punjabi-jagran', 'Punjabi Jagran', 'Punjabi', 'Punjab', 'https://dailyepaper.in/punjabi-jagran-epaper-free-download-2026/', true),
  ('pragativadi', 'Pragativadi', 'Odia', 'Odisha', 'https://dailyepaper.in/pragativadi-epaper-free-download-2026/', true),
  ('prameya', 'Prameya', 'Odia', 'Odisha', 'https://dailyepaper.in/prameya-epaper-free-download-2026/', true),
  ('samaja', 'Samaja', 'Odia', 'Odisha', 'https://dailyepaper.in/the-samaja-epaper-free-download-2026/', true),
  ('sambad', 'Sambad', 'Odia', 'Odisha', 'https://dailyepaper.in/sambad-epaper-free-download-2026/', true),
  ('asomiya-pratidin', 'Asomiya Pratidin', 'Assamese', 'Assam', 'https://dailyepaper.in/asomiya-pratidin-epaper-free-download-2026/', true),
  ('dainik-janambhumi', 'Dainik Janambhumi', 'Assamese', 'Assam', 'https://dailyepaper.in/dainik-janambhumi-epaper-free-download-2026/', true),
  ('inquilab', 'Inquilab', 'Urdu', 'Maharashtra', 'https://dailyepaper.in/inquilab-epaper-free-download-2026/', true),
  ('siasat-daily', 'Siasat Daily', 'Urdu', 'Telangana', 'https://dailyepaper.in/siasat-daily-epaper-free-download-2026/', true)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  language = EXCLUDED.language,
  region_state = EXCLUDED.region_state,
  source_url = EXCLUDED.source_url,
  is_active = EXCLUDED.is_active;

-- Backfill any existing smart_news_preferences into user_preferences
INSERT INTO public.user_preferences (user_id, preferred_categories, preferred_languages, preferred_states, keywords, updated_at)
SELECT
  p.user_id,
  p.categories,
  p.preferred_languages,
  '{}'::text[],
  '{}'::text[],
  p.updated_at
FROM public.smart_news_preferences p
ON CONFLICT (user_id) DO NOTHING;
