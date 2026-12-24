-- Register an external asset only while the verified connection is unchanged.
-- The BFF first verifies provider metadata with its credentials. The DB locks
-- the source and checks the snapshot again; ciphertext is never passed in RPCs.
CREATE FUNCTION public.menupro_register_verified_image(p_source_id uuid,p_url text,p_name text,
 p_provider text,p_base_url text,p_folder text,p_connection_hash text,p_external_id text DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
DECLARE s public.menupro_image_sources; a jsonb;
BEGIN
 SELECT * INTO s FROM public.menupro_image_sources WHERE id=p_source_id FOR SHARE;
 IF s.id IS NULL OR NOT public.menupro_has_image_access(s.business_id) THEN
  RAISE EXCEPTION 'No tienes permiso para registrar esta imagen.' USING ERRCODE='42501'; END IF;
 IF s.provider IS DISTINCT FROM p_provider OR s.base_url IS DISTINCT FROM p_base_url OR s.folder IS DISTINCT FROM p_folder
  OR encode(sha256(convert_to(coalesce(s.encrypted_key,''),'UTF8')),'hex') IS DISTINCT FROM p_connection_hash THEN
  RAISE EXCEPTION 'La conexion de imagenes cambio. Vuelve a seleccionar la imagen.' USING ERRCODE='P0001'; END IF;
 IF p_external_id IS NOT NULL AND (length(trim(p_external_id)) NOT BETWEEN 1 AND 500 OR s.provider='public') THEN
  RAISE EXCEPTION 'Identificador de imagen invalido.' USING ERRCODE='23514'; END IF;
 a:=public.menupro_register_image(p_source_id,p_url,p_name);
 IF p_external_id IS NOT NULL THEN
  UPDATE public.menupro_image_assets SET external_id=coalesce(external_id,p_external_id)
   WHERE id=(a->>'id')::uuid AND business_id=s.business_id AND delivery_provider=s.provider AND delivery_base_url=s.base_url;
 END IF;
 RETURN a;
END;
$$;
REVOKE ALL ON FUNCTION public.menupro_register_verified_image(uuid,text,text,text,text,text,text,text) FROM PUBLIC,menupro_anon;
GRANT EXECUTE ON FUNCTION public.menupro_register_verified_image(uuid,text,text,text,text,text,text,text) TO menupro_authenticated;
