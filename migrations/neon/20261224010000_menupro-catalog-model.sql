-- Additive catalog model: legacy IDs, slugs and availability flags remain authoritative.
CREATE FUNCTION public.menupro_valid_contact(p jsonb) RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path = pg_catalog, public, pg_temp AS $$
 SELECT CASE WHEN jsonb_typeof(p) <> 'object' THEN false
 ELSE COALESCE(
  (p->>'mode') IN ('inherit','disabled','custom')
  AND (p - ARRAY['mode','phone','url','label']) = '{}'::jsonb
  AND CASE WHEN p->>'mode' = 'custom' THEN
   (p ? 'phone' OR p ? 'url')
   AND (NOT p ? 'phone' OR (jsonb_typeof(p->'phone')='string' AND p->>'phone' ~ '^\+[1-9][0-9]{6,14}$'))
   AND (NOT p ? 'url' OR (jsonb_typeof(p->'url')='string' AND length(p->>'url')<=2048 AND p->>'url' ~ '^https://[a-zA-Z0-9.-]+(:[0-9]+)?([/?#][^[:space:]\\]*)?$'))
   AND (NOT p ? 'label' OR (jsonb_typeof(p->'label')='string' AND length(trim(p->>'label')) BETWEEN 1 AND 100))
  ELSE p = jsonb_build_object('mode',p->>'mode') END, false) END;
$$;
REVOKE ALL ON FUNCTION public.menupro_valid_contact(jsonb) FROM PUBLIC,menupro_anon;
GRANT EXECUTE ON FUNCTION public.menupro_valid_contact(jsonb) TO menupro_authenticated;

ALTER TABLE public.menupro_restaurants
 ADD COLUMN business_type text NOT NULL DEFAULT 'gastronomy' CONSTRAINT menupro_restaurants_business_type_check CHECK (business_type IN ('gastronomy','products','services','mixed','other')),
 ADD COLUMN industry text CONSTRAINT menupro_restaurants_industry_check CHECK (length(trim(industry)) BETWEEN 1 AND 100),
 ADD COLUMN contact jsonb NOT NULL DEFAULT '{"mode":"inherit"}' CONSTRAINT menupro_restaurants_contact_check CHECK (public.menupro_valid_contact(contact));
ALTER TABLE public.menupro_menus
 ADD COLUMN catalog_type text NOT NULL DEFAULT 'gastronomy' CONSTRAINT menupro_menus_catalog_type_check CHECK (catalog_type IN ('gastronomy','products','services','mixed')),
 ADD COLUMN contact jsonb NOT NULL DEFAULT '{"mode":"inherit"}' CONSTRAINT menupro_menus_contact_check CHECK (public.menupro_valid_contact(contact));
ALTER TABLE public.menupro_menu_items
 ALTER COLUMN price DROP NOT NULL,
 ADD COLUMN item_type text NOT NULL DEFAULT 'dish' CONSTRAINT menupro_items_type_check CHECK(item_type IN ('dish','product','service')),
 ADD COLUMN price_mode text NOT NULL DEFAULT 'fixed',
 ADD COLUMN contact jsonb NOT NULL DEFAULT '{"mode":"inherit"}' CONSTRAINT menupro_items_contact_check CHECK (public.menupro_valid_contact(contact)),
 ADD COLUMN sku text CONSTRAINT menupro_items_sku_check CHECK(length(trim(sku)) BETWEEN 1 AND 100),
 ADD COLUMN brand text CONSTRAINT menupro_items_brand_check CHECK(length(trim(brand)) BETWEEN 1 AND 150),
 ADD COLUMN unit text CONSTRAINT menupro_items_unit_check CHECK(length(trim(unit)) BETWEEN 1 AND 100),
 ADD COLUMN duration_minutes integer CONSTRAINT menupro_items_duration_check CHECK(duration_minutes > 0),
 ADD COLUMN service_modality text CONSTRAINT menupro_items_modality_check CHECK(service_modality IN ('in_person','remote','hybrid')),
 ADD CONSTRAINT menupro_items_price_mode_check CHECK(
  (price_mode IN ('fixed','from') AND price IS NOT NULL AND price >= 0)
  OR (price_mode IN ('free','quote') AND price IS NULL AND discount=0)),
 ADD CONSTRAINT menupro_items_attributes_check CHECK(
  (item_type='product' OR (sku IS NULL AND brand IS NULL AND unit IS NULL))
  AND (item_type='service' OR (duration_minutes IS NULL AND service_modality IS NULL))
  AND (item_type='dish' OR (calories IS NULL AND prep_time IS NULL AND NOT is_vegetarian AND NOT is_spicy)));

CREATE FUNCTION public.menupro_catalog_accepts_item(p_catalog text,p_item text) RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path = pg_catalog, public, pg_temp AS $$
 SELECT p_catalog='mixed' OR (p_catalog,p_item) IN (('gastronomy','dish'),('products','product'),('services','service'));
$$;
CREATE FUNCTION public.menupro_guard_item_type() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE v_type text;
BEGIN
 IF TG_OP='UPDATE' AND NEW.section_id IS DISTINCT FROM OLD.section_id THEN
  RAISE EXCEPTION 'No se puede mover un item a otra seccion directamente.' USING ERRCODE='23514';
 END IF;
 SELECT m.catalog_type INTO v_type FROM public.menupro_menus m
 JOIN public.menupro_menu_sections s ON s.menu_id=m.id WHERE s.id=NEW.section_id FOR UPDATE OF m;
 IF NOT COALESCE(public.menupro_catalog_accepts_item(v_type,NEW.item_type),false) THEN
  RAISE EXCEPTION 'Tipo de item incompatible con el catalogo.' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END;
$$;
CREATE TRIGGER menupro_guard_item_type BEFORE INSERT OR UPDATE OF item_type,section_id ON public.menupro_menu_items
 FOR EACH ROW EXECUTE FUNCTION public.menupro_guard_item_type();
CREATE FUNCTION public.menupro_guard_catalog_type() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM public.menupro_menu_sections s JOIN public.menupro_menu_items i ON i.section_id=s.id
 WHERE s.menu_id=NEW.id AND NOT public.menupro_catalog_accepts_item(NEW.catalog_type,i.item_type)) THEN
  RAISE EXCEPTION 'El catalogo contiene tipos de item incompatibles.' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END;
$$;
CREATE TRIGGER menupro_guard_catalog_type BEFORE UPDATE OF catalog_type ON public.menupro_menus
 FOR EACH ROW EXECUTE FUNCTION public.menupro_guard_catalog_type();
-- Direct parent changes were never granted to the runtime. Preserve that invariant.
CREATE FUNCTION public.menupro_guard_section_parent() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
 IF NEW.menu_id IS DISTINCT FROM OLD.menu_id THEN RAISE EXCEPTION 'No se puede mover la seccion directamente.' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END;
$$;
CREATE TRIGGER menupro_guard_section_parent BEFORE UPDATE OF menu_id ON public.menupro_menu_sections
 FOR EACH ROW EXECUTE FUNCTION public.menupro_guard_section_parent();
REVOKE ALL ON FUNCTION public.menupro_catalog_accepts_item(text,text),public.menupro_guard_item_type(),public.menupro_guard_catalog_type(),public.menupro_guard_section_parent() FROM PUBLIC,menupro_anon,menupro_authenticated;
GRANT UPDATE(business_type,industry,contact) ON public.menupro_restaurants TO menupro_authenticated;
GRANT UPDATE(catalog_type,contact) ON public.menupro_menus TO menupro_authenticated;
GRANT UPDATE(item_type,price_mode,contact,sku,brand,unit,duration_minutes,service_modality) ON public.menupro_menu_items TO menupro_authenticated;
