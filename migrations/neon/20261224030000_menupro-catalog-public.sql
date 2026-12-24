-- Duplicates share external asset references, never external file copies.
CREATE FUNCTION public.menupro_duplicate_catalog(p_menu_id uuid,p_name text,p_slug text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE m public.menupro_menus; s public.menupro_menu_sections; i public.menupro_menu_items;
 v_menu uuid; v_section uuid; v_item uuid; v_business uuid;
BEGIN
 SELECT * INTO m FROM public.menupro_menus WHERE id=p_menu_id FOR UPDATE;
 IF m.id IS NULL OR NOT public.menupro_can_edit_restaurant(m.restaurant_id) THEN
  RAISE EXCEPTION 'No tienes permiso para duplicar este catalogo.' USING ERRCODE='42501'; END IF;
 SELECT business_id INTO v_business FROM public.menupro_restaurants WHERE id=m.restaurant_id;
 IF NOT public.menupro_has_image_access(v_business) AND EXISTS(
  SELECT 1 FROM public.menupro_menu_sections sec JOIN public.menupro_menu_items itm ON itm.section_id=sec.id
  JOIN public.menupro_item_images g ON g.item_id=itm.id WHERE sec.menu_id=m.id) THEN
  RAISE EXCEPTION 'Se requiere acceso vigente a imagenes para duplicar sus referencias.' USING ERRCODE='42501'; END IF;
 INSERT INTO public.menupro_menus(restaurant_id,name,slug,description,icon,is_published,active,visible,
 show_call_to_action,cta_title,cta_description,phone_number,delivery_url,catalog_type,contact)
 VALUES(m.restaurant_id,trim(p_name),p_slug,m.description,m.icon,false,m.active,m.visible,
 m.show_call_to_action,m.cta_title,m.cta_description,m.phone_number,m.delivery_url,m.catalog_type,m.contact)
 RETURNING id INTO v_menu;
 FOR s IN SELECT * FROM public.menupro_menu_sections WHERE menu_id=m.id ORDER BY order_index,id LOOP
  INSERT INTO public.menupro_menu_sections(menu_id,name,description,icon,active,visible,order_index)
  VALUES(v_menu,s.name,s.description,s.icon,s.active,s.visible,s.order_index) RETURNING id INTO v_section;
  FOR i IN SELECT * FROM public.menupro_menu_items WHERE section_id=s.id ORDER BY order_index,id LOOP
   INSERT INTO public.menupro_menu_items(section_id,name,description,long_description,price,discount,image_url,tags,
    calories,prep_time,is_vegetarian,is_spicy,available,visible,order_index,image_asset_id,item_type,price_mode,contact,
    sku,brand,unit,duration_minutes,service_modality)
   VALUES(v_section,i.name,i.description,i.long_description,i.price,i.discount,i.image_url,i.tags,
    i.calories,i.prep_time,i.is_vegetarian,i.is_spicy,i.available,i.visible,i.order_index,i.image_asset_id,i.item_type,i.price_mode,i.contact,
    i.sku,i.brand,i.unit,i.duration_minutes,i.service_modality) RETURNING id INTO v_item;
   INSERT INTO public.menupro_item_images(item_id,position,asset_id,url)
   SELECT v_item,g.position,g.asset_id,g.url FROM public.menupro_item_images g WHERE g.item_id=i.id AND g.position>0;
  END LOOP;
 END LOOP;
 RETURN v_menu;
END;
$$;
REVOKE ALL ON FUNCTION public.menupro_duplicate_catalog(uuid,text,text) FROM PUBLIC,menupro_anon;
GRANT EXECUTE ON FUNCTION public.menupro_duplicate_catalog(uuid,text,text) TO menupro_authenticated;

-- Resolve explicit overrides without changing the legacy CTA configuration.
CREATE FUNCTION public.menupro_effective_contact(p_root jsonb,p_catalog jsonb,p_item jsonb,p_phone text,
 p_show boolean,p_legacy_phone text,p_legacy_url text,p_legacy_label text) RETURNS jsonb
LANGUAGE sql IMMUTABLE SET search_path = pg_catalog, public, pg_temp AS $$
 SELECT CASE
 WHEN p_item->>'mode'<>'inherit' THEN p_item
 WHEN p_catalog->>'mode'<>'inherit' THEN p_catalog
 WHEN p_show IS FALSE THEN '{"mode":"disabled"}'::jsonb
 WHEN NULLIF(p_legacy_phone,'') IS NOT NULL OR NULLIF(p_legacy_url,'') IS NOT NULL THEN
 jsonb_strip_nulls(jsonb_build_object('mode','custom','phone',NULLIF(p_legacy_phone,''),'url',NULLIF(p_legacy_url,''),'label',NULLIF(p_legacy_label,'')))
 WHEN p_root->>'mode'<>'inherit' THEN p_root
 WHEN NULLIF(p_phone,'') IS NOT NULL THEN jsonb_build_object('mode','custom','phone',p_phone)
 ELSE '{"mode":"disabled"}'::jsonb END;
$$;
REVOKE ALL ON FUNCTION public.menupro_effective_contact(jsonb,jsonb,jsonb,text,boolean,text,text,text) FROM PUBLIC,menupro_anon,menupro_authenticated;

CREATE OR REPLACE FUNCTION public.menupro_public_menu_content(p_restaurant_slug text,p_menu_slug text) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
 SELECT jsonb_build_object(
 'restaurant',jsonb_build_object('name',r.name,'slug',r.slug,'phone',r.phone,'address',r.address,'city',r.city,
 'currency',r.currency,'theme',r.theme,'business_type',r.business_type,'industry',r.industry,'no_physical_location',r.no_physical_location,
 'contact',r.contact),
 'menu',jsonb_build_object('id',m.id,'name',m.name,'slug',m.slug,'description',m.description,'icon',m.icon,
 'show_call_to_action',m.show_call_to_action,'cta_title',m.cta_title,'cta_description',m.cta_description,
 'phone_number',m.phone_number,'delivery_url',m.delivery_url,'catalog_type',m.catalog_type,'contact',m.contact,
 'effective_contact',public.menupro_effective_contact(r.contact,m.contact,'{"mode":"inherit"}',r.phone,m.show_call_to_action,m.phone_number,m.delivery_url,m.cta_title),
 'sections',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',s.id,'name',s.name,'description',s.description,'icon',s.icon,
 'order_index',s.order_index,'active',s.active,'visible',s.visible,
 'items',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',i.id,'name',i.name,'description',i.description,
 'long_description',i.long_description,'price',i.price,'discount',i.discount,'image_url',i.image_url,
 'tags',i.tags,'calories',i.calories,'prep_time',i.prep_time,'is_vegetarian',i.is_vegetarian,'is_spicy',i.is_spicy,
 'available',i.available,'visible',i.visible,'order_index',i.order_index,
 'item_type',i.item_type,'price_mode',i.price_mode,'sku',i.sku,'brand',i.brand,'unit',i.unit,
 'duration_minutes',i.duration_minutes,'service_modality',i.service_modality,'contact',i.contact,
 'effective_contact',public.menupro_effective_contact(r.contact,m.contact,i.contact,r.phone,m.show_call_to_action,m.phone_number,m.delivery_url,m.cta_title),
 'images',COALESCE((SELECT jsonb_agg(jsonb_build_object('position',g.position,'url',g.url,
 'delivery_provider',COALESCE(a.delivery_provider,'public'),'delivery_base_url',a.delivery_base_url) ORDER BY g.position)
 FROM public.menupro_item_images g LEFT JOIN public.menupro_image_assets a ON a.id=g.asset_id WHERE g.item_id=i.id),'[]'::jsonb))
 ORDER BY i.order_index,i.id) FROM public.menupro_menu_items i WHERE i.section_id=s.id AND i.visible),'[]'::jsonb))
 ORDER BY s.order_index,s.id) FROM public.menupro_menu_sections s WHERE s.menu_id=m.id AND s.active AND s.visible),'[]'::jsonb)))
 FROM public.menupro_restaurants r JOIN public.menupro_menus m ON m.restaurant_id=r.id
 WHERE r.slug=p_restaurant_slug AND m.slug=p_menu_slug AND r.active AND m.is_published AND m.active AND m.visible;
$$;
REVOKE ALL ON FUNCTION public.menupro_public_menu_content(text,text) FROM PUBLIC,menupro_anon,menupro_authenticated;

CREATE FUNCTION public.menupro_public_establishment(p_slug text) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
 SELECT CASE WHEN NOT public.menupro_restaurant_entitled(r.id) THEN jsonb_build_object('unavailable',true)
 ELSE jsonb_build_object('establishment',jsonb_build_object('name',r.name,'slug',r.slug,'city',r.city,
 'address',CASE WHEN r.no_physical_location THEN NULL ELSE r.address END,'no_physical_location',r.no_physical_location,
 'theme',r.theme,'business_type',r.business_type,'industry',r.industry),
 'catalogs',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',m.id,'name',m.name,'slug',m.slug,
 'description',m.description,'icon',m.icon,'catalog_type',m.catalog_type) ORDER BY m.created_at,m.id)
 FROM public.menupro_menus m WHERE m.restaurant_id=r.id AND m.is_published AND m.active AND m.visible),'[]'::jsonb)) END
 FROM public.menupro_restaurants r WHERE r.slug=p_slug AND r.active;
$$;
REVOKE ALL ON FUNCTION public.menupro_public_establishment(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.menupro_public_establishment(text) TO menupro_anon,menupro_authenticated;

