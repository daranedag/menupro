from pathlib import Path

from reportlab.pdfgen import canvas
from reportlab.lib.colors import HexColor, white
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.platypus import Paragraph
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from pypdf import PdfReader


ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'output/pdf/menupro-presentacion-ejecutiva.pdf'
OUT.parent.mkdir(parents=True, exist_ok=True)
W, H = A4
M = 43
CW = W - M * 2
GREEN = HexColor('#234D3C')
INK = HexColor('#20382E')
MUTED = HexColor('#52655A')
PALE = HexColor('#EFF5F0')
LINE = HexColor('#D7E3D8')
GOLD = HexColor('#F2D675')

FONTS = Path('C:/Windows/Fonts')
pdfmetrics.registerFont(TTFont('MenuBody', str(FONTS / 'segoeui.ttf')))
pdfmetrics.registerFont(TTFont('MenuBold', str(FONTS / 'segoeuib.ttf')))
pdfmetrics.registerFontFamily('MenuBody', normal='MenuBody', bold='MenuBold')

c = canvas.Canvas(str(OUT), pagesize=A4, pageCompression=1)
c.setTitle('MenuPro | Presentación ejecutiva')
c.setAuthor('MenuPro')
c.setSubject('Carta digital para negocios gastronómicos de Chile')
c.setKeywords('MenuPro, carta digital, restaurantes, QR, presentación ejecutiva')
c.setViewerPreference('DisplayDocTitle', 'true')


def label(text, x, top, size=11, color=INK, bold=False):
    c.setFillColor(color)
    c.setFont('MenuBold' if bold else 'MenuBody', size)
    c.drawString(x, H - top - size, text)


def para(text, x, top, width, size=11.6, leading=16.8, color=INK):
    p = Paragraph(text, ParagraphStyle('body', fontName='MenuBody', fontSize=size,
        leading=leading, textColor=color))
    _, ph = p.wrap(width, H)
    p.drawOn(c, x, H - top - ph)
    return top + ph


def rule(top, x=M, width=CW):
    c.setStrokeColor(LINE)
    c.setLineWidth(.7)
    c.line(x, H - top, x + width, H - top)


def cutlery(x, top):
    c.setStrokeColor(white)
    c.setLineWidth(1.5)
    c.setLineCap(1)
    # Simple crossed cutlery, matching the product's brand motif.
    c.line(x + 11, H - top - 25, x + 24, H - top - 12)
    c.line(x + 11, H - top - 12, x + 25, H - top - 26)
    c.line(x + 10, H - top - 11, x + 10, H - top - 16)
    c.line(x + 13, H - top - 10, x + 13, H - top - 14)
    c.line(x + 24, H - top - 11, x + 27, H - top - 14)


c.setFillColor(white)
c.rect(0, 0, W, H, fill=1, stroke=0)
c.setFillColor(GREEN)
c.roundRect(M, H - 73, 37, 37, 10, fill=1, stroke=0)
cutlery(M, 36)
label('MenuPro', M + 49, 37, 25, GREEN, True)
label('PRESENTACIÓN EJECUTIVA', 374, 48, 9, MUTED, True)

label('HECHO EN CHILE PARA TU LOCAL', M, 106, 9.6, GREEN, True)
label('Tu carta al día.', M - 1, 126, 34, INK, True)
label('El mismo QR.', M - 1, 167, 34, INK, True)
c.setFillColor(GOLD)
c.roundRect(M, H - 220, 47, 5, 2.5, fill=1, stroke=0)

intro_bottom = para(
    'MenuPro permite a restaurantes, cafeterías, bares y foodtrucks '
    'mantener su carta actualizada y compartirla desde un QR estable. '
    'Menos reimpresiones y más control sobre lo que ve cada cliente.',
    M, 239, CW, 12.2, 18)
assert intro_bottom < 301

rule(315)
label('LO ESENCIAL PARA GESTIONAR TU CARTA', M, 332, 9.6, GREEN, True)

GAP = 29
COL = (CW - GAP) / 2
features = [
    ('Platos y precios al día',
     'Edita precios, agrega platos y oculta lo que se agotó desde un solo panel.', M, 359),
    ('Un QR estable',
     'Tus clientes ven la carta actualizada en el celular, sin instalar aplicaciones.', M + COL + GAP, 359),
    ('El estilo de tu negocio',
     'Personaliza colores, tipografía y fotos. Organiza tus cartas por secciones.', M, 449),
    ('Digital y también en PDF',
     'Comparte tu carta por enlace o QR y descarga una versión para imprimir.', M + COL + GAP, 449),
]
for title, body, x, top in features:
    label(title, x, top, 12.8, INK, True)
    bottom = para(body, x, top + 24, COL)
    assert bottom < top + 79

c.setFillColor(PALE)
c.roundRect(M, H - 620, CW, 76, 12, fill=1, stroke=0)
label('EMPEZAR ES SIMPLE', M + 17, 555, 9.2, GREEN, True)
step_width = (CW - 34) / 3
for i, (title, detail) in enumerate([
    ('1. Crea', 'Tu cuenta y tu carta'),
    ('2. Personaliza', 'Platos, precios y estilo'),
    ('3. Comparte', 'Publica y muestra tu QR'),
]):
    x = M + 17 + i * step_width
    label(title, x, 575, 12, GREEN, True)
    label(detail, x, 595, 10.1, MUTED)

c.setFillColor(GREEN)
c.roundRect(M, H - 772, CW, 132, 13, fill=1, stroke=0)
label('PLAN LOCAL', M + 20, 655, 9.3, GOLD, True)
label('$9.990', M + 18, 674, 29, white, True)
label('brutos / mes · 1 restaurante', M + 20, 714, 10.4, white)
c.setStrokeColor(HexColor('#6B897A'))
c.line(310, H - 658, 310, H - 732)
label('15 días gratis', 330, 668, 20, white, True)
para('Prueba con tu propia carta.<br/>Sin tarjeta.', 330, 700, 190, 11, 16, white)
label('Cartas y platos ilimitados. Sin cobros por escaneos ni modificaciones.',
      M + 20, 747, 10.2, white)

label('menupro.cl', M, 793, 11, GREEN, True)
c.linkURL('https://www.menupro.cl', (M, H - 811, M + 80, H - 790), relative=0)
label('WhatsApp  +56 9 6760 3803', 207, 794, 10.2, GREEN)
c.linkURL('https://wa.me/56967603803', (205, H - 812, 384, H - 791), relative=0)
label('Noviembre 2026', 470, 796, 8.5, MUTED)
c.showPage()
c.save()

pdf = PdfReader(OUT)
assert len(pdf.pages) == 1, 'The presentation must have exactly one page.'
text = pdf.pages[0].extract_text()
for expected in ['MenuPro', 'Tu carta al día.', '$9.990', '15 días gratis', '6760 3803']:
    assert expected in text, f'Missing visible text: {expected}'
print(f'PDF created and checked: {OUT} | 1 A4 page | {OUT.stat().st_size:,} bytes')
