/** Local mensual is always available; other new sales require explicit switches. */
export const launchAvailability = Object.freeze({ grupo_enabled: false, annual_enabled: false });
export function planAvailable(planId, cycle, settings = launchAvailability) {
  return ['local', 'grupo'].includes(planId) && ['monthly', 'annual'].includes(cycle)
    && (planId !== 'grupo' || settings.grupo_enabled === true)
    && (cycle !== 'annual' || settings.annual_enabled === true);
}

/** New names for catalog commerce; physical DB columns stay compatible. */
export function establishmentUsage(subscription, establishments = []) {
  const active = establishments.filter(establishment => !establishment.archived_at).length;
  const limit = subscription?.max_establishments ?? subscription?.max_restaurants ?? null;
  return { active, limit, remaining: limit == null ? null : Math.max(0, limit - active) };
}

export function scheduledDowngrade(subscription, establishments = []) {
  if (subscription?.pending_plan_id !== 'local') return null;
  const selected = establishments.find(establishment =>
    establishment.id === subscription.pending_restaurant_id && !establishment.archived_at);
  return { selected: selected ?? null, startsAt: subscription.current_period_end ?? null };
}
