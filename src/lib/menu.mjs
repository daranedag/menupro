export function slugify(value) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 100);
}

export function menuPath(restaurantSlug, menuSlug) {
  return `/menu/${encodeURIComponent(restaurantSlug)}/${encodeURIComponent(menuSlug)}`;
}

export function getDishStatus(dish) {
  if (dish.isVisible === false) return 'hidden';
  return dish.isActive === false ? 'unavailable' : 'available';
}

export function dishStatusFields(status) {
  return { isActive: status !== 'unavailable', isVisible: status !== 'hidden' };
}

// Availability changes presentation; only visibility removes a dish from the menu.
export function getVisibleMenu(menu) {
  return { ...menu, sections: (menu.sections ?? [])
    .filter(section => section.isActive !== false && section.isVisible !== false)
    .map(section => ({ ...section, items: (section.items ?? []).filter(item => item.isVisible !== false) })) };
}

export function toDish(row) {
  return { ...row, price: row.price == null ? null : Number(row.price), discount: Number(row.discount ?? 0), image: row.image_url, imageAssetId: row.image_asset_id,
    itemType: row.item_type ?? 'dish', priceMode: row.price_mode ?? 'fixed', durationMinutes: row.duration_minutes, serviceModality: row.service_modality,
    status: row.visible === false ? 'hidden' : row.available === false ? 'unavailable' : 'available',
    contact: row.contact ?? { mode: 'inherit' }, effectiveContact: row.effective_contact,
    images: (row.images ?? []).map(({asset, ...image}) => ({ ...image, assetId: image.asset_id,
      deliveryProvider: image.delivery_provider ?? asset?.delivery_provider ?? 'public',
      deliveryBaseUrl: image.delivery_base_url ?? asset?.delivery_base_url ?? null })).sort((a,b) => a.position-b.position),
    longDescription: row.long_description, prepTime: row.prep_time, isVegetarian: row.is_vegetarian,
    isSpicy: row.is_spicy, isActive: row.available, isVisible: row.visible, orderIndex: row.order_index };
}

export function toSection(row) {
  return { ...row, isActive: row.active, isVisible: row.visible, orderIndex: row.order_index,
    items: (row.items ?? []).map(toDish).sort((a, b) => a.orderIndex - b.orderIndex) };
}

export function toMenu(row) {
  const sections=(row.sections ?? []).map(toSection).sort((a,b)=>a.orderIndex-b.orderIndex);
  // Same precedence as menupro_effective_contact for private preview data.
  const effective = item => {
    if(item?.mode && item.mode!=='inherit') return item;
    if(row.contact?.mode && row.contact.mode!=='inherit') return row.contact;
    if(row.show_call_to_action===false) return {mode:'disabled'};
    if(row.phone_number||row.delivery_url) return {mode:'custom',...(row.phone_number?{phone:row.phone_number}:{}),...(row.delivery_url?{url:row.delivery_url}:{}),...(row.cta_title?{label:row.cta_title}:{})};
    if(row.establishment?.contact?.mode && row.establishment.contact.mode!=='inherit') return row.establishment.contact;
    return row.establishment?.phone?{mode:'custom',phone:row.establishment.phone}:{mode:'disabled'};
  };
  if(row.establishment) for(const section of sections) for(const item of section.items) item.effectiveContact=effective(item.contact);
  return { ...row, restaurantId: row.restaurant_id, isPublished: row.is_published, isActive: row.active,
    establishmentId: row.restaurant_id, catalogType: row.catalog_type ?? 'gastronomy', contact: row.contact ?? {mode:'inherit'}, effectiveContact: row.effective_contact ?? (row.establishment?effective():undefined),
    isVisible: row.visible, showCallToAction: row.show_call_to_action, ctaTitle: row.cta_title,
    ctaDescription: row.cta_description, phoneNumber: row.phone_number, deliveryUrl: row.delivery_url,
    sections };
}
