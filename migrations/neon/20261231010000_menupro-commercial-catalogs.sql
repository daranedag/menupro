-- Shared commercial entitlements for every establishment/catalog type.
-- A future first paid period does not replace the remaining free demo.
CREATE FUNCTION public.menupro_current_paid_access(p_business_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
 SELECT EXISTS(SELECT 1 FROM public.menupro_subscriptions s WHERE s.business_id=p_business_id
  AND s.status IN ('active','past_due','cancelled') AND s.current_period_end>now()
  AND (s.current_period_start IS NULL OR s.current_period_start<=now() OR EXISTS(
    SELECT 1 FROM public.menupro_payment_events e WHERE e.business_id=s.business_id
     AND e.status='approved' AND e.approved_at IS NOT NULL AND e.amount>e.refunded_amount
     AND e.period_start<=now() AND e.period_end>now())));
$$;
CREATE FUNCTION public.menupro_current_trial_access(p_business_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
 SELECT EXISTS(SELECT 1 FROM public.menupro_subscriptions s WHERE s.business_id=p_business_id
  AND s.status IN ('trial','active','past_due','cancelled') AND s.trial_started_at<=now() AND s.trial_ends_at>now()
  AND NOT public.menupro_current_paid_access(p_business_id));
$$;
REVOKE ALL ON FUNCTION public.menupro_current_paid_access(uuid),public.menupro_current_trial_access(uuid)
 FROM PUBLIC,menupro_anon,menupro_authenticated;

CREATE OR REPLACE FUNCTION public.menupro_has_access(p_business_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
 SELECT EXISTS(SELECT 1 FROM public.menupro_subscriptions s WHERE s.business_id=p_business_id AND (
  s.courtesy_until>now() OR public.menupro_current_trial_access(p_business_id)
  OR public.menupro_current_paid_access(p_business_id)
  OR (s.status IN ('active','past_due') AND NOT s.cancel_at_period_end
      AND s.provider_subscription_id IS NOT NULL AND s.current_period_end<=now()
      AND coalesce(s.grace_until,s.current_period_end+interval '7 days')>now())));
$$;

CREATE OR REPLACE FUNCTION public.menupro_effective_plan(p_business_id uuid) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
 SELECT CASE WHEN s.courtesy_until>now() AND coalesce(c.max_restaurants,0)>p.max_restaurants
  THEN s.courtesy_plan_id ELSE p.id END
 FROM public.menupro_subscriptions s
 JOIN public.menupro_plans p ON p.id=CASE
  WHEN public.menupro_current_trial_access(p_business_id) OR s.status IN ('unstarted','review','trial') THEN 'local'
  ELSE s.plan_id END
 LEFT JOIN public.menupro_plans c ON c.id=s.courtesy_plan_id
 WHERE s.business_id=p_business_id;
$$;

-- Paid periods and trial permit images. Grace and courtesy alone do not.
-- A rejected renewal must not disable images during a still-paid period.
CREATE OR REPLACE FUNCTION public.menupro_has_image_access(p_business_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
 SELECT public.menupro_business_role(p_business_id) IS NOT NULL AND (
  public.menupro_current_trial_access(p_business_id)
  OR (public.menupro_current_paid_access(p_business_id) AND EXISTS(
    SELECT 1 FROM public.menupro_payment_events e WHERE e.business_id=p_business_id
    AND e.status='approved' AND e.amount>e.refunded_amount AND e.approved_at IS NOT NULL
    AND e.period_start<=now() AND e.period_end>now())));
$$;

-- The same subscription row serializes creation, archival and plan changes.
CREATE OR REPLACE FUNCTION public.menupro_create_restaurant(p_business_id uuid,p_name text,p_slug text,p_phone text DEFAULT '',
 p_address text DEFAULT '',p_city text DEFAULT '',p_unit text DEFAULT '',p_no_physical_location boolean DEFAULT false) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
DECLARE v_limit integer; v_status text; v_id uuid;
BEGIN
 IF coalesce(public.menupro_business_role(p_business_id),'') NOT IN ('owner','manager') THEN RAISE EXCEPTION 'No tienes permiso.' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM public.menupro_subscriptions WHERE business_id=p_business_id FOR UPDATE;
 SELECT p.max_restaurants,s.status INTO v_limit,v_status FROM public.menupro_subscriptions s
 JOIN public.menupro_plans p ON p.id=public.menupro_effective_plan(p_business_id) WHERE s.business_id=p_business_id;
 IF length(trim(p_name)) NOT BETWEEN 1 AND 255 OR length(p_phone)>255 OR length(p_address)>255 OR length(p_city)>255 OR length(p_unit)>255 THEN RAISE EXCEPTION 'Datos del establecimiento inválidos.' USING ERRCODE='P0001'; END IF;
 IF v_status NOT IN ('unstarted','review') AND NOT public.menupro_has_access(p_business_id) THEN
  RAISE EXCEPTION 'Activa una suscripción para crear establecimientos.' USING ERRCODE='P0001'; END IF;
 IF v_limit IS NULL OR (SELECT count(*) FROM public.menupro_restaurants WHERE business_id=p_business_id AND archived_at IS NULL)>=v_limit THEN
  RAISE EXCEPTION 'Has alcanzado el límite de establecimientos de tu plan.' USING ERRCODE='P0001'; END IF;
 INSERT INTO public.menupro_restaurants(business_id,owner_id,name,slug,phone,address,city,unit,no_physical_location)
 VALUES(p_business_id,public.menupro_auth_uid(),trim(p_name),p_slug,trim(p_phone),trim(p_address),trim(p_city),trim(p_unit),p_no_physical_location) RETURNING id INTO v_id;
 RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.menupro_archive_restaurant(p_restaurant_id uuid,p_archive boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
DECLARE v_business uuid; v_limit integer; v_s public.menupro_subscriptions;
BEGIN
 SELECT business_id INTO v_business FROM public.menupro_restaurants WHERE id=p_restaurant_id;
 IF coalesce(public.menupro_business_role(v_business),'') NOT IN ('owner','manager') THEN RAISE EXCEPTION 'No tienes permiso.' USING ERRCODE='42501'; END IF;
 SELECT * INTO v_s FROM public.menupro_subscriptions WHERE business_id=v_business FOR UPDATE;
 IF NOT public.menupro_has_access(v_business) THEN RAISE EXCEPTION 'Activa tu suscripción para gestionar los establecimientos.' USING ERRCODE='P0001'; END IF;
 IF p_archive AND v_s.pending_plan_id='local' AND v_s.pending_restaurant_id=p_restaurant_id THEN
  RAISE EXCEPTION 'Este establecimiento está seleccionado para el plan Local. Elige otro antes de archivarlo.' USING ERRCODE='P0001'; END IF;
 IF NOT p_archive THEN
  SELECT max_restaurants INTO v_limit FROM public.menupro_plans WHERE id=public.menupro_effective_plan(v_business);
  IF (SELECT count(*) FROM public.menupro_restaurants WHERE business_id=v_business AND archived_at IS NULL AND id<>p_restaurant_id)>=v_limit THEN
   RAISE EXCEPTION 'No hay cupo en el plan para restaurar este establecimiento.' USING ERRCODE='P0001'; END IF;
 END IF;
 UPDATE public.menupro_restaurants SET archived_at=CASE WHEN p_archive THEN now() ELSE NULL END,active=NOT p_archive WHERE id=p_restaurant_id;
 INSERT INTO public.menupro_audit_events(business_id,actor_id,event,details) VALUES(v_business,public.menupro_auth_uid(),CASE WHEN p_archive THEN 'restaurant_archived' ELSE 'restaurant_restored' END,jsonb_build_object('restaurant_id',p_restaurant_id));
END;
$$;

-- Reject a stale selection or contradictory new sale. Historic checkout rows and
-- provider reconciliation remain untouched, including renewals of disabled plans.
CREATE FUNCTION public.menupro_guard_checkout_establishments() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
DECLARE v_s public.menupro_subscriptions; v_limit integer;
BEGIN
 SELECT * INTO v_s FROM public.menupro_subscriptions WHERE business_id=NEW.business_id FOR UPDATE;
 SELECT max_restaurants INTO v_limit FROM public.menupro_plans WHERE id=NEW.plan_id;
 IF v_s.pending_plan_id IS NOT NULL AND NEW.plan_id<>v_s.pending_plan_id THEN
  RAISE EXCEPTION 'Hay una reducción programada. Contacta a MenuPro antes de contratar otro plan.' USING ERRCODE='P0001'; END IF;
 IF NEW.plan_id='local' AND ((SELECT count(*) FROM public.menupro_restaurants WHERE business_id=NEW.business_id AND archived_at IS NULL)>v_limit
     OR v_s.pending_plan_id='local') AND NOT EXISTS(
     SELECT 1 FROM public.menupro_restaurants WHERE business_id=NEW.business_id AND id=v_s.pending_restaurant_id AND archived_at IS NULL) THEN
  RAISE EXCEPTION 'Selecciona primero qué establecimiento permanecerá activo.' USING ERRCODE='P0001'; END IF;
 RETURN NEW;
END;
$$;
CREATE TRIGGER menupro_checkout_establishments_guard BEFORE INSERT ON public.menupro_checkout_requests
 FOR EACH ROW EXECUTE FUNCTION public.menupro_guard_checkout_establishments();
REVOKE ALL ON FUNCTION public.menupro_guard_checkout_establishments() FROM PUBLIC,menupro_anon,menupro_authenticated;

CREATE OR REPLACE FUNCTION public.menupro_quote(p_business_id uuid,p_plan_id text,p_cycle text,p_purpose text DEFAULT 'subscription') RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
BEGIN
 PERFORM public.menupro_require_owner(p_business_id);
 PERFORM public.menupro_require_plan_available(p_plan_id,p_cycle);
 IF p_purpose='upgrade' AND NOT public.menupro_current_paid_access(p_business_id) THEN
  RAISE EXCEPTION 'La mejora proporcional requiere un período pagado vigente.' USING ERRCODE='P0001'; END IF;
 RETURN public.menupro_quote_before_launch(p_business_id,p_plan_id,p_cycle,p_purpose);
END; $$;

CREATE OR REPLACE FUNCTION public.menupro_catalog_trial_notice() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog,public,pg_temp AS $$
BEGIN
 IF NEW.event_key='trial_started' THEN
  NEW.message:='Edita tu catálogo de ejemplo y comparte tu QR. No se realizará ningún cobro sin tu autorización.';
 ELSIF NEW.event_key='trial_day_10' THEN
  NEW.message:='Continúa con tus catálogos y aprovecha el descuento de bienvenida si corresponde.';
 ELSIF NEW.event_key='trial_day_14' THEN
  NEW.message:='Revisa los planes para mantener publicados tus catálogos.';
 ELSIF NEW.event_key='trial_plus_5' THEN
  NEW.subject:='Puedes retomar tus catálogos';
 ELSIF NEW.event_key='trial_ended' THEN
  NEW.message:='Tus catálogos están guardados. Contrata para recuperar la publicación.';
 END IF;
 RETURN NEW;
END; $$;

-- Preserve the historical session contract and expose generic cupos and access phase.
CREATE OR REPLACE FUNCTION public.menupro_session(p_business_id uuid DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE v_id uuid; v_subscription jsonb;
BEGIN
 IF public.menupro_auth_uid() IS NULL THEN RAISE EXCEPTION 'Debes iniciar sesión.' USING ERRCODE='42501'; END IF;
 v_id:=public.menupro_ensure_business();
 IF public.menupro_business_role(p_business_id) IS NOT NULL THEN v_id:=p_business_id; END IF;
 UPDATE public.menupro_trial_claims SET last_activity_at=now() WHERE business_id=v_id AND last_activity_at<now()-interval '1 day';
 SELECT to_jsonb(s)||jsonb_build_object('has_access',public.menupro_has_access(v_id),
   'plan_name',p.name,'effective_plan_id',public.menupro_effective_plan(v_id),'max_restaurants',p.max_restaurants,'max_establishments',p.max_restaurants,
   'active_establishments',(SELECT count(*) FROM public.menupro_restaurants WHERE business_id=v_id AND archived_at IS NULL),
   'access_phase',CASE WHEN public.menupro_current_paid_access(v_id) THEN 'paid' WHEN public.menupro_current_trial_access(v_id) THEN 'trial'
     WHEN s.status IN ('active','past_due') AND NOT s.cancel_at_period_end AND s.provider_subscription_id IS NOT NULL AND s.current_period_end<=now() AND coalesce(s.grace_until,s.current_period_end+interval '7 days')>now() THEN 'grace'
     WHEN s.courtesy_until>now() THEN 'courtesy' ELSE 'none' END,
   'grace_until',coalesce(s.grace_until,CASE WHEN NOT s.cancel_at_period_end AND s.provider_subscription_id IS NOT NULL THEN s.current_period_end+interval '7 days' END),
   'effective_status',CASE WHEN public.menupro_current_paid_access(v_id) THEN 'active' WHEN public.menupro_current_trial_access(v_id) THEN 'trial'
      WHEN s.status IN ('active','past_due') AND NOT s.cancel_at_period_end AND s.provider_subscription_id IS NOT NULL AND s.current_period_end<=now() AND coalesce(s.grace_until,s.current_period_end+interval '7 days')>now() THEN 'past_due'
      WHEN s.courtesy_until>now() THEN 'courtesy' WHEN s.status IN ('unstarted','review','suspended') THEN s.status ELSE 'expired' END,
   'welcome_eligible',s.trial_started_at IS NOT NULL AND s.first_menu_saved_at IS NOT NULL
      AND s.welcome_redeemed_at IS NULL AND now()<=s.trial_ends_at+interval '7 days') INTO v_subscription
 FROM public.menupro_subscriptions s JOIN public.menupro_plans p ON p.id=public.menupro_effective_plan(v_id) WHERE s.business_id=v_id;
 RETURN jsonb_build_object('business_id',v_id,'business_role',public.menupro_business_role(v_id),'is_admin',public.menupro_is_admin(),
   'businesses',coalesce((SELECT jsonb_agg(jsonb_build_object('id',b.id,'name',b.name,'role',m.role) ORDER BY b.created_at)
      FROM public.menupro_businesses b JOIN public.menupro_memberships m ON b.id=m.business_id WHERE m.user_id=public.menupro_auth_uid()),'[]'),
   'restaurants',coalesce((SELECT jsonb_agg(jsonb_build_object('id',r.id,'business_id',r.business_id,'name',r.name,'slug',r.slug,
       'phone',r.phone,'address',r.address,'city',r.city,'unit',r.unit,'no_physical_location',r.no_physical_location,
       'entitled',public.menupro_restaurant_entitled(r.id),'currency',r.currency,'theme',r.theme,'active',r.active,'archived_at',r.archived_at) ORDER BY r.created_at)
      FROM public.menupro_restaurants r WHERE r.business_id=v_id),'[]'),
   'subscription',v_subscription,
   'invitations',coalesce((SELECT jsonb_agg(jsonb_build_object('id',i.id,'business_name',b.name,'role',i.role,'expires_at',i.expires_at))
      FROM public.menupro_invitations i JOIN public.menupro_businesses b ON b.id=i.business_id
      JOIN public.menupro_users u ON lower(u.email)=i.email WHERE u.id=public.menupro_auth_uid() AND u.email_verified
       AND i.accepted_at IS NULL AND i.revoked_at IS NULL AND i.expires_at>now()),'[]'));
END;
$$;

