-- Consommation Supabase pour l'admin "Santé du site" (03/12/2026)
-- Taille de la base et des fichiers Storage (par bucket), comparées aux limites du plan gratuit
-- (base 500 Mo, Storage 1 Go). Appelée uniquement avec la clé service role.
CREATE OR REPLACE FUNCTION public.admin_usage_stats()
RETURNS json
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, storage, pg_catalog
AS $$
  SELECT json_build_object(
    'db_bytes', pg_database_size(current_database()),
    'storage', COALESCE((
      SELECT json_agg(json_build_object('bucket', bucket_id, 'bytes', bytes, 'files', files) ORDER BY bytes DESC)
      FROM (
        SELECT bucket_id,
               SUM(COALESCE((metadata->>'size')::bigint, 0)) AS bytes,
               COUNT(*) AS files
        FROM storage.objects
        GROUP BY bucket_id
      ) s
    ), '[]'::json),
    'tables', COALESCE((
      SELECT json_agg(json_build_object('table', relname, 'bytes', bytes) ORDER BY bytes DESC)
      FROM (
        SELECT c.relname, pg_total_relation_size(c.oid) AS bytes
        FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public' AND c.relkind = 'r'
        ORDER BY bytes DESC LIMIT 8
      ) t
    ), '[]'::json)
  );
$$;

REVOKE ALL ON FUNCTION public.admin_usage_stats() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_usage_stats() TO service_role;
