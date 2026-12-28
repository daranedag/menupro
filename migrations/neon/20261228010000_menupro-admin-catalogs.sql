-- Administration: narrow, admin-only projections. Provider credentials and file URLs
-- are intentionally excluded; ordinary tenant policies remain unchanged.
ALTER TABLE public.menupro_businesses ADD COLUMN demo_business_type text
 CONSTRAINT menupro_demo_business_type_check CHECK(demo_business_type IN ('gastronomy','products','services','mixed','other'));

CREATE TABLE public.menupro_image_connection_health (
 source_id uuid PRIMARY KEY REFERENCES public.menupro_image_sources(id) ON DELETE CASCADE,
 checked_at timestamptz NOT NULL DEFAULT now(),
 status text NOT NULL CONSTRAINT menupro_image_connection_status_check CHECK(status IN ('verified','error','manual')),
 operation text NOT NULL CONSTRAINT menupro_image_connection_operation_check CHECK(operation IN ('connect','catalog','usage','upload'))
);
ALTER TABLE public.menupro_image_connection_health ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.menupro_image_connection_health FROM PUBLIC,menupro_anon,menupro_authenticated;

CREATE FUNCTION public.menupro_record_image_health(p_source_id uuid,p_connection_hash text,p_status text,p_operation text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
DECLARE v_source public.menupro_image_sources;
BEGIN
 SELECT * INTO v_source FROM public.menupro_image_sources WHERE id=p_source_id FOR SHARE;
 IF v_source.id IS NULL OR public.menupro_business_role(v_source.business_id) IS NULL
 OR NOT public.menupro_has_image_access(v_source.business_id) THEN
  RAISE EXCEPTION 'No tienes permiso.' USING ERRCODE='42501'; END IF;
 IF p_connection_hash IS DISTINCT FROM encode(sha256(convert_to(coalesce(v_source.encrypted_key,''),'UTF8')),'hex') THEN RETURN; END IF;
 INSERT INTO public.menupro_image_connection_health(source_id,status,operation,checked_at)
 VALUES(p_source_id,p_status,p_operation,now())
 ON CONFLICT(source_id) DO UPDATE SET status=excluded.status,operation=excluded.operation,checked_at=excluded.checked_at;
END; $$;
CREATE FUNCTION public.menupro_reset_image_health() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
BEGIN
 IF (OLD.provider,OLD.encrypted_key,OLD.base_url,OLD.folder) IS DISTINCT FROM (NEW.provider,NEW.encrypted_key,NEW.base_url,NEW.folder)
 THEN DELETE FROM public.menupro_image_connection_health WHERE source_id=NEW.id; END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER menupro_reset_image_health AFTER UPDATE ON public.menupro_image_sources
 FOR EACH ROW EXECUTE FUNCTION public.menupro_reset_image_health();

CREATE FUNCTION public.menupro_admin_catalog_directory(p_search text,p_rubro text,p_catalog text,p_access text,p_provider text,p_offset integer) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
DECLARE v_rows jsonb; v_metrics jsonb;
BEGIN
 IF NOT public.menupro_is_admin() THEN RAISE EXCEPTION 'No tienes permiso.' USING ERRCODE='42501'; END IF;
 IF p_offset IS NULL OR p_offset NOT BETWEEN 0 AND 1000000 THEN RAISE EXCEPTION 'Pagina invalida.'; END IF;
 WITH establishments AS (
 SELECT r.business_id,array_agg(DISTINCT r.business_type) AS rubros,count(*) AS establishments
 FROM public.menupro_restaurants r WHERE r.archived_at IS NULL GROUP BY r.business_id
 ), catalogs AS (
 SELECT r.business_id,array_agg(DISTINCT m.catalog_type) AS types,count(*) AS total,
 count(*) FILTER(WHERE m.is_published AND m.active AND m.visible AND r.active AND r.archived_at IS NULL AND public.menupro_restaurant_entitled(r.id)) AS published
 FROM public.menupro_menus m JOIN public.menupro_restaurants r ON r.id=m.restaurant_id GROUP BY r.business_id
 ), entries AS (
 SELECT b.id,b.name,b.created_at,u.email AS owner_email,s.plan_id,s.status,public.menupro_has_access(b.id) AS has_access,
 CASE WHEN s.business_id IS NOT NULL THEN jsonb_build_object('plan_id',s.plan_id,'status',s.status,'billing_cycle',s.billing_cycle,
 'provider_subscription_id',s.provider_subscription_id,'provider_status',s.provider_status,'cancel_at_period_end',s.cancel_at_period_end,
 'trial_ends_at',s.trial_ends_at,'current_period_end',s.current_period_end) END AS subscription,
 coalesce(e.rubros,CASE WHEN b.demo_business_type IS NOT NULL THEN ARRAY[b.demo_business_type] ELSE ARRAY[]::text[] END) AS rubros,
 coalesce(e.establishments,0) AS establishments,coalesce(c.types,ARRAY[]::text[]) AS catalog_types,
 coalesce(c.total,0) AS catalog_count,coalesce(c.published,0) AS published_count,
 i.provider AS image_provider,h.status AS image_status,h.checked_at AS image_checked_at
 FROM public.menupro_businesses b LEFT JOIN public.menupro_users u ON u.id=b.owner_id
 LEFT JOIN public.menupro_subscriptions s ON s.business_id=b.id LEFT JOIN establishments e ON e.business_id=b.id
 LEFT JOIN catalogs c ON c.business_id=b.id LEFT JOIN public.menupro_image_sources i ON i.business_id=b.id
 LEFT JOIN public.menupro_image_connection_health h ON h.source_id=i.id
 ), filtered AS (
 SELECT * FROM entries WHERE
 (coalesce(p_search,'')='' OR position(lower(p_search) in lower(concat_ws(' ',name,owner_email,id)))>0)
 AND (p_rubro='all' OR (p_rubro='unknown' AND cardinality(rubros)=0) OR p_rubro=ANY(rubros))
 AND (p_catalog='all' OR p_catalog=ANY(catalog_types))
 AND (p_access='all' OR (p_access='active' AND has_access) OR (p_access='inactive' AND NOT has_access))
 AND (p_provider='all' OR (p_provider='none' AND image_provider IS NULL) OR image_provider=p_provider
 OR (p_provider='error' AND image_status='error'))
 )
 SELECT (SELECT coalesce(jsonb_agg(to_jsonb(t) ORDER BY t.created_at DESC,t.id DESC),'[]') FROM
 (SELECT * FROM filtered ORDER BY created_at DESC,id DESC LIMIT 51 OFFSET p_offset) t),
 (SELECT jsonb_build_object('businesses',count(*),'active',count(*) FILTER(WHERE has_access),
 'catalogs',coalesce(sum(catalog_count),0),'published',coalesce(sum(published_count),0),
 'connected',count(*) FILTER(WHERE image_provider IS NOT NULL),'provider_errors',count(*) FILTER(WHERE image_status='error'),
 'rubros', (SELECT jsonb_object_agg(k,(SELECT count(*) FROM filtered f WHERE k=ANY(f.rubros))) FROM unnest(ARRAY['gastronomy','products','services','mixed','other']) k))
 FROM filtered) INTO v_rows,v_metrics;
 RETURN jsonb_build_object('rows',v_rows,'metrics',v_metrics);
END; $$;

CREATE FUNCTION public.menupro_admin_catalog_details(p_business_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
BEGIN
 IF NOT public.menupro_is_admin() THEN RAISE EXCEPTION 'No tienes permiso.' USING ERRCODE='42501'; END IF;
 RETURN jsonb_build_object(
 'catalogs',coalesce((SELECT jsonb_agg(to_jsonb(c) ORDER BY c.establishment,c.name) FROM (
 SELECT m.id,m.name,m.catalog_type,r.name AS establishment,r.archived_at IS NOT NULL AS archived,
 m.is_published,m.active,m.visible,(m.is_published AND m.active AND m.visible AND r.active AND r.archived_at IS NULL AND public.menupro_restaurant_entitled(r.id)) AS public_access,
 (SELECT count(*) FROM public.menupro_menu_sections s JOIN public.menupro_menu_items i ON i.section_id=s.id WHERE s.menu_id=m.id) AS item_count
 FROM public.menupro_menus m JOIN public.menupro_restaurants r ON r.id=m.restaurant_id WHERE r.business_id=p_business_id
 ) c),'[]'),
 'images',jsonb_build_object('provider',(SELECT jsonb_build_object('type',i.provider,'connected_at',i.created_at,'status',h.status,'checked_at',h.checked_at,'operation',h.operation)
 FROM public.menupro_image_sources i LEFT JOIN public.menupro_image_connection_health h ON h.source_id=i.id WHERE i.business_id=p_business_id),
 'registered_assets',(SELECT count(*) FROM public.menupro_image_assets WHERE business_id=p_business_id),
 'detached_assets',(SELECT count(*) FROM public.menupro_image_assets WHERE business_id=p_business_id AND source_id IS NULL)));
END; $$;

-- Assisted invites remain email-bound and never start a trial automatically.
CREATE FUNCTION public.menupro_admin_prepare_catalog(p_name text,p_email text,p_rubro text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
DECLARE v jsonb; v_id uuid;
BEGIN
 IF NOT public.menupro_is_admin() THEN RAISE EXCEPTION 'No tienes permiso.' USING ERRCODE='42501'; END IF;
 IF p_rubro IS NULL OR p_rubro NOT IN ('gastronomy','products','services','mixed','other') THEN RAISE EXCEPTION 'Rubro invalido.'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(lower(trim(p_email)),0));
 IF EXISTS(SELECT 1 FROM public.menupro_invitations WHERE lower(email)=lower(trim(p_email)) AND role='owner' AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at>now())
 THEN RAISE EXCEPTION 'Ya existe una invitacion de propietario pendiente para este correo.' USING ERRCODE='P0001'; END IF;
 v:=public.menupro_admin_prepare(p_name,p_email);
 v_id:=(v->>'businessId')::uuid;
 UPDATE public.menupro_businesses SET demo_business_type=p_rubro WHERE id=v_id;
 UPDATE public.menupro_audit_events SET details=jsonb_build_object('business_type',p_rubro) WHERE business_id=v_id AND event='business_prepared';
 RETURN v;
END; $$;
CREATE FUNCTION public.menupro_demo_type(p_business_id uuid) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
 SELECT demo_business_type FROM public.menupro_businesses WHERE id=p_business_id AND public.menupro_business_role(id) IS NOT NULL;
$$;

-- Preserve all existing trial anti-abuse, consent and review conditions, but
-- persist the selected rubro atomically before the existing sample routine runs.
CREATE FUNCTION public.menupro_start_catalog_trial(p_business_id uuid,p_restaurant_id uuid,p_name text,p_phone text,p_address text,p_city text,
 p_unit text,p_no_physical_location boolean,p_accept_terms boolean,p_rubro text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
BEGIN
 PERFORM public.menupro_require_owner(p_business_id);
 IF p_rubro IS NULL OR p_rubro NOT IN ('gastronomy','products','services','mixed','other') THEN RAISE EXCEPTION 'Rubro invalido.'; END IF;
 PERFORM 1 FROM public.menupro_subscriptions WHERE business_id=p_business_id FOR UPDATE;
 UPDATE public.menupro_restaurants SET business_type=p_rubro WHERE id=p_restaurant_id AND business_id=p_business_id AND archived_at IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'Establecimiento no encontrado.' USING ERRCODE='42501'; END IF;
 RETURN public.menupro_start_trial(p_business_id,p_restaurant_id,p_name,p_phone,p_address,p_city,p_unit,p_no_physical_location,p_accept_terms);
END; $$;

CREATE OR REPLACE FUNCTION public.menupro_seed_sample(p_restaurant_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
DECLARE v_menu uuid; v_section uuid; v_type text; v_name text;
BEGIN
 SELECT business_type INTO v_type FROM public.menupro_restaurants WHERE id=p_restaurant_id FOR UPDATE;
 IF NOT FOUND OR EXISTS(SELECT 1 FROM public.menupro_menus WHERE restaurant_id=p_restaurant_id) THEN RETURN; END IF;
 IF v_type='other' THEN v_type:='mixed'; END IF;
 v_name:=CASE v_type WHEN 'gastronomy' THEN 'Carta de ejemplo' WHEN 'products' THEN 'Productos de ejemplo' WHEN 'services' THEN 'Servicios de ejemplo' ELSE 'Catalogo de ejemplo' END;
 INSERT INTO public.menupro_seed_guards VALUES(txid_current());
 INSERT INTO public.menupro_menus(restaurant_id,name,slug,description,catalog_type,is_published)
 VALUES(p_restaurant_id,v_name,CASE WHEN v_type='gastronomy' THEN 'carta-de-ejemplo' ELSE 'catalogo-de-ejemplo' END,'Contenido de ejemplo. Reemplazalo antes de publicar.',v_type,false) RETURNING id INTO v_menu;
 INSERT INTO public.menupro_menu_sections(menu_id,name,description)
 VALUES(v_menu,CASE v_type WHEN 'gastronomy' THEN 'Platos de ejemplo' WHEN 'products' THEN 'Productos de ejemplo' WHEN 'services' THEN 'Servicios de ejemplo' ELSE 'Oferta de ejemplo' END,'Edita o elimina esta seccion de muestra.') RETURNING id INTO v_section;
 IF v_type IN ('gastronomy') THEN
 INSERT INTO public.menupro_menu_items(section_id,name,description,price,item_type) VALUES(v_section,'Plato de ejemplo','Reemplaza este ejemplo.',0,'dish');
 END IF;
 IF v_type IN ('products','mixed') THEN
 INSERT INTO public.menupro_menu_items(section_id,name,description,price,item_type) VALUES(v_section,'Producto de ejemplo','Reemplaza este ejemplo.',0,'product');
 END IF;
 IF v_type IN ('services','mixed') THEN
 INSERT INTO public.menupro_menu_items(section_id,name,description,price,price_mode,item_type,duration_minutes) VALUES(v_section,'Servicio de ejemplo','Reemplaza este ejemplo.',NULL,'quote','service',30);
 END IF;
 DELETE FROM public.menupro_seed_guards WHERE transaction_id=txid_current();
END; $$;

REVOKE ALL ON FUNCTION public.menupro_reset_image_health(),public.menupro_seed_sample(uuid) FROM PUBLIC,menupro_anon,menupro_authenticated;
REVOKE ALL ON FUNCTION public.menupro_record_image_health(uuid,text,text,text),public.menupro_admin_catalog_directory(text,text,text,text,text,integer),
 public.menupro_admin_catalog_details(uuid),public.menupro_admin_prepare_catalog(text,text,text),public.menupro_demo_type(uuid),
 public.menupro_start_catalog_trial(uuid,uuid,text,text,text,text,text,boolean,boolean,text) FROM PUBLIC,menupro_anon;
GRANT EXECUTE ON FUNCTION public.menupro_record_image_health(uuid,text,text,text),public.menupro_admin_catalog_directory(text,text,text,text,text,integer),
 public.menupro_admin_catalog_details(uuid),public.menupro_admin_prepare_catalog(text,text,text),public.menupro_demo_type(uuid),
 public.menupro_start_catalog_trial(uuid,uuid,text,text,text,text,text,boolean,boolean,text) TO menupro_authenticated;
CREATE FUNCTION public.menupro_admin_catalog_claims(p_status text,p_rubro text,p_offset integer) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
BEGIN
 IF NOT public.menupro_is_admin() THEN RAISE EXCEPTION 'No tienes permiso.' USING ERRCODE='42501'; END IF;
 IF p_offset IS NULL OR p_offset NOT BETWEEN 0 AND 1000000 THEN RAISE EXCEPTION 'Pagina invalida.'; END IF;
 RETURN coalesce((SELECT jsonb_agg(to_jsonb(t) ORDER BY t.created_at DESC,t.id DESC) FROM (
 SELECT c.id,c.status,c.created_at,c.reviewed_at,c.reason,b.name,u.email AS actor_email,
 ARRAY(SELECT DISTINCT r.business_type FROM public.menupro_restaurants r WHERE r.business_id=b.id AND r.archived_at IS NULL) AS rubros
 FROM public.menupro_trial_claims c LEFT JOIN public.menupro_businesses b ON b.id=c.business_id
 LEFT JOIN public.menupro_users u ON u.id=c.actor_id
 WHERE (p_status='all' OR c.status=p_status)
 AND (p_rubro='all' OR EXISTS(SELECT 1 FROM public.menupro_restaurants r WHERE r.business_id=b.id AND r.business_type=p_rubro AND r.archived_at IS NULL))
 ORDER BY c.created_at DESC,c.id DESC LIMIT 51 OFFSET p_offset
 ) t),'[]');
END; $$;
REVOKE ALL ON FUNCTION public.menupro_admin_catalog_claims(text,text,integer) FROM PUBLIC,menupro_anon;
GRANT EXECUTE ON FUNCTION public.menupro_admin_catalog_claims(text,text,integer) TO menupro_authenticated;

-- Rewrite only newly queued trial messages, preserving event keys, idempotency
-- and billing/lifecycle behavior. No historical notification data changes.
CREATE FUNCTION public.menupro_catalog_trial_notice() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog,public,pg_temp AS $$
BEGIN
 IF NEW.event_key='trial_started' THEN
  NEW.message:='Edita tu catálogo de ejemplo y comparte tu QR. No se realizará ningún cobro sin tu autorización.';
 ELSIF NEW.event_key='trial_day_10' THEN
  NEW.message:='Continúa con tus catálogos y aprovecha el descuento de bienvenida si corresponde.';
 ELSIF NEW.event_key='trial_day_14' THEN
  NEW.message:='Revisa los planes para mantener publicados tus catálogos.';
 END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER menupro_catalog_trial_notice BEFORE INSERT ON public.menupro_notifications
 FOR EACH ROW EXECUTE FUNCTION public.menupro_catalog_trial_notice();
REVOKE ALL ON FUNCTION public.menupro_catalog_trial_notice() FROM PUBLIC,menupro_anon,menupro_authenticated;
-- Extend the existing commercial selector without changing its contract.
CREATE OR REPLACE FUNCTION public.menupro_admin_business_choices() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
BEGIN
 IF NOT public.menupro_is_admin() THEN RAISE EXCEPTION 'No tienes permiso.' USING ERRCODE='42501'; END IF;
 RETURN coalesce((SELECT jsonb_agg(jsonb_build_object('id',b.id,'name',b.name,'owner_email',u.email,
 'rubros',coalesce((SELECT array_agg(DISTINCT r.business_type) FROM public.menupro_restaurants r WHERE r.business_id=b.id AND r.archived_at IS NULL),
 CASE WHEN b.demo_business_type IS NOT NULL THEN ARRAY[b.demo_business_type] ELSE ARRAY[]::text[] END)) ORDER BY lower(b.name),b.id)
 FROM public.menupro_businesses b LEFT JOIN public.menupro_users u ON u.id=b.owner_id),'[]');
END; $$;
