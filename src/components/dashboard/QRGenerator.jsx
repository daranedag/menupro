'use client';
import { useState, useId } from 'react';
import { QRCodeCanvas } from 'qrcode.react';
import { Button, Modal } from '../ui';
import { QrCode, Copy, Download } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useMenuLink } from './useMenuLink';

export default function QRGenerator({ menuId, menuName, general = false, published = false }) {
  const [showQR, setShowQR] = useState(false);
  
  // URL del menú público
  const { url, origin, isPublished: individualPublished } = useMenuLink(menuId); const { user } = useAuth(); const qrId = useId(); const [notice,setNotice] = useState(""); const menuUrl = general && origin && user?.activeRestaurantSlug ? origin + "/menu/" + encodeURIComponent(user.activeRestaurantSlug) : url; const isPublished = general ? published : individualPublished;

  const downloadQR = () => {
    const canvas = document.getElementById(qrId);
    if (canvas) {
      const url = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.download = `${menuName.replace(/\s+/g, '_')}_QR.png`;
      link.href = url;
      link.click();
    }
  };

  const copyLink = async () => { try { await navigator.clipboard.writeText(menuUrl); setNotice("Enlace copiado."); } catch { setNotice("No se pudo copiar. Selecciona el enlace manualmente."); } };

  return (
    <>
      <Button variant="outline" disabled={!menuUrl} onClick={() => setShowQR(true)}>
        <QrCode size={18} className="inline mr-2" />
        {general ? "QR general" : "QR del catálogo"}
      </Button>

      <Modal
        isOpen={showQR}
        onClose={() => setShowQR(false)}
        title={general ? "QR general del establecimiento" : "QR del catálogo"}
      >
        <div className="text-center">
          {!isPublished && <p role="status" className="mb-4 rounded-lg bg-amber-50 p-3 text-amber-800">Publica y activa al menos un catálogo para que tus clientes puedan acceder.</p>}
          <p className="text-muted mb-6">
            {general ? "Escanea para elegir entre los catálogos publicados." : "Escanea para acceder al catálogo."}
          </p>
          
          <div className="flex justify-center mb-6">
            <div className="p-4 bg-white border-4 border-gray-200 rounded-lg">
              <QRCodeCanvas
                style={{ maxWidth: '100%', height: 'auto' }}
                id={qrId}
                value={menuUrl}
                size={256}
                level="H"
                includeMargin={true}
              />
            </div>
          </div>

          <div className="mb-6">{notice&&<p role="status" className="text-sm text-muted">{notice}</p>}
            <label htmlFor={qrId+"-link"} className="mb-2 block text-sm text-muted">Enlace público</label>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                id={qrId+"-link"}
                value={menuUrl}
                readOnly
                className="min-w-0 flex-1 px-3 py-2 border rounded-lg text-sm bg-canvas"
              />
              <Button variant="outline" size="sm" onClick={copyLink}>
                <Copy size={16} className="inline mr-1" />
                Copiar
              </Button>
            </div>
          </div>

          <div className="flex flex-wrap gap-3 justify-center">
            <Button variant="primary" onClick={downloadQR}>
              <Download size={18} className="inline mr-2" />
              Descargar QR
            </Button>
            <Button variant="outline" onClick={() => setShowQR(false)}>
              Cerrar
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
}
