-- 06/12/2026 : ignorer les offres aberrantes dans catalog_best_offer.
-- Cas vu : un lot Zooplus 24x60 g avec trois variantes (0,19 / 9,19 / 17,19) partageant le même nom :
-- la "meilleure offre" affichait 0,19 EUR. On écarte une offre dont un autre prix du même produit
-- est plus de 10 fois supérieur (en stock ou non : ici seule la variante à 0,19 était en stock) (variante mal rattachée, prix unitaire ou erreur de flux).
CREATE OR REPLACE VIEW catalog_best_offer WITH (security_invoker = on) AS
 SELECT DISTINCT ON (po.catalog_id) pc.id AS catalog_id,
    pc.name, pc.brand, pc.category, pc.categories, pc.product_type, pc.rating, pc.rating_count,
    pc.image_url, pc.ean, pc.weight_g, po.id AS offer_id, po.merchant_name, po.country,
    po.price, po.currency, po.affiliate_url, po.in_stock, po.source, pc.name_search
   FROM products_catalog pc
     JOIN product_offers po ON po.catalog_id = pc.id
  WHERE pc.status = ANY (ARRAY['active'::text, 'pinned'::text]) AND po.in_stock = true AND po.price > 0
    AND NOT EXISTS (SELECT 1 FROM product_offers o2 WHERE o2.catalog_id = po.catalog_id AND o2.price > po.price * 10)
  ORDER BY po.catalog_id, po.price;
