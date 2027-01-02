import 'server-only';
import { randomUUID } from 'node:crypto';
import { cookies } from 'next/headers';
import { auth, emailOtp } from './auth';
import { z } from 'zod';
import { createUserDatabase, createPublicDatabase, createSignedInDatabase } from './database';
import { assertSameOrigin, check, fail, HttpError, respond } from './http';
import { credentials, restaurantSchema, menuSchema, sectionSchema, dishSchema, menuWrite, sectionWrite, dishWrite } from './schemas';
import { slugify, toMenu, toSection, toDish } from '@/lib/menu.mjs';
import { businessSession, handleBusinessApi } from './business';
import { enforceRequestLimit } from './security';
import { handleImagesApi } from './images';
import { gallerySchema, parsePatch, validateItemState } from '@/lib/catalog-schema.mjs';

type Client = Awaited<ReturnType<typeof createUserDatabase>>;
const restaurantColumns = 'id,business_id,name,slug,phone,address,city,unit,no_physical_location,currency,theme,active,archived_at,business_type,industry,contact';
const itemColumns = 'id,section_id,name,description,long_description,price,discount,image_url,image_asset_id,tags,calories,prep_time,is_vegetarian,is_spicy,available,visible,order_index,item_type,price_mode,contact,sku,brand,unit,duration_minutes,service_modality';
const itemTree = itemColumns + ',images:menupro_item_images(position,asset_id,url,asset:menupro_image_assets(delivery_provider,delivery_base_url))';
const sectionColumns = 'id,menu_id,name,description,icon,active,visible,order_index';
const menuColumns = 'id,restaurant_id,name,slug,description,icon,is_published,active,visible,show_call_to_action,cta_title,cta_description,phone_number,delivery_url,catalog_type,contact';
const menuTree = `${menuColumns},establishment:menupro_restaurants(contact,phone),sections:menupro_menu_sections(${sectionColumns},items:menupro_menu_items(${itemTree}))`;

async function saveItem(client: Client, input: Partial<z.infer<typeof dishSchema>>, sectionId?: string, itemId?: string) {
  if (input.imageAssetIds !== undefined && (input.image !== undefined || input.imageAssetId !== undefined)) {
    throw new HttpError('Usa la galería o la portada heredada, no ambas.');
  }
  return client.transaction(async db => {
    let previous = {};
    if (itemId) {
      const found = await db.from('menupro_menu_items').select(itemColumns).eq('id',itemId).forUpdate().maybeSingle();
      check(found.error); if (!found.data) throw new HttpError('Ítem no encontrado.',404);
      previous = found.data;
    }
    const values = dishWrite(input as z.infer<typeof dishSchema>);
    if (input.priceMode === 'free' || input.priceMode === 'quote') {
      if (input.price === undefined) values.price = null;
      if (input.discount === undefined) values.discount = 0;
    }
    const issues = validateItemState(values,previous);
    if (issues.length) throw new HttpError(issues[0]);
    if (!itemId) {
      const created = await db.from('menupro_menu_items').insert([{...values,section_id:sectionId}]).select('id').single();
      check(created.error); itemId = created.data.id;
    } else if (Object.keys(values).length) {
      const saved = await db.from('menupro_menu_items').update(values).eq('id',itemId).select('id').maybeSingle();
      check(saved.error); if (!saved.data) throw new HttpError('Ítem no encontrado.',404);
    }
    if (input.imageAssetIds !== undefined) {
      const gallery = await db.rpc('menupro_set_item_images',{p_item_id:itemId,p_asset_ids:input.imageAssetIds});
      check(gallery.error);
    }
    const result = await db.from('menupro_menu_items').select(itemTree).eq('id',itemId).single();
    check(result.error); return toDish(result.data);
  });
}

async function body(request: Request) {
  const text = await request.text();
  if (text.length > 65536) throw new HttpError('La solicitud es demasiado grande.', 413);
  try { return JSON.parse(text); } catch { throw new HttpError('Datos JSON inválidos.'); }
}

async function session(client: Client, user: { id: string; email?: string; profile?: Record<string, unknown> | null }) {
  const defaultName = (typeof user.profile?.name === 'string' && user.profile.name.trim())
    || user.email?.split('@')[0] || '';
  const context = await businessSession(client,true);
  const restaurants = context.restaurants;
  const profile = await client.database.from('menupro_profiles').select('id,name').eq('id', user.id).maybeSingle();
  check(profile.error);
  if (!profile.data) {
    const inserted = await client.database.from('menupro_profiles').insert([{ id: user.id, name: defaultName }]);
    if (inserted.error?.code !== '23505') check(inserted.error);
  }
  const selected = (await cookies()).get('menupro_restaurant')?.value;
  const activeRestaurant = restaurants?.find(restaurant => restaurant.id === selected) ?? restaurants?.[0];
  return { id: user.id, email: user.email, name: profile.data?.name ?? defaultName,
    role: context.is_admin ? 'platform_admin' : 'restaurant_owner', isAdmin: context.is_admin,
    businesses: context.businesses, businessId: context.business_id, businessRole: context.business_role,
    subscription: context.subscription, invitations: context.invitations, demoBusinessType:context.demo_business_type,
    restaurants: restaurants ?? [], activeRestaurantId: activeRestaurant?.id, activeRestaurantName: activeRestaurant?.name,
    activeRestaurantSlug: activeRestaurant?.slug, subscriptionTier: context.subscription?.plan_name,
    maxRestaurants: context.subscription?.max_restaurants, canEdit: context.subscription?.has_access && !activeRestaurant?.archived_at && activeRestaurant?.entitled !== false };
}

async function menuById(client: Client, id: string) {
  const result = await client.database.from('menupro_menus').select(menuTree).eq('id', id).maybeSingle();
  check(result.error);
  if (!result.data) throw new HttpError('Carta no encontrada.', 404);
  return toMenu(result.data);
}

export async function handleApi(request: Request, context: { params: Promise<{ path: string[] }> }) {
  try {
    const { path: requestedPath } = await context.params;
    const path = [...requestedPath];
    if (path[0] === 'establishments') path[0] = 'restaurants';
    if (path[0] === 'catalogs') { path[0] = 'menus'; if (path[1] === 'establishment') path[1] = 'restaurant'; }
    const method = request.method;
    if (method !== 'GET') assertSameOrigin(request);
    if (path.join('/') === 'health' && method === 'GET') {
      const result = await createPublicDatabase().database.from('menupro_commercial_settings').select('id').eq('id',true).single();
      if (result.error) throw new HttpError('La base de datos no está disponible.',503);
      return respond({ status: 'ok', application: 'MenuPro', database: 'neon' });
    }

    if (path[0] === 'auth' && path.length === 2 && ['login', 'register', 'verify', 'logout'].includes(path[1]) && method === 'POST') {
      if (path[1] !== 'logout') await enforceRequestLimit(request, 'auth_' + path[1], path[1] === 'login' ? 100 : 20);
      if (path[1] === 'logout') {
        const result = await auth.signOut();
        if (result.error) throw new HttpError('No se pudo cerrar la sesión.', result.error.status ?? 400);
        const jar = await cookies();
        jar.delete('menupro_business'); jar.delete('menupro_restaurant');
        return respond(null);
      }
      if (path[1] === 'verify') {
        const input = z.object({ email: z.string().email(), otp: z.string().regex(/^\d{6}$/) }).strict().parse(await body(request));
        const { error } = await emailOtp.verifyEmail(input);
        if (error) throw new HttpError('El código no es válido o ya venció.', error.status ?? 400);
        return respond({ verified: true });
      }
      const input = (path[1] === 'register' ? credentials : credentials.extend({ password: z.string().min(1).max(128) })).parse(await body(request));
      const result = path[1] === 'register'
        ? await auth.signUp.email({ email: input.email, password: input.password, name: input.name || input.email.split('@')[0] })
        : await auth.signIn.email({ email: input.email, password: input.password });
      if (result.error) {
        const code = result.error.code;
        if (code === 'EMAIL_NOT_VERIFIED') {
          await emailOtp.sendVerificationOtp({ email: input.email, type: 'email-verification' });
          return respond({ requiresEmailConfirmation: true, verifyEmailMethod: 'code' });
        }
        throw new HttpError(path[1] === 'login' ? 'Correo o contraseña incorrectos.' : 'No se pudo crear la cuenta. Comprueba el correo y la contraseña.', result.error.status ?? 400);
      }
      if (result.data?.user && !result.data.user.emailVerified) return respond({ requiresEmailConfirmation: true, verifyEmailMethod: 'code' });
      if (!result.data?.user) throw new HttpError('No se pudo iniciar sesión.', 401);
      const signedClient = await createSignedInDatabase(result.data.user);
      const signed = await signedClient.auth.getCurrentUser();
      if (!signed.data.user) throw new HttpError('Inicia sesión con tu nueva cuenta.', 401);
      return respond({ user: await session(signedClient, signed.data.user) });
    }

    if (path[0] === 'restaurants' && path[1] === 'public' && path.length === 3 && method === 'GET') {
      const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(100).parse(path[2]);
      const {data,error} = await createPublicDatabase().database.rpc('menupro_public_establishment',{p_slug:slug});
      check(error); if (!data) throw new HttpError('Negocio no encontrado.',404);
      return respond(data);
    }
    if (path[0] === 'menus' && path[1] === 'public' && path.length === 4 && method === 'GET') {
      const { data, error } = await createPublicDatabase().database.rpc('menupro_public_menu', { p_restaurant_slug: path[2], p_menu_slug: path[3] });
      check(error);
      if (!data) throw new HttpError('Carta no encontrada o no publicada.', 404);
      if (data.unavailable) return respond({ unavailable: true });
      return respond({ restaurant: data.restaurant, menu: toMenu(data.menu) });
    }

    const client = await createUserDatabase();
    const { data: userData, error: authError } = await client.auth.getCurrentUser();
    if (authError || !userData?.user) throw new HttpError('Debes iniciar sesión.', 401);
    const user = userData.user;

    const imagesResponse = await handleImagesApi(request, path, client);
    if (imagesResponse) return imagesResponse;

    const businessResponse = await handleBusinessApi(request, path, client, user);
    if (businessResponse) return businessResponse;

    if (path.join('/') === 'auth/session' && method === 'GET') return respond({ user: await session(client, user) });
    if (path.join('/') === 'auth/restaurant' && method === 'POST') {
      const { id } = z.object({ id: z.string().uuid() }).strict().parse(await body(request));
      const result = await client.database.from('menupro_restaurants').select('id').eq('id', id).maybeSingle();
      check(result.error);
      if (!result.data) throw new HttpError('Restaurante no encontrado.', 404);
      (await cookies()).set('menupro_restaurant', id, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 * 30 });
      return respond(null);
    }
    if (path.join('/') === 'auth/profile' && method === 'PUT') {
      const input = z.object({ name: z.string().trim().min(1).max(255) }).strict().parse(await body(request));
      const result = await client.database.from('menupro_profiles').update(input).eq('id', user.id).select('name').single();
      check(result.error); return respond(result.data);
    }

    if (path[0] === 'restaurants' && path.length <= 2) {
      const context = await businessSession(client);
      if (context.is_admin) throw new HttpError('Esta cuenta usa el panel de administración.', 403);
      if (method === 'GET') {
        const query = client.database.from('menupro_restaurants').select(restaurantColumns).eq('business_id', context.business_id);
        const result = path[1] ? await query.eq('id', z.string().uuid().parse(path[1])).maybeSingle() : await query.order('created_at').limit(100);
        check(result.error);
        if (path[1] && !result.data) throw new HttpError('Restaurante no encontrado.', 404);
        return respond(result.data);
      }
      if (method === 'POST' && path.length === 1) {
        const input = restaurantSchema.parse(await body(request));
        const slug = input.slug || slugify(input.name);
        if (!slug) throw new HttpError('Ingresa un nombre o slug válido.');
        const args = { p_business_id: context.business_id,
          p_name: input.name, p_slug: slug, p_phone: input.phone ?? '', p_address: input.address ?? '', p_city: input.city ?? '',
          p_unit: input.unit ?? '', p_no_physical_location: input.no_physical_location ?? false };
        const create = (candidate: string) => client.transaction(async db => {
          const created = await db.rpc('menupro_create_restaurant',{...args,p_slug:candidate});
          check(created.error);
          const fields = Object.fromEntries(Object.entries({business_type:input.business_type,industry:input.industry,contact:input.contact,theme:input.theme}).filter(([,v])=>v!==undefined));
          if (Object.keys(fields).length) {
            const saved = await db.from('menupro_restaurants').update(fields).eq('id',created.data).select('id').single();
            check(saved.error);
          }
          const result = await db.from('menupro_restaurants').select(restaurantColumns).eq('id',created.data).single();
          check(result.error); return result.data;
        });
        try { return respond(await create(slug),201); }
        catch (error) {
          if (!(error instanceof HttpError) || error.message !== 'Ya existe un registro con ese nombre o dirección.' || input.slug) throw error;
          return respond(await create(slug.slice(0,90)+'-'+randomUUID().slice(0,8)),201);
        }
      }
      if (method === 'PATCH' && path.length === 2) {
        const input = parsePatch(restaurantSchema, await body(request));
        if (input.slug !== undefined) throw new HttpError('El slug permanece estable para preservar los QR.');
        const result = await client.database.from('menupro_restaurants').update(input).eq('business_id',context.business_id).eq('id', z.string().uuid().parse(path[1]))
          .select(restaurantColumns).maybeSingle();
        check(result.error); if (!result.data) throw new HttpError('Restaurante no encontrado.', 404);
        return respond(result.data);
      }
    }
    if (path[0] === 'restaurants' && path.length === 3 && path[2] === 'archive' && method === 'PATCH') {
      const {archive} = z.object({archive:z.boolean()}).strict().parse(await body(request));
      const result = await client.database.rpc('menupro_archive_restaurant',{p_restaurant_id:z.string().uuid().parse(path[1]),p_archive:archive});
      check(result.error); return respond(null);
    }

    if (path[0] === 'menus' && path[1] === 'restaurant' && path.length === 3 && method === 'GET') {
      const restaurantId = z.string().uuid().parse(path[2]);
      const menus = [];
      for (let offset = 0; ; offset += 100) {
        const result = await client.database.from('menupro_menus').select(menuTree).eq('restaurant_id', restaurantId).order('created_at').range(offset, offset + 99);
        check(result.error); menus.push(...(result.data ?? [])); if (!result.data || result.data.length < 100) break;
      }
      return respond(menus.map(toMenu));
    }
    if (path.join('/') === 'menus' && method === 'POST') {
      const raw = z.record(z.string(), z.unknown()).parse(await body(request));
      const input = menuSchema.parse({...raw,restaurant_id:raw.restaurant_id ?? raw.establishmentId});
      const slug = slugify(input.name);
      if (!slug) throw new HttpError('Ingresa un nombre con letras o números.');
      const result = await client.database.from('menupro_menus').insert([{ ...menuWrite(input), slug }]).select('id').single();
      check(result.error); return respond(await menuById(client, result.data!.id), 201);
    }
    if (path[0] === 'menus' && path[1] !== 'sections' && path.length >= 2) {
      const id = z.string().uuid().parse(path[1]);
      if (path.length === 2 && method === 'GET') return respond(await menuById(client, id));
      if (path.length === 2 && method === 'PATCH') {
        const raw = await body(request);
        const input = parsePatch(menuSchema, raw);
        const complete = menuWrite(input as z.infer<typeof menuSchema>);
        delete (complete as Partial<typeof complete>).restaurant_id;
        const result = await client.database.from('menupro_menus').update(complete).eq('id', id).select('id').maybeSingle();
        check(result.error); if (!result.data) throw new HttpError('Carta no encontrada.', 404);
        return respond(await menuById(client, id));
      }
      if (path.length === 2 && method === 'DELETE') {
        const result = await client.database.from('menupro_menus').delete().eq('id', id).select('id').maybeSingle();
        check(result.error); if (!result.data) throw new HttpError('Carta no encontrada.', 404);
        return respond(null);
      }
      if (path.length === 3 && path[2] === 'duplicate' && method === 'POST') {
        const input = z.object({name:z.string().trim().min(1).max(255),slug:z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(100).optional()}).strict().parse(await body(request));
        const baseSlug=slugify(input.name);
        if(!input.slug&&!baseSlug) throw new HttpError('Ingresa un nombre con letras o números.');
        const slug = input.slug ?? (baseSlug.slice(0,90)+'-'+randomUUID().slice(0,8));
        const result = await client.database.rpc('menupro_duplicate_catalog',{p_menu_id:id,p_name:input.name,p_slug:slug});
        check(result.error); return respond(await menuById(client,result.data),201);
      }
      if (path.length === 3 && path[2] === 'publish' && method === 'PATCH') {
        const input = z.object({ publish: z.boolean() }).strict().parse(await body(request));
        const result = await client.database.from('menupro_menus').update({ is_published: input.publish }).eq('id', id).select('id').maybeSingle();
        check(result.error); if (!result.data) throw new HttpError('Carta no encontrada.', 404);
        return respond(await menuById(client, id));
      }
      if (path.length === 3 && path[2] === 'archive' && method === 'PATCH') {
        const {archive}=z.object({archive:z.boolean()}).strict().parse(await body(request));
        const result=await client.database.from('menupro_menus').update({active:!archive}).eq('id',id).select('id').maybeSingle();
        check(result.error); if(!result.data) throw new HttpError('Catálogo no encontrado.',404);
        return respond(await menuById(client,id));
      }
      if (path[2] === 'sections' && path.length === 3) {
        if (method === 'GET') {
          const result = await client.database.from('menupro_menu_sections').select(`${sectionColumns},items:menupro_menu_items(${itemTree})`).eq('menu_id', id).order('order_index').limit(500);
          check(result.error); return respond((result.data ?? []).map(toSection));
        }
        if (method === 'POST') {
          const input = sectionSchema.parse(await body(request));
          const result = await client.database.from('menupro_menu_sections').insert([{ ...sectionWrite(input), menu_id: id }]).select(sectionColumns).single();
          check(result.error); return respond(toSection(result.data), 201);
        }
      }
      if (path[2] === 'sections' && path[3] === 'reorder' && path.length === 4 && method === 'PATCH') {
        const input = z.object({ ids: z.array(z.string().uuid()).max(500) }).strict().parse(await body(request));
        const result = await client.database.rpc('menupro_reorder_sections', { p_menu_id: id, p_ids: input.ids });
        check(result.error); return respond(null);
      }
    }

    if (path[0] === 'sections' && path.length >= 2) {
      const id = z.string().uuid().parse(path[1]);
      if (path.length === 2 && method === 'PATCH') {
        const input = parsePatch(sectionSchema, await body(request));
        const result = await client.database.from('menupro_menu_sections').update(sectionWrite(input as z.infer<typeof sectionSchema>)).eq('id', id).select(sectionColumns).maybeSingle();
        check(result.error); if (!result.data) throw new HttpError('Sección no encontrada.', 404);
        return respond(toSection(result.data));
      }
      if (path.length === 2 && method === 'DELETE') {
        const result = await client.database.from('menupro_menu_sections').delete().eq('id', id).select('id').maybeSingle();
        check(result.error); if (!result.data) throw new HttpError('Sección no encontrada.', 404);
        return respond(null);
      }
      if (path[2] === 'items' && path.length === 3) {
        if (method === 'GET') {
          const result = await client.database.from('menupro_menu_items').select(itemTree).eq('section_id', id).order('order_index').limit(1000);
          check(result.error); return respond((result.data ?? []).map(toDish));
        }
        if (method === 'POST') {
          const input = dishSchema.parse(await body(request));
          return respond(await saveItem(client,input,id),201);
        }
      }
      if (path[2] === 'items' && path[3] === 'reorder' && path.length === 4 && method === 'PATCH') {
        const input = z.object({ ids: z.array(z.string().uuid()).max(1000) }).strict().parse(await body(request));
        const result = await client.database.rpc('menupro_reorder_items', { p_section_id: id, p_ids: input.ids });
        check(result.error); return respond(null);
      }
    }
    if (path[0] === 'items' && path.length === 3 && path[2] === 'images' && method === 'PUT') {
      const input = z.object({assetIds:gallerySchema}).strict().parse(await body(request));
      return respond(await saveItem(client,{imageAssetIds:input.assetIds},undefined,z.string().uuid().parse(path[1])));
    }
    if (path[0] === 'items' && path.length === 2) {
      const id = z.string().uuid().parse(path[1]);
      if (method === 'GET') {
        const result = await client.database.from('menupro_menu_items').select(itemTree).eq('id',id).maybeSingle();
        check(result.error); if (!result.data) throw new HttpError('Ítem no encontrado.',404);
        return respond(toDish(result.data));
      }
      if (method === 'PATCH') {
        const input = parsePatch(dishSchema, await body(request));
        return respond(await saveItem(client,input,undefined,id));
      }
      if (method === 'DELETE') {
        const result = await client.database.from('menupro_menu_items').delete().eq('id', id).select('id').maybeSingle();
        check(result.error); if (!result.data) throw new HttpError('Plato no encontrado.', 404);
        return respond(null);
      }
    }
    throw new HttpError('Ruta no encontrada.', 404);
  } catch (error) { return fail(error); }
}
