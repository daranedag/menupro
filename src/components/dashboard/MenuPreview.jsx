'use client';
import PublicMenuView from '../PublicMenuView';
import { useTheme } from '@/contexts/ThemeContext';
import { useAuth } from '@/contexts/AuthContext';

export default function MenuPreview({menu}){
  const {menuTheme}=useTheme();
  const {user}=useAuth();
  const active=user?.restaurants?.find(r=>r.id===user.activeRestaurantId);
  const restaurant={...active,name:active?.name||user?.activeRestaurantName||'Tu negocio',theme:menuTheme};
  return <PublicMenuView key={menu.id} restaurant={restaurant} menu={menu} preview/>;
}
