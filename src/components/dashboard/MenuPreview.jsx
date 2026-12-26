'use client';
import PublicMenuView from '../PublicMenuView';
import CatalogPreview, { usesCatalogPreview } from './CatalogPreview';
import { useTheme } from '@/contexts/ThemeContext';
import { useAuth } from '@/contexts/AuthContext';

export default function MenuPreview({ menu }) {
  const { menuTheme } = useTheme();
  const { user } = useAuth();
  const restaurant = { name: user?.activeRestaurantName || user?.restaurantName || 'Tu negocio', theme: menuTheme, contact: user?.restaurants?.find(r=>r.id===user.activeRestaurantId)?.contact };
  if (usesCatalogPreview(menu, restaurant)) return <CatalogPreview restaurant={restaurant} menu={menu} />;
  return <PublicMenuView restaurant={restaurant} menu={menu} />;
}
