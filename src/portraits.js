// Retratos de los personajes de las misiones, dibujados con SVG en el estilo de la portada: atardecer
// morado y naranja con rayos y trama de puntos, contornos gruesos y colores planos. Son personajes
// inventados para el juego. El protagonista usa su retrato recortado de la portada (public/personajes/tu.webp).

const INK = '#1b0f24';
const SW = 3.5;

// fondo de viñeta: degradado de atardecer, rayos y trama de puntos
function backdrop(id, top, bottom) {
  let rays = '';
  for (let i = 0; i < 12; i++) {
    const a0 = (i / 12) * Math.PI * 2, a1 = a0 + Math.PI / 24;
    rays += `<path d="M100 150 L${100 + Math.cos(a0) * 300} ${150 + Math.sin(a0) * 300} L${100 + Math.cos(a1) * 300} ${150 + Math.sin(a1) * 300} Z" fill="#ffffff" opacity=".07"/>`;
  }
  return `<defs>
    <linearGradient id="bg${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient>
    <pattern id="dots${id}" width="7" height="7" patternUnits="userSpaceOnUse"><circle cx="3.5" cy="3.5" r="1.15" fill="#1b0f24" opacity=".28"/></pattern>
  </defs>
  <rect width="200" height="260" fill="url(#bg${id})"/>${rays}<rect width="200" height="260" fill="url(#dots${id})"/>`;
}

const shade = (hex, k) => {
  const n = parseInt(hex.slice(1), 16);
  const f = (c) => Math.max(0, Math.min(255, Math.round(c * k)));
  return '#' + [f(n >> 16), f((n >> 8) & 255), f(n & 255)].map((c) => c.toString(16).padStart(2, '0')).join('');
};

// cara: ojos, cejas, nariz y boca según el gesto
function face(p) {
  const brow = p.mood === 'worried' ? ['M70 104 Q80 97 91 101', 'M109 101 Q120 97 130 104'] : p.mood === 'serious' ? ['M69 101 L91 103', 'M109 103 L131 101'] : ['M69 102 Q80 95 91 100', 'M109 100 Q120 95 131 102'];
  let mouth;
  if (p.mood === 'smile') mouth = `<path d="M84 150 Q100 164 116 150 Q100 156 84 150 Z" fill="#7a2230" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/><path d="M88 151.5 Q100 156 112 151.5" stroke="#ffffff" stroke-width="3" fill="none"/>`;
  else if (p.mood === 'grin') mouth = `<path d="M82 147 Q100 170 118 147 Z" fill="#7a2230" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/><path d="M85 148.5 L115 148.5 L113 153 L87 153 Z" fill="#ffffff"/>`;
  else if (p.mood === 'worried') mouth = `<path d="M88 155 Q100 147 112 155" stroke="${INK}" stroke-width="3" fill="none" stroke-linecap="round"/>`;
  else mouth = `<path d="M87 152 L113 152" stroke="${INK}" stroke-width="3" fill="none" stroke-linecap="round"/>`;
  const eye = (cx) => `<ellipse cx="${cx}" cy="113" rx="8.5" ry="5.6" fill="#fffaf0" stroke="${INK}" stroke-width="2.2"/><circle cx="${cx + 0.8}" cy="113.5" r="3.6" fill="#2a1a12"/><circle cx="${cx + 1.9}" cy="112.2" r="1.1" fill="#ffffff"/>`;
  return `${eye(81)}${eye(119)}
    <path d="${brow[0]}" stroke="${p.hairC === '#b9b4ae' ? '#7d766e' : INK}" stroke-width="4.2" fill="none" stroke-linecap="round"/>
    <path d="${brow[1]}" stroke="${p.hairC === '#b9b4ae' ? '#7d766e' : INK}" stroke-width="4.2" fill="none" stroke-linecap="round"/>
    <path d="M100 116 Q97 130 92 136 Q99 140 106 136" stroke="${shade(p.skin, 0.62)}" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
    <ellipse cx="73" cy="134" rx="7" ry="4" fill="#e0606a" opacity=".22"/><ellipse cx="127" cy="134" rx="7" ry="4" fill="#e0606a" opacity=".22"/>
    ${mouth}`;
}

// pelo detrás de la cabeza (lo largo) y encima (el corte o el gorro)
function hairBack(p) {
  const c = p.hairC;
  if (p.hair === 'long') return `<path d="M52 110 Q46 60 100 52 Q154 60 148 110 Q160 170 150 214 Q130 222 122 200 L78 200 Q70 222 50 214 Q40 170 52 110 Z" fill="${c}" stroke="${INK}" stroke-width="${SW}" stroke-linejoin="round"/>`;
  if (p.hair === 'curly') {
    let s = '';
    for (const [x, y, r] of [[56, 92, 17], [64, 70, 18], [84, 56, 18], [108, 52, 19], [130, 60, 18], [146, 80, 17], [150, 104, 15], [52, 116, 14], [148, 126, 13], [54, 136, 12]]) s += `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" stroke="${INK}" stroke-width="${SW}"/>`;
    return s;
  }
  if (p.hair === 'bun') return `<circle cx="100" cy="50" r="19" fill="${c}" stroke="${INK}" stroke-width="${SW}"/>`;
  return '';
}
function hairFront(p) {
  const c = p.hairC;
  switch (p.hair) {
    case 'bun': return `<path d="M56 112 Q52 66 100 62 Q148 66 144 112 Q138 86 118 80 Q100 92 80 82 Q62 88 56 112 Z" fill="${c}" stroke="${INK}" stroke-width="${SW}" stroke-linejoin="round"/><path d="M80 72 Q96 66 114 70" stroke="#ffffff" stroke-width="2" opacity=".45" fill="none"/>`;
    case 'long': return `<path d="M56 116 Q54 64 100 62 Q146 64 144 116 Q136 84 104 78 Q92 96 60 104 Z" fill="${c}" stroke="${INK}" stroke-width="${SW}" stroke-linejoin="round"/>`;
    case 'curly': {
      let s = '';
      for (const [x, y, r] of [[72, 76, 12], [90, 70, 12], [110, 70, 12], [128, 78, 12]]) s += `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" stroke="${INK}" stroke-width="3"/>`;
      return s;
    }
    case 'short': return `<path d="M57 108 Q54 66 100 63 Q146 66 143 108 Q140 86 124 80 Q100 76 76 80 Q60 86 57 108 Z" fill="${c}" stroke="${INK}" stroke-width="${SW}" stroke-linejoin="round"/><path d="M57 108 Q58 96 64 90" stroke="#8b8480" stroke-width="5" fill="none"/><path d="M143 108 Q142 96 136 90" stroke="#8b8480" stroke-width="5" fill="none"/>`;
    default: return '';
  }
}
// gorros y sombreros
function headwear(p) {
  if (p.hat === 'cap') return `<path d="M56 98 Q54 58 100 56 Q146 58 144 98 Q100 86 56 98 Z" fill="${p.hatC}" stroke="${INK}" stroke-width="${SW}" stroke-linejoin="round"/>
    <path d="M54 96 Q100 82 150 94 Q170 100 168 108 Q120 98 56 104 Z" fill="${shade(p.hatC, 0.75)}" stroke="${INK}" stroke-width="${SW}" stroke-linejoin="round"/>
    <circle cx="100" cy="58" r="4" fill="${shade(p.hatC, 0.75)}" stroke="${INK}" stroke-width="2"/>
    <text x="100" y="84" font-family="system-ui,sans-serif" font-weight="900" font-size="15" fill="#ffffff" text-anchor="middle">R</text>`;
  if (p.hat === 'straw') return `<ellipse cx="100" cy="86" rx="76" ry="14" fill="#e9d7a0" stroke="${INK}" stroke-width="${SW}"/>
    <path d="M62 86 Q60 46 100 44 Q140 46 138 86 Z" fill="#efe0ae" stroke="${INK}" stroke-width="${SW}" stroke-linejoin="round"/>
    <path d="M62 78 Q100 70 138 78 L138 86 Q100 78 62 86 Z" fill="#2a2320" stroke="${INK}" stroke-width="2"/>
    <path d="M72 58 L72 76 M86 50 L86 74 M100 47 L100 72 M114 50 L114 74 M128 58 L128 76" stroke="#c9b479" stroke-width="1.6"/>`;
  if (p.hat === 'police') return `<path d="M60 92 Q58 56 100 52 Q142 56 140 92 Z" fill="${p.hatC}" stroke="${INK}" stroke-width="${SW}" stroke-linejoin="round"/>
    <rect x="58" y="84" width="84" height="12" rx="3" fill="#1d2416" stroke="${INK}" stroke-width="2.6"/>
    <path d="M58 96 Q100 112 142 96 L146 102 Q100 120 54 102 Z" fill="#141a0f" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>
    <path d="M100 62 L106 70 L100 78 L94 70 Z" fill="#f2c14e" stroke="${INK}" stroke-width="2"/>`;
  return '';
}
// ropa: hombros, cuello de la camisa y detalles de cada uno
function clothes(p) {
  const c = p.shirt;
  let s = `<path d="M6 262 Q12 204 60 194 Q100 186 140 194 Q188 204 194 262 Z" fill="${c}" stroke="${INK}" stroke-width="${SW}" stroke-linejoin="round"/>`;
  switch (p.wear) {
    case 'apron':
      s += `<path d="M66 262 L70 214 Q100 222 130 214 L134 262 Z" fill="#f5efe0" stroke="${INK}" stroke-width="3"/>
        <path d="M74 214 L70 196 M126 214 L130 196" stroke="#f5efe0" stroke-width="7"/><path d="M74 214 L70 196 M126 214 L130 196" stroke="${INK}" stroke-width="1.6" opacity=".5"/>
        <rect x="88" y="232" width="24" height="16" rx="2" fill="#efe4cc" stroke="${INK}" stroke-width="2"/>
        <text x="100" y="230" font-family="system-ui,sans-serif" font-weight="900" font-size="8.5" fill="#c1272d" text-anchor="middle">VÍVERES FANNY</text>`;
      break;
    case 'floral':
      for (const [x, y] of [[30, 236], [58, 214], [150, 218], [172, 240], [118, 246], [80, 250], [40, 256], [160, 256]]) s += `<circle cx="${x}" cy="${y}" r="5.5" fill="#ffd166" stroke="${INK}" stroke-width="1.5"/><circle cx="${x}" cy="${y}" r="2" fill="#e85d75"/>`;
      s += `<path d="M78 194 Q100 214 122 194" fill="none" stroke="${INK}" stroke-width="3"/>`;
      break;
    case 'vest':
      s += `<path d="M44 262 Q46 214 70 200 L88 262 Z M156 262 Q154 214 130 200 L112 262 Z" fill="#f2b705" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
        <path d="M50 236 L84 240 M150 236 L116 240" stroke="#e9eef2" stroke-width="6"/>
        <path d="M84 196 L100 214 L116 196" fill="none" stroke="${INK}" stroke-width="3"/>`;
      break;
    case 'stripes':
      for (let x = 22; x < 190; x += 22) s += `<path d="M${x} 262 L${x + 4} 202" stroke="#ffffff" stroke-width="7" opacity=".85"/>`;
      s += `<path d="M80 192 L100 214 L120 192 L112 188 L100 200 L88 188 Z" fill="#ffffff" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>`;
      break;
    case 'press':
      s += `<path d="M40 262 Q42 214 72 200 L90 262 Z M160 262 Q158 214 128 200 L110 262 Z" fill="#2d3e50" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
        <rect x="124" y="226" width="34" height="13" rx="2" fill="#ffffff" stroke="${INK}" stroke-width="1.6"/>
        <text x="141" y="236" font-family="system-ui,sans-serif" font-weight="900" font-size="8.6" fill="#2d3e50" text-anchor="middle">PRENSA</text>
        <path d="M58 196 Q56 216 72 220 Q100 228 128 220 Q144 216 142 196" fill="none" stroke="#222" stroke-width="7" stroke-linecap="round"/>
        <rect x="50" y="186" width="16" height="22" rx="6" fill="#333" stroke="${INK}" stroke-width="2.4"/><rect x="134" y="186" width="16" height="22" rx="6" fill="#333" stroke="${INK}" stroke-width="2.4"/>`;
      break;
    case 'uniform':
      s += `<path d="M82 192 L100 218 L118 192" fill="#d9d2b8" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
        <path d="M100 218 L100 262" stroke="${INK}" stroke-width="2.4"/>
        <rect x="38" y="214" width="26" height="9" rx="2" fill="#1d2416"/>
        <path d="M136 222 L148 216 L160 222 L156 238 L148 244 L140 238 Z" fill="#f2c14e" stroke="${INK}" stroke-width="2"/>
        <rect x="36" y="230" width="34" height="9" rx="2" fill="#ffffff" stroke="${INK}" stroke-width="1.4"/>
        <text x="53" y="237.4" font-family="system-ui,sans-serif" font-weight="900" font-size="7" fill="#1d2416" text-anchor="middle">VERA</text>`;
      break;
  }
  return s;
}
function extras(p) {
  let s = '';
  if (p.glasses) s += `<g fill="none" stroke="${INK}" stroke-width="2.8"><rect x="68" y="104" width="27" height="19" rx="7"/><rect x="105" y="104" width="27" height="19" rx="7"/><path d="M95 112 L105 112 M68 110 L58 106 M132 110 L142 106"/></g>`;
  if (p.mustache) s += `<path d="M82 145 Q92 137 100 142 Q108 137 118 145 Q110 150 100 146 Q90 150 82 145 Z" fill="${p.mustache}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>`;
  if (p.earrings) s += `<circle cx="54" cy="138" r="5.2" fill="none" stroke="#f2c14e" stroke-width="2.6"/><circle cx="146" cy="138" r="5.2" fill="none" stroke="#f2c14e" stroke-width="2.6"/>`;
  return s;
}

export function portraitSVG(id, p) {
  const sk = p.skin;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 260" preserveAspectRatio="xMidYMax slice" role="img" aria-label="${p.alt || ''}">
  ${backdrop(id, p.bgTop || '#3b1556', p.bgBottom || '#ef7a4f')}
  ${hairBack(p)}
  <path d="M84 162 L84 196 Q100 206 116 196 L116 162 Z" fill="${shade(sk, 0.82)}" stroke="${INK}" stroke-width="${SW}" stroke-linejoin="round"/>
  ${clothes(p)}
  <ellipse cx="54" cy="122" rx="8" ry="12" fill="${sk}" stroke="${INK}" stroke-width="${SW}"/>
  <ellipse cx="146" cy="122" rx="8" ry="12" fill="${sk}" stroke="${INK}" stroke-width="${SW}"/>
  <path d="M56 108 Q54 70 100 68 Q146 70 144 108 Q146 150 122 168 Q100 180 78 168 Q54 150 56 108 Z" fill="${sk}" stroke="${INK}" stroke-width="${SW}" stroke-linejoin="round"/>
  <path d="M62 130 Q66 160 86 172" stroke="${shade(sk, 0.78)}" stroke-width="6" fill="none" opacity=".55"/>
  ${hairFront(p)}
  ${face(p)}
  ${extras(p)}
  ${headwear(p)}
  ${p.wrinkles ? `<path d="M66 124 Q70 128 68 134 M134 124 Q130 128 132 134" stroke="${shade(sk, 0.62)}" stroke-width="1.8" fill="none"/>` : ''}
</svg>`;
}

// URL de datos para usar el SVG en un <img>
export const portraitURL = (id, p) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(portraitSVG(id, p));
