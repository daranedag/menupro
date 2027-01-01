'use client';
import { useState } from 'react';
import Link from 'next/link';
import DashboardLayout from '../layouts/DashboardLayout';
import { useMenu } from '../contexts/MenuContext';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { Card, Spinner, Input, Button, Badge } from '../components/ui';
import { BookOpen, FolderOpen, UtensilsCrossed, Plus, List, Eye } from 'lucide-react';
import TrialOnboarding from '@/components/business/TrialOnboarding';
import GuidedTour from '@/components/dashboard/GuidedTour';
import { establishmentUsage } from '@/lib/commercial.mjs';

function DashboardHome() {
  const { menus, isLoading, error } = useMenu();
  const { user, createRestaurant } = useAuth();
  const { theme } = useTheme();
  const isDark = theme.mode === 'dark';
  const [businessType, setBusinessType] = useState('gastronomy'); const [noPhysical, setNoPhysical] = useState(false);
  const [restaurantName, setRestaurantName] = useState('');
  const [restaurantSlug, setRestaurantSlug] = useState('');
  const [restaurantError, setRestaurantError] = useState('');
  const [restaurantSuccess, setRestaurantSuccess] = useState('');
  const [isCreatingRestaurant, setIsCreatingRestaurant] = useState(false);

  const totalDishes = menus.reduce((acc, menu) => 
    acc + (menu.sections?.reduce((sum, section) => 
      sum + (section.items?.length || 0), 0) || 0), 0
  );

  const totalSections = menus.reduce((acc, menu) => 
    acc + (menu.sections?.length || 0), 0
  );

  const { active: restaurantsCount, limit: maxRestaurants } = establishmentUsage(user?.subscription, user?.restaurants);
  const hasRestaurantsLimit = maxRestaurants !== null && maxRestaurants !== undefined;
  const canCreateRestaurant =
    ['owner', 'manager'].includes(user?.businessRole) && user?.subscription?.has_access && (!hasRestaurantsLimit || restaurantsCount < Number(maxRestaurants));

  const handleCreateRestaurant = async (event) => {
    event.preventDefault();
    setRestaurantError('');
    setRestaurantSuccess('');

    if (!restaurantName.trim()) {
      setRestaurantError('Ingresa el nombre del establecimiento');
      return;
    }

    if (!canCreateRestaurant) {
      setRestaurantError(user?.subscription?.has_access ? 'Has alcanzado el límite de establecimientos de tu plan.' : 'Reactiva tu acceso para crear establecimientos.');
      return;
    }

    setIsCreatingRestaurant(true);

    try {
      const created = await createRestaurant({ name: restaurantName, slug: restaurantSlug, business_type: businessType, no_physical_location: noPhysical });
      setRestaurantSuccess(`Establecimiento "${created?.name || restaurantName}" creado y seleccionado.`);
      setRestaurantName('');
      setRestaurantSlug('');
    } catch (err) {
      setRestaurantError(err?.message || 'No se pudo crear el establecimiento');
    } finally {
      setIsCreatingRestaurant(false);
    }
  };

  if (user?.subscription && !user.subscription.has_access && ['unstarted', 'review'].includes(user.subscription.effective_status)) {
    return <DashboardLayout><TrialOnboarding key={user.businessId} /></DashboardLayout>;
  }
  return (
    <DashboardLayout>
      <div>
        <div className="dashboard-heading mb-6"><div>
          <h2 className={`text-3xl font-bold ${
            isDark ? 'text-white' : 'text-ink'
          }`}>
            Tu negocio, al día.
          </h2>
          <p className="text-muted mt-1">Organiza tus ofertas y comparte tus catálogos con tus clientes.</p>
        </div>{user?.canEdit ? <Link href="/app/dashboard/menus/new" className="ui-button inline-flex items-center gap-2 bg-action px-5 py-3 text-white"><Plus size={18} aria-hidden="true" />Nuevo catálogo</Link> : <Link href="/app/dashboard/billing" className="text-brand text-sm font-semibold underline">Revisar acceso y cupos</Link>}</div>

        {isLoading && (
          <Card>
            <div className="py-8 text-center text-sm">
              <Spinner label="Cargando cartas…" />
            </div>
          </Card>
        )}

        {error && !isLoading && (
          <Card>
            <div className="py-4 px-4 text-sm text-red-600">
              {error}
            </div>
          </Card>
        )}

        <GuidedTour scope="home" ready={!isLoading && !error} />
        <div data-tour="tour-welcome" className="dashboard-summary">
          <div><span><BookOpen size={18} />Catálogos creados</span><strong>{menus.length}</strong></div>
          <div><span><FolderOpen size={18} />Secciones</span><strong>{totalSections}</strong></div>
          <div><span><UtensilsCrossed size={18} />Ítems publicados y borradores</span><strong>{totalDishes}</strong></div>
        </div>

        {user?.canEdit && <div className="mb-6 grid gap-3 sm:grid-cols-2" aria-label="Primeros pasos">
          <Link data-tour="tour-menu" href={menus[0] ? `/app/dashboard/menus/${menus[0].id}` : '/app/dashboard/menus/new'} className="rounded-xl border border-line bg-surface p-4 text-brand font-semibold">{menus[0] ? 'Editar mi catálogo' : 'Crear mi primer catálogo'}<span className="mt-1 block text-sm font-normal text-muted">Organiza secciones, ítems y precios.</span></Link>
          <Link data-tour="tour-appearance" href="/app/dashboard/settings" className="rounded-xl border border-line bg-surface p-4 text-brand font-semibold">Personalizar apariencia<span className="mt-1 block text-sm font-normal text-muted">Elige colores y tipografía.</span></Link>
          <Link data-tour="tour-publish" href="/app/dashboard/menus" className="rounded-xl border border-line bg-surface p-4 text-brand font-semibold">Publicar mi catálogo<span className="mt-1 block text-sm font-normal text-muted">Revisa y publica desde Mis catálogos.</span></Link>
          <Link data-tour="tour-subscription" href="/app/dashboard/billing" className="rounded-xl border border-line bg-surface p-4 text-brand font-semibold">Consultar mi suscripción<span className="mt-1 block text-sm font-normal text-muted">Revisa tu acceso y las opciones para continuar.</span></Link>
        </div>}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card title="Tu próximo paso" subtitle="Lo esencial para poner tu catálogo en marcha">
            <div className="dashboard-actions">
              <Link href="/app/dashboard/menus/new"><Plus size={20} />Crear un nuevo catálogo</Link>
              <Link href="/app/dashboard/menus"><List size={20} />Gestionar mis catálogos</Link>
              {user?.activeRestaurantSlug && menus.find(menu => menu.isPublished)?.slug ? <a href={`/menu/${user.activeRestaurantSlug}/${menus.find(menu => menu.isPublished).slug}`} target="_blank" rel="noopener noreferrer"><Eye size={20} />Ver mi catálogo publicado</a> : <p className="px-3 py-2 text-xs text-muted">Publica un catálogo para compartirlo con tus clientes.</p>}
            </div>
          </Card>

          <Card title="Tus últimos catálogos">
            {menus.length > 0 ? (
              <div className="space-y-3">
                {menus.slice(0, 5).map((menu) => (
                  <a
                    key={menu.id}
                    href={`/app/dashboard/menus/${menu.id}`}
                    className={`flex items-center justify-between py-3 border-b transition-colors rounded px-2 ${
                      isDark ? 'border-line hover:bg-elevated' : 'border-line hover:bg-canvas'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-2xl">{menu.icon}</span>
                      <span className={`font-medium ${isDark ? 'text-muted' : 'text-ink'}`}>{menu.name}</span>
                    </div>
                    <span className={`text-sm ${isDark ? 'text-muted' : 'text-muted'}`}>
                      {menu.sections?.length || 0} secciones
                    </span>
                  </a>
                ))}
              </div>
            ) : (
              <div className="dashboard-empty"><BookOpen size={34} strokeWidth={1.3} /><h3 className="text-lg">Aquí empieza tu próximo catálogo</h3><p>Agrega tus ítems y ten todo listo para publicar.</p>{user?.canEdit && <Link href="/app/dashboard/menus/new" className="text-brand text-sm font-semibold underline underline-offset-4">Crear mi primer catálogo</Link>}</div>
            )}
          </Card>
        </div>

        {['owner', 'manager'].includes(user?.businessRole) && (
          <div id="establecimientos" className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-6">
            <Card title="Negocios" subtitle="Gestiona tus ubicaciones">
              <div className="space-y-4">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div>
                    <p className={isDark ? 'text-muted font-semibold' : 'text-ink font-semibold'}>
                      Plan {user?.subscriptionTier || 'actual'}
                    </p>
                    <p className={isDark ? 'text-muted text-sm' : 'text-muted text-sm'}>
                      Negocios: {restaurantsCount}{hasRestaurantsLimit ? ` / ${maxRestaurants}` : ' sin límite'}
                    </p>
                  </div>
                  <Badge variant={canCreateRestaurant ? 'success' : 'danger'}>
                    {canCreateRestaurant ? 'Espacio disponible' : user?.subscription?.has_access ? 'Límite alcanzado' : 'Acceso no vigente'}
                  </Badge>
                </div>

                {restaurantError && (
                  <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
                    {restaurantError}
                  </div>
                )}

                {restaurantSuccess && (
                  <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-700">
                    {restaurantSuccess}
                  </div>
                )}

                <form onSubmit={handleCreateRestaurant} className="space-y-3"><label className="block text-sm font-medium text-ink">Rubro<select value={businessType} onChange={e=>setBusinessType(e.target.value)} className="ui-input mt-2 w-full border border-line bg-surface p-3 text-ink"><option value="gastronomy">Gastronomía</option><option value="products">Productos</option><option value="services">Servicios</option><option value="mixed">Mixto</option><option value="other">Otro</option></select></label><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={noPhysical} onChange={e=>setNoPhysical(e.target.checked)}/>Sin dirección física</label>
                  <Input
                    label="Nombre del negocio"
                    name="restaurantName"
                    placeholder="Ej. Casa Bonita"
                    value={restaurantName}
                    onChange={(e) => setRestaurantName(e.target.value)}
                    required
                  />

                  <Input
                    label="Enlace de tu negocio (opcional)"
                    name="restaurantSlug"
                    placeholder="ej: casa-bonita"
                    value={restaurantSlug}
                    onChange={(e) => setRestaurantSlug(e.target.value)}
                    helperText="El nombre que aparecerá en el enlace de tu establecimiento"
                  />

                  <Button
                    type="submit"
                    variant="primary"
                    size="lg"
                    disabled={!canCreateRestaurant || isCreatingRestaurant}
                    fullWidth
                  >
                    {isCreatingRestaurant ? 'Creando...' : 'Crear negocio'}
                  </Button>
                </form>
              </div>
            </Card>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}

export default DashboardHome;
