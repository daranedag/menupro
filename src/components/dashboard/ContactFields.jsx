'use client';
import { Input } from '@/components/ui';

export default function ContactFields({ value, onChange, parent = 'el negocio', id = 'contact', disabled = false }) {
  const change = (key, next) => onChange({ ...value, [key]: next });
  return <fieldset disabled={disabled} className="space-y-3 rounded-xl border border-line p-4">
    <legend className="px-2 font-semibold text-ink">Acciones de contacto</legend>
    <label className="block text-sm font-medium text-ink" htmlFor={id + '-mode'}>Configuración</label>
    <select id={id + '-mode'} value={value.mode} onChange={e => change('mode', e.target.value)} className="ui-input w-full border border-line bg-surface p-3 text-ink">
      <option value="inherit">Heredar de {parent}</option><option value="custom">Personalizar</option><option value="disabled">Desactivar contacto</option>
    </select>
    {value.mode === 'inherit' && <p className="text-sm text-muted">Los cambios en {parent} se aplicarán automáticamente.</p>}
    {value.mode === 'custom' && <>
      <Input label="WhatsApp (con código de país)" id={id+'-phone'} type="tel" pattern="\+[1-9][0-9]{6,14}" value={value.phone || ''} onChange={e => change('phone',e.target.value)} placeholder="+56912345678" />
      <Input label="Enlace externo (HTTPS)" id={id+'-url'} type="url" pattern="https://.+" value={value.url || ''} onChange={e => change('url',e.target.value)} placeholder="https://…" helperText="Por ejemplo, una tienda o agenda de reservas. Configura al menos un teléfono o enlace." />
      <Input label="Texto del botón externo (opcional)" id={id+'-label'} value={value.label || ''} onChange={e => change('label',e.target.value)} maxLength={100} placeholder="Reservar hora" />
    </>}
  </fieldset>;
}
