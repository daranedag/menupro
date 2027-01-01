import { redirect } from 'next/navigation';
import { validBusinessType } from '@/lib/marketing.mjs';
export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ rubro?: string | string[] }> }) {
  const { rubro } = await searchParams;
  const type = validBusinessType(rubro);
  redirect('/app/login?register=true'+(type?'&rubro='+type:''));
}
