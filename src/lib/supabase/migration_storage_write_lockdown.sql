-- Audit du 01/01/2027 : les politiques "Service role upload/update" visaient le rôle public (anon compris),
-- avec pour seule condition le bucket : n'importe quel visiteur pouvait déposer ou modifier des fichiers
-- dans blog-images et partner-logos avec la clé anon. Le site écrit toujours avec la clé service_role,
-- qui ignore le RLS : ces politiques sont inutiles. Lecture publique des buckets inchangée (buckets publics).
DROP POLICY IF EXISTS "Service role upload blog-images" ON storage.objects;
DROP POLICY IF EXISTS "Service role update blog-images" ON storage.objects;
DROP POLICY IF EXISTS "partner-logos service upload" ON storage.objects;
DROP POLICY IF EXISTS "partner-logos service update" ON storage.objects;
