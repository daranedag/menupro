-- Demo eligibility deliberately excludes courtesy and grace. Keep the old function
-- name as a compatibility alias for existing policies and BFF callers.
CREATE FUNCTION public.menupro_has_image_access(p_business_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
 SELECT public.menupro_business_role(p_business_id) IS NOT NULL AND EXISTS(
 SELECT 1 FROM public.menupro_subscriptions s WHERE s.business_id=p_business_id AND (
 (s.status='trial' AND s.trial_started_at<=now() AND s.trial_ends_at>now())
 OR (s.status IN ('active','cancelled') AND s.current_period_end>now()
 AND EXISTS(SELECT 1 FROM public.menupro_payment_events e WHERE e.business_id=s.business_id
 AND e.status='approved' AND e.amount>e.refunded_amount AND e.period_end>now() AND e.approved_at IS NOT NULL))));
$$;
CREATE OR REPLACE FUNCTION public.menupro_has_paid_images(p_business_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
 SELECT public.menupro_has_image_access(p_business_id);
$$;
REVOKE ALL ON FUNCTION public.menupro_has_image_access(uuid) FROM PUBLIC,menupro_anon;
GRANT EXECUTE ON FUNCTION public.menupro_has_image_access(uuid) TO menupro_authenticated;

-- Snapshot delivery identity: the mutable source must not determine old URLs.
ALTER TABLE public.menupro_image_sources DROP CONSTRAINT menupro_image_sources_provider_check,
 DROP CONSTRAINT menupro_image_source_key_check,
 ADD CONSTRAINT menupro_image_sources_provider_check CHECK(provider IN ('imagekit','cloudinary','public')),
 ADD CONSTRAINT menupro_image_source_key_check CHECK(
 (provider='public' AND encrypted_key IS NULL) OR
 (provider IN ('imagekit','cloudinary') AND encrypted_key IS NOT NULL AND encrypted_key LIKE 'v1.%'));
ALTER TABLE public.menupro_image_assets
 ADD COLUMN delivery_provider text NOT NULL DEFAULT 'public' CONSTRAINT menupro_image_assets_delivery_provider_check CHECK(delivery_provider IN ('imagekit','cloudinary','public')),
 ADD COLUMN delivery_base_url text,
 ADD COLUMN external_id text CONSTRAINT menupro_image_assets_external_id_check CHECK(length(external_id)<=500);
UPDATE public.menupro_image_assets a SET delivery_provider=s.provider,delivery_base_url=s.base_url
 FROM public.menupro_image_sources s WHERE s.id=a.source_id AND s.business_id=a.business_id
 AND left(a.original_url,length(rtrim(s.base_url,'/')||'/'))=rtrim(s.base_url,'/')||'/';
-- Detached or switched sources: recognize standard ImageKit URLs only; other
-- historical/custom domains retain their original URL without guessed transforms.
UPDATE public.menupro_image_assets a SET delivery_provider='imagekit',
 delivery_base_url=substring(a.original_url from '^https://ik\.imagekit\.io/[^/]+')
 WHERE delivery_base_url IS NULL AND original_url ~ '^https://ik\.imagekit\.io/[^/]+/';

CREATE OR REPLACE FUNCTION public.menupro_register_image(p_source_id uuid,p_url text,p_name text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE v_source public.menupro_image_sources; v_asset public.menupro_image_assets;
BEGIN
 SELECT * INTO v_source FROM public.menupro_image_sources WHERE id=p_source_id FOR SHARE;
 IF v_source.id IS NULL OR NOT COALESCE(public.menupro_has_image_access(v_source.business_id),false) THEN
  RAISE EXCEPTION 'Se requiere una demo o suscripcion vigente.' USING ERRCODE='42501'; END IF;
 IF p_name IS NULL OR p_url IS NULL OR length(trim(p_name)) NOT BETWEEN 1 AND 255 OR length(p_url)>2048 OR
  left(p_url,length(rtrim(v_source.base_url,'/')||'/'))<>rtrim(v_source.base_url,'/')||'/' OR
  p_url ~ '[?#[:space:]\\]' OR p_url ~ '/\.\.?(/|$)' OR p_url ~* '%2e|%2f|%5c' THEN
  RAISE EXCEPTION 'La imagen debe pertenecer al servidor conectado.' USING ERRCODE='P0001'; END IF;
 INSERT INTO public.menupro_image_assets(business_id,source_id,name,original_url,url,delivery_provider,delivery_base_url)
 VALUES(v_source.business_id,v_source.id,trim(p_name),p_url,p_url,v_source.provider,v_source.base_url)
 ON CONFLICT(business_id,original_url) DO UPDATE SET source_id=excluded.source_id
 RETURNING * INTO v_asset;
 RETURN jsonb_build_object('id',v_asset.id,'url',v_asset.url,'name',v_asset.name);
END;
$$;

-- Maintain legacy URL support, but enforce the same entitlement for any new
-- nonempty assignment, not only registered assets.
CREATE OR REPLACE FUNCTION public.menupro_guard_dish_image() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE v_business uuid; v_asset public.menupro_image_assets;
BEGIN
 IF TG_OP='UPDATE' AND NEW.image_asset_id IS NOT DISTINCT FROM OLD.image_asset_id
  AND NEW.image_url IS NOT DISTINCT FROM OLD.image_url AND NEW.section_id=OLD.section_id THEN RETURN NEW; END IF;
 IF NEW.image_asset_id IS NULL AND NULLIF(NEW.image_url,'') IS NULL THEN RETURN NEW; END IF;
 SELECT public.menupro_menu_business(s.menu_id) INTO v_business FROM public.menupro_menu_sections s WHERE s.id=NEW.section_id;
 IF NOT COALESCE(public.menupro_has_image_access(v_business),false) THEN
  RAISE EXCEPTION 'No puedes asignar imagenes en este negocio.' USING ERRCODE='42501'; END IF;
 IF NEW.image_asset_id IS NOT NULL THEN
  SELECT * INTO v_asset FROM public.menupro_image_assets WHERE id=NEW.image_asset_id;
  IF v_asset.id IS NULL OR v_asset.business_id IS DISTINCT FROM v_business THEN
   RAISE EXCEPTION 'No puedes usar esta imagen en este negocio.' USING ERRCODE='42501'; END IF;
  NEW.image_url:=v_asset.url;
 END IF;
 RETURN NEW;
END;
$$;

CREATE TABLE public.menupro_item_images (
 item_id uuid NOT NULL REFERENCES public.menupro_menu_items(id) ON DELETE CASCADE,
 position smallint NOT NULL CONSTRAINT menupro_item_images_position_check CHECK(position BETWEEN 0 AND 4),
 asset_id uuid REFERENCES public.menupro_image_assets(id) ON DELETE RESTRICT,
 url text NOT NULL,
 CONSTRAINT menupro_item_images_pkey PRIMARY KEY(item_id,position)
);
CREATE INDEX menupro_item_images_asset_idx ON public.menupro_item_images(asset_id) WHERE asset_id IS NOT NULL;
ALTER TABLE public.menupro_item_images ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.menupro_item_images FROM PUBLIC,menupro_anon,menupro_authenticated;
GRANT SELECT ON public.menupro_item_images TO menupro_authenticated;
CREATE POLICY menupro_item_images_read ON public.menupro_item_images FOR SELECT TO menupro_authenticated
 USING(EXISTS(SELECT 1 FROM public.menupro_menu_items i WHERE i.id=item_id));
INSERT INTO public.menupro_item_images(item_id,position,asset_id,url)
 SELECT id,0,image_asset_id,image_url FROM public.menupro_menu_items WHERE image_url IS NOT NULL AND image_url<>'';

-- Compatibility with the old single-image column. The gallery RPC owns the
-- remaining slots; a legacy cover edit affects only slot zero.
CREATE FUNCTION public.menupro_sync_item_cover() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
BEGIN
 IF NEW.image_url IS NULL OR NEW.image_url='' THEN
  DELETE FROM public.menupro_item_images WHERE item_id=NEW.id AND position=0;
 ELSE
  INSERT INTO public.menupro_item_images(item_id,position,asset_id,url) VALUES(NEW.id,0,NEW.image_asset_id,NEW.image_url)
  ON CONFLICT(item_id,position) DO UPDATE SET asset_id=excluded.asset_id,url=excluded.url;
 END IF;
 RETURN NEW;
END;
$$;
CREATE TRIGGER menupro_sync_item_cover AFTER INSERT OR UPDATE OF image_url,image_asset_id ON public.menupro_menu_items
 FOR EACH ROW EXECUTE FUNCTION public.menupro_sync_item_cover();
REVOKE ALL ON FUNCTION public.menupro_sync_item_cover() FROM PUBLIC,menupro_anon,menupro_authenticated;

-- New galleries accept registered tenant assets only, including public HTTPS
-- source assets. Lock the item for replacement and bound the number by PK/check.
CREATE FUNCTION public.menupro_set_item_images(p_item_id uuid,p_asset_ids uuid[]) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE v_business uuid; v_restaurant uuid; v_cover public.menupro_image_assets;
BEGIN
 SELECT r.business_id,r.id INTO v_business,v_restaurant
 FROM public.menupro_menu_items i JOIN public.menupro_menu_sections s ON s.id=i.section_id
 JOIN public.menupro_menus m ON m.id=s.menu_id JOIN public.menupro_restaurants r ON r.id=m.restaurant_id
 WHERE i.id=p_item_id FOR UPDATE OF i;
 IF v_business IS NULL OR NOT public.menupro_can_edit_restaurant(v_restaurant) THEN
  RAISE EXCEPTION 'No tienes permiso para editar este item.' USING ERRCODE='42501'; END IF;
 IF p_asset_ids IS NULL OR cardinality(p_asset_ids)>5 OR
  cardinality(p_asset_ids)<>(SELECT count(DISTINCT a) FROM unnest(p_asset_ids) a) THEN
  RAISE EXCEPTION 'Selecciona hasta cinco imagenes distintas.' USING ERRCODE='23514'; END IF;
 IF cardinality(p_asset_ids)>0 AND (NOT public.menupro_has_image_access(v_business) OR
  cardinality(p_asset_ids)<>(SELECT count(*) FROM public.menupro_image_assets a WHERE a.id=ANY(p_asset_ids) AND a.business_id=v_business)) THEN
  RAISE EXCEPTION 'No puedes usar estas imagenes en este negocio.' USING ERRCODE='42501'; END IF;
 SELECT a.* INTO v_cover FROM unnest(p_asset_ids) WITH ORDINALITY x(id,pos)
 JOIN public.menupro_image_assets a ON a.id=x.id WHERE x.pos=1;
 UPDATE public.menupro_menu_items SET image_asset_id=v_cover.id,image_url=v_cover.url WHERE id=p_item_id;
 DELETE FROM public.menupro_item_images WHERE item_id=p_item_id;
 INSERT INTO public.menupro_item_images(item_id,position,asset_id,url)
 SELECT p_item_id,(x.pos-1)::smallint,a.id,a.url FROM unnest(p_asset_ids) WITH ORDINALITY x(id,pos)
 JOIN public.menupro_image_assets a ON a.id=x.id;
END;
$$;
REVOKE ALL ON FUNCTION public.menupro_set_item_images(uuid,uuid[]) FROM PUBLIC,menupro_anon;
GRANT EXECUTE ON FUNCTION public.menupro_set_item_images(uuid,uuid[]) TO menupro_authenticated;
