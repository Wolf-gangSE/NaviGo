export const dist = (a, b) => {
  const r = Math.PI / 180, x = (b[1] - a[1]) * r * Math.cos((a[0] + b[0]) * r / 2), y = (b[0] - a[0]) * r;
  return Math.hypot(x, y) * 6371000;
};
export const fmt = m => m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1).replace('.', ',')} km`;
export const mins = s => s < 3600 ? `${Math.max(1, Math.round(s / 60))} min` : `${Math.floor(s / 3600)} h ${Math.round(s % 3600 / 60)} min`;

export function prepare(r) {
  const pts = r.geometry.coordinates.map(c => [c[1], c[0]]);
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + dist(pts[i - 1], pts[i]));
  let at = 0;
  const steps = r.legs[0].steps.map(s => { const x = { ...s, at }; at += s.distance; return x; });
  return { pts, cum, steps, distance: r.distance, duration: r.duration };
}
// distância até a rota (gap) e quanto dela já foi percorrido (along)
export function progress(r, p) {
  const k = Math.cos(p[0] * Math.PI / 180);
  let gap = Infinity, along = 0, seg = 0, snap = p;
  for (let i = 0; i < r.pts.length - 1; i++) {
    const a = r.pts[i], b = r.pts[i + 1];
    const dx = (b[1] - a[1]) * k, dy = b[0] - a[0];
    const t = Math.max(0, Math.min(1, (((p[1] - a[1]) * k) * dx + (p[0] - a[0]) * dy) / (dx * dx + dy * dy || 1)));
    const d = dist(p, [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
    if (d < gap) { gap = d; seg = i; snap = [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]; along = r.cum[i] + t * (r.cum[i + 1] - r.cum[i]); }
  }
  return { gap, rest: [snap, ...r.pts.slice(seg + 1)], along: along * r.distance / (r.cum[r.cum.length - 1] || 1) };
}
export function text(s) {
  const { type, modifier, exit } = s.maneuver;
  if (type === 'arrive') return 'Chegada ao destino';
  if (type === 'roundabout' || type === 'rotary') return `Na rotatória, pegue a ${exit || 1}ª saída`;
  const d = { left: 'Vire à esquerda', right: 'Vire à direita', 'slight left': 'Mantenha-se à esquerda', 'slight right': 'Mantenha-se à direita', 'sharp left': 'Curva fechada à esquerda', 'sharp right': 'Curva fechada à direita', uturn: 'Faça o retorno', straight: 'Siga em frente' }[modifier] || 'Siga';
  return s.name ? `${d}, ${s.name}` : d;
}
async function get(url) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), 12000);
  try {
    const r = await fetch(url, { signal: c.signal, headers: { 'User-Agent': 'NaviGo/1.0 (app de teste)', 'Accept-Language': 'pt-BR' } });
    if (!r.ok) throw new Error(`Servidor respondeu ${r.status}`);
    return await r.json();
  } finally { clearTimeout(t); }
}
// Photon aceita busca enquanto se digita; o Nominatim público não permite esse uso
export async function search(q, p) {
  const j = await get(`https://photon.komoot.io/api/?limit=8&q=${encodeURIComponent(q)}` + (p ? `&lat=${p[0]}&lon=${p[1]}` : ''));
  return j.features.map(({ properties: x, geometry: g }, i) => ({
    place_id: `${x.osm_type}${x.osm_id}-${i}`, lon: g.coordinates[0], lat: g.coordinates[1],
    display_name: [...new Set([x.name, [x.street, x.housenumber].filter(Boolean).join(', '), x.district, x.city, x.state].filter(Boolean))].join(' · '),
  }));
}
// radares e lombadas já mapeados no OpenStreetMap, num raio de 15 km
export async function fixed(p) {
  const around = `(around:15000,${p[0]},${p[1]})`;
  const ql = `[out:json][timeout:10];(node${around}[highway=speed_camera];node${around}[traffic_calming~"^(bump|hump|table)$"];);out 500;`;
  const j = await get(`https://overpass-api.de/api/interpreter?data=${encodeURIComponent(ql)}`);
  return j.elements.map(e => ({ id: `osm${e.id}`, tipo: e.tags.highway === 'speed_camera' ? 'radar' : 'lombada', lat: e.lat, lon: e.lon }));
}
export async function routes(a, b) {
  const j = await get(`https://router.project-osrm.org/route/v1/driving/${a[1]},${a[0]};${b[1]},${b[0]}?overview=full&geometries=geojson&steps=true&alternatives=true`);
  if (j.code !== 'Ok') throw new Error('Nenhuma rota encontrada');
  return j.routes.map(prepare);
}
