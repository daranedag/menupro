-- Optional PostgreSQL smoke test for an isolated, freshly migrated database.
-- Run only against disposable databases. All fixtures are rolled back.
BEGIN;
INSERT INTO public.menupro_users(id,provider_id,email,email_verified) VALUES
 ('10000000-0000-0000-0000-000000000001','stage1-test-user','stage1-test@menupro.invalid',true),
 ('10000000-0000-0000-0000-000000000002','stage1-other-user','stage1-other@menupro.invalid',true);
SET LOCAL ROLE menupro_authenticated;
SELECT set_config('menupro.user_id','10000000-0000-0000-0000-000000000001',true);
DO $$
DECLARE b uuid; r uuid; m uuid; s uuid; i uuid; a uuid; g uuid[]; d uuid; src uuid; n integer; js jsonb;
BEGIN
 b:=(public.menupro_panel_session()->>'business_id')::uuid;
 r:=public.menupro_create_restaurant(b,'Test','test-stage-one','+56987654321','Calle Uno 123','Santiago');
 PERFORM public.menupro_start_trial(b,r,'Test','+56987654321','Calle Uno 123','Santiago',p_accept_terms=>true);
 ASSERT public.menupro_has_image_access(b);
 SELECT id INTO m FROM public.menupro_menus WHERE restaurant_id=r;
 SELECT id INTO s FROM public.menupro_menu_sections WHERE menu_id=m;
 UPDATE public.menupro_menus SET catalog_type='mixed',is_published=true WHERE id=m;
 INSERT INTO public.menupro_menu_items(section_id,name,price,item_type,price_mode,contact) VALUES(s,'Servicio',NULL,'service','quote','{"mode":"disabled"}') RETURNING id INTO i;
 BEGIN UPDATE public.menupro_menus SET catalog_type='products' WHERE id=m; RAISE EXCEPTION 'Expected rejection'; EXCEPTION WHEN check_violation THEN NULL; END;
 BEGIN UPDATE public.menupro_menu_items SET price=0 WHERE id=i; RAISE EXCEPTION 'Expected rejection'; EXCEPTION WHEN check_violation THEN NULL; END;
 INSERT INTO public.menupro_image_sources(business_id,provider,name,base_url) VALUES(b,'public','Test','https://images.example.com/test') RETURNING id INTO src;
 FOR n IN 1..5 LOOP
  a:=(public.menupro_register_verified_image(src,'https://images.example.com/test/'||n||'.jpg','Test',
    'public','https://images.example.com/test','/',encode(sha256(convert_to('','UTF8')),'hex'))->>'id')::uuid;
  g:=array_append(g,a);
 END LOOP;
 PERFORM public.menupro_set_item_images(i,g);
 ASSERT (SELECT count(*) FROM public.menupro_item_images WHERE item_id=i)=5;
 BEGIN PERFORM public.menupro_set_item_images(i,g||a); RAISE EXCEPTION 'Expected rejection'; EXCEPTION WHEN check_violation THEN NULL; END;
 d:=public.menupro_duplicate_catalog(m,'Duplicado','duplicado');
 ASSERT (SELECT NOT is_published FROM public.menupro_menus WHERE id=d);
 ASSERT (SELECT count(*) FROM public.menupro_item_images im JOIN public.menupro_menu_items it ON it.id=im.item_id JOIN public.menupro_menu_sections se ON se.id=it.section_id WHERE se.menu_id=d)=5;
 UPDATE public.menupro_image_sources SET base_url='https://changed.example.com' WHERE id=src;
 ASSERT (SELECT delivery_base_url FROM public.menupro_image_assets WHERE id=a)='https://images.example.com/test';
 BEGIN
  PERFORM public.menupro_register_verified_image(src,'https://images.example.com/test/late.jpg','Late',
    'public','https://images.example.com/test','/',encode(sha256(convert_to('','UTF8')),'hex'));
  RAISE EXCEPTION 'Expected stale source rejection' USING ERRCODE='23514';
 EXCEPTION WHEN SQLSTATE 'P0001' THEN NULL;
 END;
 js:=public.menupro_public_establishment('test-stage-one');
 ASSERT jsonb_array_length(js->'catalogs')=1;
 js:=public.menupro_public_menu('test-stage-one','carta-de-ejemplo');
 ASSERT js->'menu'->>'catalog_type'='mixed';
 PERFORM set_config('menupro.user_id','10000000-0000-0000-0000-000000000002',true);
 ASSERT (SELECT count(*) FROM public.menupro_item_images WHERE item_id=i)=0;
 BEGIN PERFORM public.menupro_set_item_images(i,g); RAISE EXCEPTION 'Expected rejection'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.menupro_duplicate_catalog(m,'Otro','otro'); RAISE EXCEPTION 'Expected rejection'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 RAISE NOTICE 'PASS stage 1 trial, mixed catalog, quote, five images, duplication, public projection, source change and tenant isolation';
END $$;
ROLLBACK;
