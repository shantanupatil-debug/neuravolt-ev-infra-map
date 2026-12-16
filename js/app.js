{
'use strict';
const D = window.NVD;
const CFG0 = JSON.parse(JSON.stringify(D.config));
let C = JSON.parse(JSON.stringify(D.config));
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ok = (v) => v != null && isFinite(v);
const nf = (v, d = 0) => (ok(v) ? Number(v).toLocaleString('en-IN', { maximumFractionDigits: d, minimumFractionDigits: d }) : '—');
const pc = (v, d = 0) => (ok(v) ? (v * 100).toFixed(d) + '%' : '—');
const sum = (a, f) => a.reduce((s, x) => s + (f(x) || 0), 0);
const short = (n) => (!ok(n) ? '—' : Math.abs(n) >= 1e7 ? (n / 1e7).toFixed(2) + ' crore' : Math.abs(n) >= 1e5 ? (n / 1e5).toFixed(2) + ' lakh' : nf(n));
const PH = innerWidth <= 900, BH = Math.round(innerHeight * 0.5);
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
function bround(x) { const f = Math.floor(x), r = x - f; if (Math.abs(r - 0.5) < 1e-9) return f % 2 === 0 ? f : f + 1; return Math.round(x); }
function fixRings(f) { const g = f.geometry, polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []; polys.forEach((pl) => { if (d3.geoArea({ type: 'Polygon', coordinates: pl }) > 2 * Math.PI) pl.forEach((r) => r.reverse()); }); }
D.states.forEach(fixRings); D.districts.forEach(fixRings);

/* ---------- data & model ---------- */
const LEV = ['L1', 'L2', 'DClow', 'L3', 'L3_bus'];
const LN = { L1: 'Slow plug', L2: 'AC charger', DClow: 'Small DC', L3: 'Fast charger', L3_bus: 'Bus charger', swap: 'Battery swap' };
const LD = { L1: '3.3 kW · scooters, e-rickshaws', L2: '22 kW · cars, vans', DClow: '15 kW · autos', L3: '60 kW · cars, taxis, trucks', L3_bus: '120 kW · e-buses', swap: 'stations · 2W/3W fleets' };
const LC = { L1: '#4E5753', L2: '#005BAC', DClow: '#0b6f71', L3: '#C8102E', L3_bus: '#7a0a19', swap: '#8a5200' };
const VEH = [['L_2W', '2-wheelers', 'i-2w'], ['L_3W', '3-wheelers', 'i-3w'], ['M1', 'Cars & taxis', 'i-car'], ['M2M3', 'Buses', 'i-bus'], ['N', 'Goods', 'i-truck']];
const states = D.states.map((f) => f.properties), stateBy = Object.fromEntries(states.map((p) => [p.state, p]));
const dists = D.districts.map((f) => f.properties), distBy = Object.fromEntries(dists.map((p) => [p.district_key, p]));
const IN = D.india, MH = stateBy.MH, approvals = Object.fromEntries(D.approvals.map((r) => [r.code, r]));
const apOf = (code) => (approvals[code] ? approvals[code].chargers_approved : 0);
const townsBy = {}; D.towns.forEach((t) => (townsBy[t.district_key] = townsBy[t.district_key] || []).push(t)); Object.values(townsBy).forEach((a) => a.sort((x, y) => x.rank_in_district - y.rank_in_district));
const vehOf = (p) => ({ L_2W: p.L_2W, L_3W: p.L_3W, M1: p.M1, M2M3: p.M2M3, N: p.N_total ?? p.N });
function stock(p) { return { L_2W: (p.L1 || 0) + (p.L2 || 0) + (p.L2_hire || 0), ER: (p.ER_P || 0) + (p.ER_G || 0), L5: (p.L5M || 0) + (p.L5N || 0), M1_car: p.M1_car || 0, M1_cab: p.M1_cab || 0, M2M3: p.M2M3 || 0, N: p.N || 0 }; }
const multOf = (cfg, sc) => (sc === 'today' ? 1 : cfg.growth_multiplier_2030[sc === 'trend' ? 'trend' : 'policy_target_30pct']);
function run(p, cfg = C, scen = 'today') {
  const st = stock(p), u = cfg.planning_utilisation, m = multOf(cfg, scen), kwh = {}, need = {}; LEV.forEach((l) => (kwh[l] = 0)); let sw = 0;
  for (const [s, q] of Object.entries(cfg.segments)) { const e = st[s] * q.km_day * q.kwh_km * q.public_share; for (const [l, sh] of Object.entries(q.level_split)) kwh[l] += e * sh; sw += st[s] * q.swap_share; }
  LEV.forEach((l) => { const raw = kwh[l] / (cfg.charger_kw[l] * 24 * u); need[l] = m === 1 ? bround(raw) : bround(bround(raw) * m); });
  const sr = sw / cfg.vehicles_per_swap_station; need.swap = m === 1 ? bround(sr) : bround(bround(sr) * m);
  return { need, kwh, st, m };
}
const fast = (p, sc = 'today') => { const n = run(p, C, sc).need; return n.L3 + n.L3_bus; };
const allNeed = (p, sc = 'today') => { const n = run(p, C, sc).need; return sum(LEV, (l) => n[l]); };
function tiers(arr, f) { const v = arr.map(f).filter((x) => x > 0).sort((a, b) => a - b); const q1 = d3.quantileSorted(v, 1 / 3), q2 = d3.quantileSorted(v, 2 / 3); return (x) => (x >= q2 ? 'High' : x >= q1 ? 'Medium' : 'Low'); }
const prioS = tiers(states, (p) => fast(p)), prioD = tiers(dists, (p) => p.need_chargers_L3);
const PRIO_C = { High: '#C8102E', Medium: '#E87722', Low: '#F2C200' };
const prioOf = (kind, p) => (kind === 's' ? prioS(fast(p)) : kind === 'd' ? prioD(run(p).need.L3) : 'High');
const CITIES = [['Mumbai', 72.88, 19.08, 1], ['Pune', 73.86, 18.52, 1], ['Nagpur', 79.09, 21.15, 1], ['Nashik', 73.79, 20.0, 1], ['Chh. Sambhajinagar', 75.34, 19.88, 1], ['Kolhapur', 74.24, 16.7, 1], ['Solapur', 75.91, 17.66, 1], ['Amravati', 77.75, 20.93, 1], ['Thane', 72.98, 19.22, 1], ['Delhi', 77.21, 28.61, 0], ['Bengaluru', 77.59, 12.97, 0], ['Chennai', 80.27, 13.08, 0], ['Kolkata', 88.36, 22.57, 0], ['Hyderabad', 78.49, 17.39, 0], ['Ahmedabad', 72.57, 23.02, 0], ['Jaipur', 75.79, 26.91, 0], ['Lucknow', 80.95, 26.85, 0], ['Patna', 85.14, 25.59, 0], ['Bhopal', 77.41, 23.26, 0], ['Guwahati', 91.74, 26.14, 0], ['Bhubaneswar', 85.82, 20.3, 0], ['Thiruvananthapuram', 76.94, 8.52, 0]];
const WC = ['#00703C', '#E87722', '#005BAC', '#C8102E', '#1E2321'], WC2 = ['#fff', '#ffb27a', '#9cc7ff', '#ff9aa8', '#fff'];
const RAMPS = { green: ['#dcefe3', '#9fd1b2', '#55a87a', '#00703C', '#003d20'], heat: ['#fff1b8', '#f9cf4a', '#f09a3a', '#dc4b25', '#a50d24'], blue: ['#dde9f6', '#a3c4ea', '#5a93d6', '#005BAC', '#00305e'] };

/* ---------- photos (Wikimedia Commons, open licences) ---------- */
const IMGS = window.NV_IMG || {};
const PHOTO = { gov: ['Government of Kerala EV charging station, Thiruvananthapuram', 'Shagil Kannur', 'CC BY-SA 4.0'], rick: ['E-rickshaws in Aligarh, Uttar Pradesh', 'N. Vivekananthamoorthy', 'CC BY 4.0'], bus: ['BEST electric double-decker, Mumbai', 'Stern and bow', 'CC0'], scoot: ['Ola electric scooters', 'Gnoeee', 'CC BY-SA 4.0'], hwy: ['Mumbai–Pune Expressway at Khandala', 'Chaitanyagymnast2009', 'CC BY-SA 4.0'], hyd: ['Hyderabad Metro charging station, Begumpet', 'iMahesh', 'CC BY-SA 4.0'], koyna: ['Koyna switchyard, Satara district', 'Ameymodak', 'CC BY-SA 3.0'] };
const imgSrc = (k) => IMGS[k] || 'img/' + k + '.jpg';
const cred = (k) => `${PHOTO[k][1]} · ${PHOTO[k][2]} · Wikimedia Commons`;
const fig = (k, cls = 'photo') => `<figure class="${cls}"><img src="${imgSrc(k)}" alt="${esc(PHOTO[k][0])}"><figcaption>${esc(cred(k))}</figcaption></figure>`;
const pict = (l, bg) => `<span class="pict"${bg ? ` style="background:${bg}"` : ''}>${icon('i-' + l)}</span>`;
/* ---------- helpers ---------- */
const tip = $('#tip');
function showTip(e, h) { tip.innerHTML = h; tip.style.opacity = 1; const w = tip.offsetWidth, hh = tip.offsetHeight; let x = e.clientX + 16, y = e.clientY + 16; if (x + w > innerWidth - 8) x = e.clientX - w - 16; if (y + hh > innerHeight - 8) y = e.clientY - hh - 16; tip.style.left = x + 'px'; tip.style.top = y + 'px'; }
const hideTip = () => (tip.style.opacity = 0);
function toast(t) { const el = $('#toast'); el.textContent = t; el.style.opacity = 1; clearTimeout(toast.h); toast.h = setTimeout(() => (el.style.opacity = 0), 2600); }
function countTo(el, to, fmt = nf, dur = 900) {
  if (!el) return; const from = +el.dataset.v || 0; el.dataset.v = to;
  if (RM || !ok(to) || from === to) { el.textContent = fmt(to); return; }
  const t0 = performance.now(); const step = (t) => { const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3); el.textContent = fmt(from + (to - from) * e); if (k < 1) requestAnimationFrame(step); else el.textContent = fmt(to); }; requestAnimationFrame(step);
}
const icon = (id, cls = '') => `<svg class="${cls}" aria-hidden="true"><use href="#${id}"/></svg>`;
function scaleOf(vals, ramp) {
  const v = vals.filter((x) => ok(x) && x > 0).sort((a, b) => a - b); if (!v.length) return () => '#eef1f0';
  const th = [0.2, 0.4, 0.6, 0.8].map((q) => d3.quantileSorted(v, q)); const f = d3.scaleThreshold().domain(th).range(ramp);
  return (x) => (!ok(x) ? 'url(#hatch)' : x <= 0 ? '#f1f4f2' : f(x));
}
function legendRamp(title, ramp, lo = 'Fewer', hi = 'More') { return `<b>${title}</b><div class="ramp">${ramp.map((c) => `<span style="background:${c}"></span>`).join('')}</div><div class="rl"><span>${lo}</span><span>${hi}</span></div>`; }
const legendPrio = (title = 'Priority for fast chargers') => `<b>${title}</b><div class="lg-items">${['High', 'Medium', 'Low'].map((k) => `<span><i style="background:${PRIO_C[k]}"></i>${k}</span>`).join('')}</div>`;
function toCSV(rows, cols) { const q = (v) => { const s = v == null ? '' : String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }; return [cols.map((c) => q(c[0])).join(','), ...rows.map((r) => cols.map((c) => q(c[1](r))).join(','))].join('\n'); }
function download(name, text) { try { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); toast('Downloading ' + name); } catch (e) { copy(text); } }
function copy(text) { (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(() => toast('Copied. Paste into Excel.'), () => toast('Copy blocked by the browser')); }

/* ---------- map ---------- */
class GeoMap {
  constructor(host, fitFeatures, o = {}) {
    this.host = host; this.fitF = fitFeatures; this.o = o;
    const svg = (this.svg = d3.select(host).append('svg').attr('role', 'img').attr('aria-label', o.label || 'Map'));
    this.g = svg.append('g'); this.L = {};
    ['base', 'area', 'dist', 'road', 'node', 'pt', 'fx', 'lab', 'car'].forEach((k) => (this.L[k] = this.g.append('g').attr('class', 'L-' + k)));
    this.proj = d3.geoMercator(); this.path = d3.geoPath(this.proj); this.k = 1;
    this.t = d3.zoomIdentity; this.zoom = d3.zoom().scaleExtent([0.8, 40]).on('zoom', (e) => { this.g.attr('transform', e.transform); this.t = e.transform; this.k = e.transform.k; this.rescale(); if (this.onzoom) this.onzoom(e.transform); });
    svg.call(this.zoom).on('dblclick.zoom', null); svg.on('mouseleave', hideTip);
    if (o.controls !== false) { const z = document.createElement('div'); z.className = 'zoom'; z.innerHTML = '<button type="button" aria-label="Zoom in">+</button><button type="button" aria-label="Zoom out">−</button><button type="button" aria-label="Fit the whole map">Fit</button>'; const [a, b, c] = z.children; a.onclick = () => svg.transition().duration(300).call(this.zoom.scaleBy, 1.6); b.onclick = () => svg.transition().duration(300).call(this.zoom.scaleBy, 1 / 1.6); c.onclick = () => this.home(); host.appendChild(z); }
    this.leg = document.createElement('div'); this.leg.className = 'legend'; host.appendChild(this.leg);
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(host);
  }
  resize() { const W = this.host.clientWidth, H = this.host.clientHeight; if (!W || !H || (W === this.W && H === this.H)) return; this.W = W; this.H = H; this.svg.attr('viewBox', `0 0 ${W} ${H}`); const pad = this.o.pad || [40, 40, 40, 40]; this.proj.fitExtent([[pad[3], pad[0]], [W - pad[1], H - pad[2]]], { type: 'FeatureCollection', features: this.fitF }); this.draw && this.draw(); this.rescale(); this.after && this.after(); }
  home(d = 700) { this.svg.transition().duration(RM ? 0 : d).call(this.zoom.transform, d3.zoomIdentity); }
  fly(geo, maxK = 8, d = 1100, padFrac = 0.82) { if (!this.W) return; const [[x0, y0], [x1, y1]] = this.path.bounds(geo); const pad = this.o.pad || [40, 40, 40, 40]; const aw = this.W - pad[1] - pad[3], ah = this.H - pad[0] - pad[2]; const k = Math.max(1, Math.min(maxK, padFrac / Math.max((x1 - x0) / aw, (y1 - y0) / ah))); const cx = pad[3] + aw / 2, cy = pad[0] + ah / 2; const t = d3.zoomIdentity.translate(cx, cy).scale(k).translate(-(x0 + x1) / 2, -(y0 + y1) / 2); this.svg.transition().duration(RM ? 0 : d).ease(d3.easeCubicInOut).call(this.zoom.transform, t); }
  px(lon, lat) { return this.proj([lon, lat]); }
  rescale() { const k = this.k; this.g.selectAll('[data-r]').attr('r', function () { return +this.dataset.r / k; }); this.g.selectAll('text:not(.pt)').style('font-size', function () { return (+this.dataset.fs || 12) / k + 'px'; }).style('stroke-width', 3.5 / k + 'px'); this.g.selectAll('text[data-bx]').attr('x', function () { return +this.dataset.bx + 6 / k; }).attr('y', function () { return +this.dataset.by + 4 / k; }); this.g.selectAll('.scale1').filter(function () { return this.dataset.x != null; }).attr('transform', function () { return `translate(${this.dataset.x},${this.dataset.y}) scale(${1 / k})`; }); }
  cities(which) {
    const cs = CITIES.filter((c) => which(c));
    const g = this.L.lab.selectAll('g.cty').data(cs, (c) => c[0]).join((en) => { const gg = en.append('g').attr('class', 'cty'); gg.append('circle').attr('class', 'city'); gg.append('text').attr('class', 'cty'); return gg; });
    g.select('circle').attr('cx', (c) => this.px(c[1], c[2])[0]).attr('cy', (c) => this.px(c[1], c[2])[1]).attr('data-r', 3.2).attr('r', 3.2 / this.k);
    g.select('text').attr('data-bx', (c) => this.px(c[1], c[2])[0]).attr('data-by', (c) => this.px(c[1], c[2])[1]).attr('x', (c) => this.px(c[1], c[2])[0] + 6 / this.k).attr('y', (c) => this.px(c[1], c[2])[1] + 4 / this.k).attr('data-fs', 12).text((c) => c[0]);
    this.rescale();
  }
  pulse(points, color = '#d7301f') {
    this.L.fx.selectAll('circle').data(points).join('circle').attr('class', 'pulse').attr('cx', (d) => d[0]).attr('cy', (d) => d[1]).attr('data-r', 16).attr('r', 16 / this.k).style('stroke', color).style('animation-delay', (d, i) => i * 0.35 + 's');
  }
}
const centroid = (m, f) => m.path.centroid(f);

let carRAF = 0;
function driveCar(m, nh) {
  cancelAnimationFrame(carRAF); m.L.car.selectAll('*').remove();
  const parts = nh.geom.type === 'MultiLineString' ? nh.geom.coordinates : [nh.geom.coordinates];
  const longest = parts.reduce((a, b) => (d3.geoLength({ type: 'LineString', coordinates: b }) > d3.geoLength({ type: 'LineString', coordinates: a }) ? b : a));
  const p = m.L.car.append('path').attr('d', m.path({ type: 'LineString', coordinates: longest })).attr('fill', 'none').attr('stroke', 'none').node();
  const car = m.L.car.append('g').attr('class', 'scale1'); car.append('circle').attr('r', 15).attr('fill', '#3d6340').attr('stroke', '#fff').attr('stroke-width', 2.5); car.append('use').attr('href', '#i-car').attr('x', -11).attr('y', -11).attr('width', 22).attr('height', 22).style('color', '#fff');
  const L = p.getTotalLength(); let t0 = null; const dur = 9000;
  const step = (t) => { if (t0 == null) t0 = t; const k = ((t - t0) % dur) / dur; const pt = p.getPointAtLength(k * L); car.node().dataset.x = pt.x; car.node().dataset.y = pt.y; car.attr('transform', `translate(${pt.x},${pt.y}) scale(${1 / m.k})`); carRAF = requestAnimationFrame(step); };
  if (RM) { const pt = p.getPointAtLength(L / 2); car.node().dataset.x = pt.x; car.node().dataset.y = pt.y; car.attr('transform', `translate(${pt.x},${pt.y}) scale(${1 / m.k})`); } else setTimeout(() => (carRAF = requestAnimationFrame(step)), 1200);
}
const hav = (a, b, c, d) => { const t = Math.PI / 180, x = Math.sin(((c - a) * t) / 2), y = Math.sin(((d - b) * t) / 2); return 2 * 6371 * Math.asin(Math.sqrt(y * y + Math.cos(b * t) * Math.cos(d * t) * x * x)); };
function hostTown(lon, lat) { let best = null, bd = 1e9; for (const t of D.towns) { const d = hav(lon, lat, t.lon, t.lat); if (d < bd) { bd = d; best = t; } } return [best, bd]; }
const R = {};
R.budget = {
  st: { budget: 50, kw: 60, govt: 'govt', scen: 'today', basis: 'capex', site: 4, evse120: 14.5 }, uptime: 0.65, focus: null,
  calc(st = this.st) {
    const c = C.costs_rs_lakh, kw = +st.kw, evse = kw === 60 ? c.ccs2_50kw_evse : +(st.evse120 || 14.5), up = kw === 60 ? c.upstream_le_100kw : c.upstream_le_150kw;
    const subs = C.subsidy_upstream[st.govt === 'govt' ? 'govt_premises' : 'other'], capex = evse + up, subsidy = up * subs, unit = st.basis === 'subsidy' ? subsidy : capex;
    const N = unit > 0 ? Math.floor((st.budget * 100) / unit) : 0;
    const units = dists.map((p) => ({ p, need: Math.ceil((run(p, C, st.scen).need.L3 * C.charger_kw.L3) / kw) })), tn = sum(units, (u) => u.need), give = Math.min(N, tn);
    units.forEach((u) => { u.exact = tn ? (give * u.need) / tn : 0; u.a = Math.min(u.need, Math.floor(u.exact)); });
    let left = give - sum(units, (u) => u.a); [...units].sort((a, b) => b.exact - Math.floor(b.exact) - (a.exact - Math.floor(a.exact))).forEach((u) => { if (left > 0 && u.a < u.need) { u.a++; left--; } });
    const sites = []; units.forEach((u) => { let n = u.a; const tw = townsBy[u.p.district_key] || []; if (!n) return; if (!tw.length) { sites.push({ d: u.p.district_key, town: 'Mumbai city: BEST depots, BMC parking', n }); return; } let i = 0; while (n > 0) { const t = tw[i % tw.length], k = Math.min(+st.site || 4, n), ex = sites.find((s) => s.t === t); if (ex) ex.n += k; else sites.push({ d: u.p.district_key, town: t.NAME11, t, n: k, lat: t.lat, lon: t.lon, nh: t.dist_to_NH_km }); n -= k; i++; } });
    sites.forEach((s) => (s.cost = s.n * capex));
    return { kw, evse, up, subs, capex, subsidy, unit, N, units, tn, give, sites, be: C.break_even_utilisation[`${kw}kW_${st.govt === 'govt' ? 'govt' : 'other'}`], spent: give * unit };
  },
};
function selfTest() { let bad = 0; dists.forEach((p) => { const n = run(p, CFG0).need; LEV.forEach((l) => { if (n[l] !== p['need_chargers_' + l]) bad++; }); if (n.swap !== p.need_swap_stations) bad++; if (run(p, CFG0, 'trend').need.L3 !== p.need_2030_trend_L3) bad++; }); return bad === 0; }
/* ================= NEW UI (dashboard) ================= */
const NVB = window.NVB; NVB.nbr.forEach((g) => fixRings({ geometry: g }));
/* ---------- v8: data integration ---------- */
/* 1. one entry per national highway: merge fragments, tidy names, drop pieces under 20 km */
(() => {
  const norm = (s) => { let a = String(s).replace(/\(.*?\)/g, ' ').replace(/\s+/g, ' ').trim(); a = a.split(/[,;]|\s(?=NH\b)/)[0].trim(); return a.replace(/^NH\s*/, 'NH '); };
  const g = new Map();
  D.routes.forEach((r) => { const k = norm(r.route); if (!g.has(k)) g.set(k, []); g.get(k).push(r); });
  const out = [];
  g.forEach((rs, k) => { const km = rs.reduce((a, r) => a + r.km, 0); if (km < 20) return; const lines = []; rs.forEach((r) => (r.geom.type === 'LineString' ? lines.push(r.geom.coordinates) : lines.push(...r.geom.coordinates))); out.push({ route: k, km, parts: rs.map((r) => r.route), districts: [...new Set(rs.flatMap((r) => r.districts || []))], geom: { type: 'MultiLineString', coordinates: lines }, n20: rs.flatMap((r) => r.n20), n100: rs.flatMap((r) => r.n100) }); });
  out.sort((a, b) => b.km - a.km);
  D.routes_raw = D.routes; D.routes = out;
})();
/* 2. known stations: Open Charge Map points that pass QA, de-duplicated within 100 m */
const OCM = (() => { const kept = []; D.ocm.filter((p) => p.use_in_counts).forEach((p) => { if (!kept.some((q) => hav(p.lon, p.lat, q.lon, q.lat) < 0.1)) kept.push(p); }); return kept; })();
const OCM_DUP = D.ocm.filter((p) => p.use_in_counts).length - OCM.length;
const ocmPts = (o) => (o.level1_points || 0) + (o.level2_points || 0) + (o.dc_low_points || 0) + (o.level3_points || 0) + (o.unknown_points || 0);
const nearOCM = (lon, lat) => { let b = 1e9; for (const o of OCM) { const d = hav(lon, lat, o.lon, o.lat); if (d < b) b = d; } return b; };
const routeVerts = (r) => r._v || (r._v = r.geom.coordinates.flat());
const distToRoute = (r, lon, lat) => { let b = 1e9; for (const c of routeVerts(r)) { const d = hav(lon, lat, c[0], c[1]); if (d < b) b = d; } return b; };
/* 3. Gap Score G1 to G4, as set in our Round 1 method (G1 30%, G2 40%, G3 30%; G4 labels, never scores) */
const KWPT = () => ({ level1_points: C.charger_kw.L1, level2_points: C.charger_kw.L2, dc_low_points: C.charger_kw.DClow, level3_points: C.charger_kw.L3, unknown_points: C.charger_kw.L2 });
function gapScores(sc = 'today') {
  const kw = KWPT();
  const rows = dists.map((p) => {
    const kst = OCM.filter((o) => o.district_key === p.district_key), v = vehOf(p), r = run(p, C, sc);
    const fastPts = sum(kst, (o) => o.level3_points || 0), slowPts = sum(kst, (o) => ocmPts(o) - (o.level3_points || 0));
    const kwhPub = sum(LEV, (l) => r.kwh[l] || 0), cap = sum(kst, (o) => Object.entries(kw).reduce((a, [k, w]) => a + (o[k] || 0) * w, 0)) * 24 * C.planning_utilisation;
    const tw = townsBy[p.district_key] || [], far = tw.length ? tw.filter((t) => t.dist_nearest_ocm_listed_km > 10).length / tw.length : null;
    return { p, kst: kst.length, fastPts, slowPts, fastEV: v.M1 + v.N, slowEV: v.L_2W + v.L_3W, kwhPub, cap, far, towns: tw.length, g1f: (v.M1 + v.N) / Math.max(1, fastPts), g1s: (v.L_2W + v.L_3W) / Math.max(1, slowPts), g2: kwhPub / Math.max(1, cap), g3: far, grid: p.msedcl_list_covers_district ? p.msedcl_substations_spare_listed || 0 : null };
  });
  const pr = (key) => { const vals = rows.map((r) => r[key]).filter((x) => x != null); rows.forEach((r) => { r['p_' + key] = r[key] == null ? null : Math.round((100 * (vals.filter((x) => x < r[key]).length + 0.5 * vals.filter((x) => x === r[key]).length)) / vals.length); }); };
  ['g1f', 'g1s', 'g2', 'g3'].forEach(pr);
  rows.forEach((r) => { r.G1 = Math.round((r.p_g1f + r.p_g1s) / 2); r.G2 = r.p_g2; r.G3 = r.p_g3 == null ? 50 : r.p_g3; r.score = Math.round(0.3 * r.G1 + 0.4 * r.G2 + 0.3 * r.G3); r.G4 = r.grid ? 'Quick win: substations with spare power are listed' : r.grid === 0 ? 'Needs grid work: no spare substation listed' : 'Grid not known: district not in the MSEDCL list'; r.quick = !!r.grid; });
  [...rows].sort((a, b) => b.score - a.score).forEach((r, i) => (r.rank = i + 1));
  return Object.fromEntries(rows.map((r) => [r.p.district_key, r]));
}
const evPerStation = (p) => p.total / Math.max(1, (p.stations_fast_mop_dec2025 || 0) + (p.stations_slow_mop_dec2025 || 0));
/* 4. exports that still work inside the Claude link, which blocks downloads and print */
const inFrame = (() => { try { return window.self !== window.top; } catch (e) { return true; } })();
const _download = download;
function exportBox(title, text, name) {
  const b = $('#xbox'); $('#xb-h').textContent = title; $('#xb-t').value = text;
  $('#xb-p').textContent = inFrame ? 'This link runs inside a frame that blocks downloads. Copy the data and paste it into Excel, or use the offline file, where Download works.' : 'Copy the data, or download it as a file.';
  $('#xb-copy').onclick = () => { const t = $('#xb-t'); t.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (e) {} if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => toast('Copied. Paste into Excel.'), () => toast(ok ? 'Copied. Paste into Excel.' : 'Select the text and press Ctrl+C')); else toast(ok ? 'Copied. Paste into Excel.' : 'Select the text and press Ctrl+C'); };
  $('#xb-dl').onclick = () => _download(name, text); $('#xb-x').onclick = () => { b.hidden = true; };
  b.hidden = false; $('#xb-copy').focus();
}
download = function (name, text) { if (inFrame) return exportBox('Download ' + name, text, name); _download(name, text); };
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#xbox').hidden) $('#xbox').hidden = true; });
const $main = $('#main');
const KIND = ['L1', 'L2', 'DClow', 'L3', 'L3_bus', 'swap'];
const KN2 = { L1: 'Slow plug', L2: 'AC charger', DClow: 'Small DC', L3: 'Fast charger', L3_bus: 'Bus charger', swap: 'Battery swap' };
const KSPEC = {
  L1: ['3.3 kW AC', 'Bharat AC-001 socket', 'Scooters, e-rickshaws, autos'],
  L2: ['22 kW AC', 'Type 2 plug, IS 17017-2-2', 'Cars, vans, small goods'],
  DClow: ['15 kW DC', 'Bharat DC-001 plug', 'Autos, older cars'],
  L3: ['60 kW DC', 'CCS2 plug', 'Cars, taxis, trucks'],
  L3_bus: ['120 kW+ DC', 'CCS2, at the depot or overhead', 'E-buses'],
  swap: ['Battery swap', 'Swappable packs, standard under BIS review', 'Bike taxis, delivery, e-rickshaw fleets'],
};
const COSTS = () => ({ L3: C.costs_rs_lakh.ccs2_50kw_evse + C.costs_rs_lakh.upstream_le_100kw });

/* ---------- charger product renders (SVG) ---------- */
function rend(t, small) {
  const sh = `<ellipse cx="130" cy="304" rx="100" ry="11" fill="url(#gShadow)"/>`;
  const led = (x, y, w, h, c = '#5fb35a', d = 0) => `<rect class="led" style="animation-delay:${d}s" x="${x}" y="${y}" width="${w}" height="${h}" rx="${Math.min(w, h) / 2}" fill="${c}"/>`;
  const screen = (x, y, w, h, txt) => `<rect x="${x - 3}" y="${y - 3}" width="${w + 6}" height="${h + 6}" rx="7" fill="#141a17"/><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="5" fill="url(#gScreen)"/><text x="${x + 8}" y="${y + 17}" style="font:800 11px Manrope,sans-serif;fill:#b5dcd5;stroke:none">${txt}</text><rect x="${x + 8}" y="${y + h - 14}" width="${w - 16}" height="5" rx="2.5" fill="#22382c"/><rect class="sbar" x="${x + 8}" y="${y + h - 14}" width="${w - 16}" height="5" rx="2.5" fill="#8cc98a"/><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="5" fill="url(#gGlare)"/>`;
  const cable = (d) => `<path d="${d}" fill="none" stroke="#1d2420" stroke-width="8" stroke-linecap="round"/><path d="${d}" fill="none" stroke="#4a524c" stroke-width="2" stroke-linecap="round" transform="translate(-1.5,-1.5)" opacity=".6"/><path class="flow" d="${d}" fill="none" stroke="#8cc98a" stroke-width="2.6" stroke-linecap="round"/>`;
  const body = {
    L1: `${sh}<rect x="117" y="150" width="26" height="150" rx="4" fill="url(#gBody)" stroke="#d6dad2"/><rect x="104" y="292" width="52" height="10" rx="3" fill="#cfd4cb"/>
      <path d="M192 64l12 8v100l-12 2z" fill="url(#gSide)"/><rect x="66" y="58" width="126" height="118" rx="16" fill="url(#gBody)" stroke="#d6dad2"/><rect x="66" y="58" width="126" height="24" rx="16" fill="url(#gGreen)"/><rect x="66" y="70" width="126" height="12" fill="url(#gGreen)"/>
      <text x="80" y="75" style="font:800 11px Manrope,sans-serif;fill:#fff;stroke:none">3 × 3.3 kW</text>
      ${[0, 1, 2].map((i) => `<rect x="${78 + i * 38}" y="98" width="30" height="34" rx="8" fill="url(#gPanel)"/><circle cx="${88 + i * 38}" cy="111" r="2.6" fill="#a3aaa2"/><circle cx="${98 + i * 38}" cy="111" r="2.6" fill="#a3aaa2"/><circle cx="${93 + i * 38}" cy="121" r="2.6" fill="#a3aaa2"/>${led(85 + i * 38, 142, 16, 5, i === 1 ? '#c8892a' : '#5fb35a', i * 0.4)}`).join('')}
      ${cable('M131 132 C 150 190, 210 200, 214 296')}<rect x="206" y="288" width="18" height="12" rx="3" fill="#1d2420"/>`,
    L2: `${sh}<rect x="98" y="292" width="64" height="10" rx="4" fill="#cfd4cb"/><path d="M158 46l12 10v232l-12 4z" fill="url(#gSide)"/><rect x="100" y="36" width="60" height="258" rx="28" fill="url(#gBody)" stroke="#d6dad2"/>
      <circle cx="130" cy="78" r="18" fill="#141a17"/><circle class="led" cx="130" cy="78" r="18" fill="none" stroke="#5fb35a" stroke-width="4"/><path d="M132 68l-7 11h6l-2 9 8-12h-6z" fill="#b5dcd5"/>
      ${screen(110, 112, 40, 34, '22kW')}
      <rect x="110" y="168" width="40" height="46" rx="12" fill="url(#gPanel)"/><circle cx="130" cy="191" r="12" fill="#141a17" stroke="#4a524c" stroke-width="2"/>${[0, 1, 2, 3, 4].map((i) => `<circle cx="${124 + (i % 3) * 6}" cy="${186 + Math.floor(i / 3) * 8}" r="1.8" fill="#a3aaa2"/>`).join('')}
      ${cable('M150 196 C 200 200, 205 240, 175 250 C 145 260, 150 280, 205 290')}<rect x="200" y="282" width="20" height="14" rx="4" fill="#1d2420"/>
      <rect x="100" y="250" width="60" height="5" fill="url(#gGreen)"/>`,
    DClow: `${sh}<rect x="92" y="220" width="10" height="82" rx="2" fill="#a3aaa2"/><rect x="158" y="220" width="10" height="82" rx="2" fill="#a3aaa2"/><rect x="80" y="294" width="100" height="8" rx="3" fill="#cfd4cb"/>
      <path d="M186 70l12 9v150l-12 3z" fill="url(#gSide)"/><rect x="74" y="64" width="112" height="170" rx="14" fill="url(#gBody)" stroke="#d6dad2"/><rect x="74" y="64" width="112" height="10" rx="5" fill="url(#gBlue)"/>
      ${screen(90, 88, 80, 46, '15 kW DC')}${led(90, 146, 80, 5)}
      <rect x="98" y="162" width="64" height="54" rx="10" fill="url(#gPanel)"/><rect x="112" y="172" width="36" height="34" rx="8" fill="#141a17"/><circle cx="123" cy="189" r="4" fill="#6b736c"/><circle cx="137" cy="189" r="4" fill="#6b736c"/>
      ${cable('M162 190 C 215 200, 220 260, 190 292')}`,
    L3: `${sh}<rect x="54" y="288" width="152" height="14" rx="4" fill="#cfd4cb"/><path d="M190 32l18 12v244l-18 2z" fill="url(#gSide)"/><rect x="56" y="26" width="136" height="266" rx="14" fill="url(#gBody)" stroke="#d6dad2"/>
      <rect x="56" y="26" width="136" height="30" rx="14" fill="url(#gGreen)"/><rect x="56" y="44" width="136" height="12" fill="url(#gGreen)"/><text x="70" y="46" style="font:800 12px Manrope,sans-serif;fill:#fff;stroke:none">60 kW DC FAST</text>
      ${screen(74, 70, 100, 62, 'Charging 74%')}
      ${led(64, 70, 4, 200)}
      <rect x="76" y="148" width="40" height="64" rx="10" fill="url(#gPanel)"/><rect x="132" y="148" width="40" height="64" rx="10" fill="url(#gPanel)"/>
      <circle cx="96" cy="172" r="11" fill="#141a17" stroke="#6b736c" stroke-width="2"/><circle cx="152" cy="172" r="11" fill="#141a17" stroke="#6b736c" stroke-width="2"/><rect x="88" y="190" width="16" height="12" rx="4" fill="#141a17"/><rect x="144" y="190" width="16" height="12" rx="4" fill="#141a17"/>
      <rect x="76" y="224" width="96" height="44" rx="8" fill="#eef0ea" stroke="#d6dad2"/><circle cx="96" cy="246" r="9" fill="#b5452f"/><text x="112" y="250" style="font:700 10px Manrope,sans-serif;fill:#6b736c;stroke:none">EMERGENCY</text>
      ${cable('M96 212 C 60 240, 26 250, 34 296')}${cable('M152 212 C 200 236, 236 250, 228 296')}`,
    L3_bus: `${sh}<rect x="210" y="14" width="12" height="290" rx="3" fill="#a3aaa2"/><rect x="40" y="14" width="182" height="12" rx="4" fill="#6b736c"/><rect x="44" y="26" width="58" height="10" rx="3" fill="#4a524c"/>
      <path d="M52 36 l20 30 l20 -30" fill="none" stroke="#3a433d" stroke-width="5"/><rect x="60" y="64" width="24" height="8" rx="2" fill="#c8892a"/>
      <path d="M178 96l14 10v182l-14 2z" fill="url(#gSide)"/><rect x="100" y="88" width="80" height="204" rx="12" fill="url(#gBody)" stroke="#d6dad2"/><rect x="100" y="88" width="80" height="18" rx="9" fill="url(#gBlue)"/>
      ${screen(112, 116, 56, 42, '240 kW')}${led(112, 170, 56, 5, '#8fb8bb')}
      <rect x="118" y="186" width="44" height="58" rx="10" fill="url(#gPanel)"/><circle cx="140" cy="210" r="12" fill="#141a17" stroke="#6b736c" stroke-width="2"/>
      ${cable('M118 214 C 70 230, 40 250, 48 298')}
      ${[0, 1, 2, 3, 4, 5].map((i) => `<rect x="${96 + i * 16}" y="296" width="8" height="6" fill="${i % 2 ? '#1d2420' : '#c8892a'}"/>`).join('')}`,
    swap: `${sh}<rect x="44" y="290" width="172" height="12" rx="4" fill="#cfd4cb"/><path d="M210 36l14 12v240l-14 4z" fill="url(#gSide)"/><rect x="46" y="28" width="166" height="266" rx="14" fill="url(#gBody)" stroke="#d6dad2"/>
      <rect x="46" y="28" width="166" height="28" rx="14" fill="url(#gGreen)"/><rect x="46" y="44" width="166" height="12" fill="url(#gGreen)"/><text x="60" y="47" style="font:800 12px Manrope,sans-serif;fill:#fff;stroke:none">SWAP, 10 PACKS</text>
      ${screen(160, 66, 42, 34, '8/10')}
      ${Array.from({ length: 10 }, (_, i) => { const c = i % 2, r = Math.floor(i / 2), x = c ? 104 : 58, y = 70 + r * 44; return `<rect x="${x}" y="${y}" width="40" height="38" rx="6" fill="#dde1d8" stroke="#cfd4cb"/><rect x="${x + 5}" y="${y + 6}" width="30" height="26" rx="4" fill="url(#gBatt)"/><rect x="${x + 9}" y="${y + 23}" width="22" height="4" rx="2" fill="#1d2420"/>${led(x + 9, y + 23, i === 3 || i === 8 ? 10 : 22, 4, i === 3 || i === 8 ? '#c8892a' : '#5fb35a', i * 0.15)}`; }).join('')}
      <rect x="156" y="112" width="48" height="160" rx="8" fill="#eef0ea" stroke="#d6dad2"/><text x="164" y="132" style="font:700 10px Manrope,sans-serif;fill:#6b736c;stroke:none">Scan &amp;</text><text x="164" y="146" style="font:700 10px Manrope,sans-serif;fill:#6b736c;stroke:none">swap</text><rect x="166" y="156" width="28" height="28" rx="3" fill="#1d2420"/><rect x="170" y="160" width="8" height="8" fill="#fff"/><rect x="182" y="172" width="8" height="8" fill="#fff"/><rect x="170" y="172" width="4" height="4" fill="#fff"/>`,
  }[t];
  return `<svg viewBox="0 0 260 320" role="img" aria-label="${KN2[t]} illustration"><g class="${small ? '' : 'floaty'}">${body}</g></svg>`;
}

/* ---------- basemap & map helpers ---------- */
function glassify(m) { const z = m.host.querySelector('.zoom'); if (z) z.className = 'glass zoomc'; m.leg.className = 'glass legend'; }
function basemap(m, opts = {}) {
  m.L.base.selectAll('path.nbr').data(NVB.nbr).join('path').attr('class', 'nbr').attr('d', (g) => m.path(g));
  m.L.base.selectAll('path.land').data(D.states).join('path').attr('class', 'land').attr('d', m.path);
  const ov = m.L.ov || (m.L.ov = m.g.insert('g', '.L-road'));
  ov.selectAll('path.urb').data(NVB.urban).join('path').attr('class', 'urb').attr('d', (g) => m.path(g)).style('opacity', 0.6);
  ov.selectAll('path.lake').data(NVB.lakes).join('path').attr('class', 'lake').attr('d', (g) => m.path(g));
  ov.selectAll('path.riv').data(NVB.rivers).join('path').attr('class', 'riv').attr('d', (r) => m.path(r.g)).style('stroke-width', (r) => Math.max(0.7, 2.4 - r.s * 0.22) + 'px');
}
const OFFICIAL = { Aurangabad: 'Chh. Sambhajinagar', Osmanabad: 'Dharashiv', Ahmednagar: 'Ahilyanagar', Nasik: 'Nashik', Sholapur: 'Solapur' };
function towns(m, filter) {
  const t = NVB.towns.filter(filter);
  const g = m.L.lab.selectAll('g.tw').data(t, (d) => d[0]).join((en) => { const gg = en.append('g').attr('class', 'tw'); gg.append('circle'); gg.append('text').attr('class', 'town'); return gg; });
  g.select('circle').attr('cx', (d) => m.px(d[1], d[2])[0]).attr('cy', (d) => m.px(d[1], d[2])[1]).attr('data-r', 2.6).attr('r', 2.6 / m.k).attr('fill', '#6b736c');
  g.select('text').attr('data-bx', (d) => m.px(d[1], d[2])[0]).attr('data-by', (d) => m.px(d[1], d[2])[1]).attr('data-fs', 13).text((d) => OFFICIAL[d[0]] || d[0]);
  m.rescale();
}
function pins(m, items, onClick) {
  const g = m.L.pt.selectAll('g.pin').data(items, (d) => d.id).join((en) => {
    const gg = en.append('g').attr('class', 'pin scale1');
    gg.append('path').attr('d', 'M-5 -8 L0 0 L5 -8z').attr('fill', '#fff');
    gg.append('rect').attr('x', -32).attr('y', -34).attr('width', 64).attr('height', 26).attr('rx', 13);
    gg.append('circle').attr('cx', -19).attr('cy', -21).attr('r', 9);
    gg.append('use').attr('href', '#i-bolt').attr('x', -25).attr('y', -27).attr('width', 12).attr('height', 12).style('color', '#fff');
    gg.append('text').attr('class', 'pt').attr('x', -6).attr('y', -16.5).style('font', '800 12px Manrope,sans-serif').style('stroke-width', '0px').style('fill', '#1d2420');
    return gg;
  });
  g.each(function (d) { const [x, y] = m.px(d.lon, d.lat); this.dataset.x = x; this.dataset.y = y; });
  g.attr('transform', function () { return `translate(${this.dataset.x},${this.dataset.y}) scale(${1 / m.k})`; });
  g.select('circle').attr('fill', (d) => d.c);
  g.select('rect').attr('width', (d) => 38 + String(d.label).length * 7.2);
  g.select('text').text((d) => d.label);
  g.on('click', (e, d) => onClick && onClick(d)).on('mousemove', (e, d) => d.tip && showTip(e, d.tip)).on('mouseleave', hideTip);
}
const PC = { High: '#ad4c32', Medium: '#cb8451', Low: '#e0b07e' };
const pBadge = (p) => `<span class="badge ${p === 'High' ? 'b-r' : p === 'Medium' ? 'b-a' : 'b-n'}">${p} priority</span>`;
const seg = (name, opts, val) => `<div class="seg" role="group" data-seg="${name}">${opts.map(([v, l]) => `<button type="button" data-v="${v}" aria-pressed="${String(v) === String(val)}">${esc(l)}</button>`).join('')}</div>`;
function bindSeg(host, fn) { $$('.seg button', host).forEach((b) => (b.onclick = () => { $$('button', b.parentNode).forEach((x) => x.setAttribute('aria-pressed', x === b)); fn(b.closest('.seg').dataset.seg, b.dataset.v); })); }
const mkMap = (host, feats, o) => { const m = new GeoMap(host, feats, o); glassify(m); return m; };
const fsc = (vals, ramp) => scaleOf(vals, ramp);
const GR = ['#e6eee2', '#cfdcc6', '#9fba93', '#5c8457', '#3d6340'], HT = ['#f0dcbf', '#e0b07e', '#cb8451', '#ad4c32', '#7c2c1d'], BL = ['#dfe9ea', '#b2cbcd', '#7ea4a8', '#3f6f75', '#22454a'];
const hour = new Date().getHours(), greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
const today = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const ALL = [...states.map((p) => ({ k: 's', id: p.state, n: p.state_name, s: 'State' })), ...dists.map((p) => ({ k: 'd', id: p.district_key, n: p.district_key, s: 'Maharashtra district' }))];
function searchBox(host, onPick, ph = 'Search a state or district') {
  host.innerHTML = `<svg aria-hidden="true"><use href="#i-search"/></svg><input type="search" placeholder="${ph}" aria-label="${ph}" autocomplete="off"><div class="sug" hidden></div>`;
  const q = $('input', host), sug = $('.sug', host); let hits = [], hi = 0;
  const show = () => { const v = q.value.trim().toLowerCase(); hits = v ? ALL.filter((x) => x.n.toLowerCase().includes(v)).sort((a, b) => a.n.toLowerCase().indexOf(v) - b.n.toLowerCase().indexOf(v) || a.n.length - b.n.length).slice(0, 7) : []; hi = 0; sug.hidden = !hits.length; sug.innerHTML = hits.map((x, i) => `<button type="button" class="${i ? '' : 'on'}" data-i="${i}">${esc(x.n)}<small>${x.s}</small></button>`).join(''); $$('button', sug).forEach((b) => (b.onmousedown = (e) => { e.preventDefault(); pick(hits[+b.dataset.i]); })); };
  const pick = (x) => { if (!x) return; q.value = x.n; sug.hidden = true; onPick(x); };
  q.addEventListener('input', show); q.addEventListener('blur', () => setTimeout(() => (sug.hidden = true), 150));
  q.addEventListener('keydown', (e) => { if (e.key === 'Enter') pick(hits[hi]); if (e.key === 'ArrowDown' && hits.length) { hi = (hi + 1) % hits.length; $$('button', sug).forEach((b, i) => b.classList.toggle('on', i === hi)); } if (e.key === 'Escape') sug.hidden = true; });
  return q;
}
const nh48 = D.routes.find((r) => r.route === 'NH 48') || D.routes[0];
function orderNodes(r) { const xs = r.n20.map((c) => c[0]), ys = r.n20.map((c) => c[1]), ns = d3.max(ys) - d3.min(ys) >= d3.max(xs) - d3.min(xs); const o = (a) => [...a].sort((p, q) => (ns ? q[1] - p[1] : p[0] - q[0])); return [...o(r.n20).map((c, i) => ({ c, h: 0, i: i + 1 })), ...o(r.n100).map((c, i) => ({ c, h: 1, i: i + 1 }))].map((n) => { const [t, d] = hostTown(n.c[0], n.c[1]); return Object.assign(n, { t, d }); }); }

/* ---------- router ---------- */
const VIEWS = ['overview', 'map', 'chargers', 'highways', 'budget', 'method', 'roadmap'];
const V = {}, vInit = {};
function route() {
  const h = (location.hash || '#overview').slice(1), v = VIEWS.includes(h) ? h : 'overview';
  VIEWS.forEach((x) => ($('#v-' + x).hidden = x !== v));
  $$('.topnav a').forEach((a) => a.setAttribute('aria-current', a.getAttribute('href') === '#' + v ? 'page' : 'false'));
  $main.scrollTop = 0; hideTip(); closeDrawer();
  try { if (!vInit[v]) { vInit[v] = true; V[v].init(); } V[v].show && V[v].show(); } catch (e) { console.error(e); }
}
const go = (v) => { if (location.hash === '#' + v) route(); else location.hash = v; };

/* ================= OVERVIEW v7: one claim, one map, one chart ================= */
const cfgAt = (u) => Object.assign(JSON.parse(JSON.stringify(C)), { planning_utilisation: u });
const fastAt = (p, u, sc = 'today') => { const n = run(p, cfgAt(u), sc).need; return n.L3 + n.L3_bus; };
V.overview = {
  scen: 'today',
  init() {
    const el = $('#v-overview');
    el.innerHTML = `<section class="hero6" aria-label="India: fast chargers needed by state, with Maharashtra as the pilot">
        <div class="mapbox hm6" id="hm"></div><svg class="leaders" id="hlead" aria-hidden="true"></svg><div id="htags"></div>
        <aside class="brief6" id="brief6"></aside>
        <div class="htools" id="htools"><div class="search" id="ov-s"></div>${seg('scen', [['today', 'Today'], ['trend', '2030']], this.scen)}</div>
        <div class="hleg" id="hleg"></div>
      </section>
      <section class="stats7" id="k4" aria-label="Key figures"></section>
      <div class="row7"><section class="panel7" id="share7"></section><section class="panel7" id="pd"></section></div>
      <section class="panel7" id="dec"></section>
      <div id="pbrief" aria-hidden="true"></div>`;
    searchBox($('#ov-s'), (x) => { V.map.pending = x; go('map'); });
    bindSeg($('#htools'), (k, v) => { this.scen = v; this.fill(); });
    const m = (this.m = new GeoMap($('#hm'), D.states, { label: 'Map of India, states by priority for fast chargers, Maharashtra in focus', pad: PH ? [70, 16, 16, 16] : [80, 60, 40, 470] }));
    glassify(m); m.leg.remove(); m.zoom.filter((e) => (e.type === 'wheel' ? e.ctrlKey || e.metaKey : !e.button)); m.onzoom = () => { this.placeMap(); };
    m.draw = () => {
      basemap(m);
      m.L.area.selectAll('path').data(D.states, (f) => f.properties.state).join('path').attr('class', (f) => 'st d6' + (f.properties.state === 'MH' ? ' mh6' : '')).attr('d', m.path).on('mousemove', (e, f) => showTip(e, `<b>${esc(f.properties.state_name)}</b><br>${nf(fast(f.properties, this.scen))} fast chargers needed (60 kW and bus)<br>${short(f.properties.total)} EVs<small>Click to open</small>`)).on('mouseleave', hideTip).on('click', (e, f) => { V.map.pending = { k: 's', id: f.properties.state }; go('map'); });
      m.L.area.selectAll('path.mh6').raise();
      towns(m, (t) => t[3] > 6000000);
      this.paintMap();
    };
    m.after = () => { this.placeMap(); declutter(m, '#htags .tg5, #hlead circle'); setTimeout(() => declutter(m, '#htags .tg5, #hlead circle'), 350); };
    this.fill();
  },
  show() { requestAnimationFrame(() => { this.placeMap(); if (this.m) declutter(this.m, '#htags .tg5, #hlead circle'); }); },
  paintMap() {
    const m = this.m; if (!m || !m.W) return; const sc = this.scen;
    /* same colours and pins as the Map screen; Maharashtra in full colour, the rest of India behind it */
    m.L.area.selectAll('path').transition().duration(RM ? 0 : 400).attr('fill', (x) => PC[prioOf('s', x.properties)]);
    const items = states.filter((p) => fast(p) >= 200).map((p) => { const f = D.states.find((x) => x.properties.state === p.state), [lon, lat] = m.proj.invert(centroid(m, f)), v = fast(p, sc); return { id: 's' + p.state, lon, lat, c: PC[prioOf('s', p)], label: nf(v), key: p.state, tip: `<b>${esc(p.state_name)}</b><br>${nf(v)} fast chargers needed ${sc === 'today' ? 'today' : 'by 2030'}<small>Click to open</small>` }; });
    /* keep the larger of two pins that would touch on screen */
    const keep = []; items.sort((x, y) => fast(stateBy[y.key]) - fast(stateBy[x.key])).forEach((it) => { const [x, y] = m.px(it.lon, it.lat); if (keep.every((k) => Math.hypot(k.x - x, k.y - y) > 50)) keep.push(Object.assign(it, { x, y })); });
    pins(m, keep, (d) => { V.map.pending = { k: 's', id: d.key }; go('map'); });
    m.L.pt.selectAll('text.pt').style('font-size', '13px'); m.L.pt.selectAll('g.pin').classed('pin-mh', (d) => d.key === 'MH');
    m.rescale();
    $('#hleg').innerHTML = `<b>Priority for fast chargers</b><div class="pk">${['High', 'Medium', 'Low'].map((k) => `<span><i style="background:${PC[k]}"></i>${k}</span>`).join('')}</div><div class="lgl">Pins show fast chargers needed ${sc === 'today' ? 'today' : 'by 2030'}</div><div class="lgl lgm"><i></i>Maharashtra, our pilot state</div>`;
  },
  fill() {
    const sc = this.scen, yr = sc === 'today' ? 'today' : 'by 2030', mhN = run(MH, C, sc).need, inN = run(IN, C, sc).need, mhF = mhN.L3 + mhN.L3_bus, inF = inN.L3 + inN.L3_bus;
    const apAll = sum(D.approvals, (r) => r.chargers_approved), apMH = apOf('MH'), stIN = sum(states, (p) => p.stations_fast_mop_dec2025 || 0), stMH = MH.stations_fast_mop_dec2025, pune = distBy.Pune;
    const dShare = mhF / inF, sShare = stMH / stIN, aShare = apMH / apAll, lo = fastAt(MH, 0.25, sc), hi = fastAt(MH, 0.10, sc);
    const ends = orderNodes(nh48).filter((x) => !x.h), e0 = ends[0].t, e1 = ends[ends.length - 1].t;
    const nm = (t) => (t.NAME11 === t.district_key.split(' (')[0] ? t.NAME11 : `${t.NAME11} (${t.district_key.split(' (')[0]})`); this.ends = `${nm(e0)} to ${nm(e1)}`;
    const mid = ends[Math.floor(ends.length * 0.62)];
    const mhc = d3.geoCentroid(D.states.find((x) => x.properties.state === 'MH'));
    this.TM = [];
    $('#htags').innerHTML = this.TM.map(([, , , c, h, t], i) => `<button type="button" class="tg5 t-${c}" data-i="${i}"><span><b>${esc(h)}</b><small>${t}</small></span></button>`).join('');
    $$('#htags .tg5').forEach((b) => (b.onclick = () => { V.map.pending = { k: 's', id: 'MH' }; go('map'); }));
    this.placeMap(); this.paintMap(); if (this.m && this.m.W) requestAnimationFrame(() => declutter(this.m, '#htags .tg5, #hlead circle'));
    /* the claim: three shares of India, one comparison */
    const bars = [['Fast-charging demand', dShare, 'Our model, VAHAN 30 Nov 2026'], ['Public fast stations today', sShare, 'Ministry of Power, Dec 2025'], ['PM E-DRIVE chargers approved', aShare, `${nf(apMH)} of ${nf(apAll)}, Lok Sabha 22 Jul 2026`]];
    const bmax = Math.max(dShare, sShare, 0.01) * 1.15;
    $('#brief6').innerHTML = `
      <h1 class="big6">India needs ${nf(inF)} fast chargers ${yr}. The money is not following the need.</h1>
      <p class="lede6">Take Maharashtra: it has ${pc(dShare)} of India's fast-charging demand and ${pc(sShare)} of its fast stations, but ${nf(apMH)} of the ${nf(apAll)} chargers approved under PM E-DRIVE.</p>
      <small class="bh6">Maharashtra's share of India</small>
      <div class="bars7">${bars.map(([l, v, s], i) => `<div class="b7 ${i === 2 ? 'hot' : ''}"><div class="bl"><span>${l}</span><b>${pc(v)}</b></div><div class="bt"><i data-w="${((v / bmax) * 100).toFixed(1)}"></i></div><small>${s}</small></div>`).join('')}</div>
      <div class="acts6"><button class="btn pri" type="button" id="b6print">Print the brief</button><button class="btn" type="button" id="b6csv">District CSV</button></div>`;
    setTimeout(() => $$('#brief6 [data-w]').forEach((e) => (e.style.width = Math.max(0.8, +e.dataset.w) + '%')), 60);
    const distCSV = () => toCSV([...dists].sort((a, b) => b.need_chargers_L3 - a.need_chargers_L3), [['district', (p) => p.district_key], ['ev_total', (p) => p.total], ...LEV.map((l) => ['need_' + l + '_' + sc, (p) => run(p, C, sc).need[l]]), ['swap_stations_' + sc, (p) => run(p, C, sc).need.swap]]);
    $('#b6csv').onclick = () => download(`neuravolt_maharashtra_districts_${sc}.csv`, distCSV());
    $('#b6print').onclick = () => this.print();
    /* stat cards: numbers only, each says what it is made of */
    this.CSV = [
      () => toCSV(states, [['state', (p) => p.state_name], ['fast_60kW_' + sc, (p) => run(p, C, sc).need.L3], ['bus_' + sc, (p) => run(p, C, sc).need.L3_bus]]),
      () => toCSV([MH], [['state', (p) => p.state_name], ['fast_60kW_' + sc, () => mhN.L3], ['bus_' + sc, () => mhN.L3_bus], ['at_25pct_use', () => lo], ['at_10pct_use', () => hi]]),
      () => toCSV(states, [['state', (p) => p.state_name], ['public_fast_stations_mop_dec2025', (p) => p.stations_fast_mop_dec2025], ['public_slow_stations_mop_dec2025', (p) => p.stations_slow_mop_dec2025]]),
      () => toCSV(D.approvals, [['state', (r) => r.state_name || r.code], ['pm_edrive_approved', (r) => r.chargers_approved], ['installed', (r) => r.installed]]),
    ];
    const card = (i, label, v, note, src) => `<div class="s7"><span class="sl">${label}</span><b class="sv chg">${v}</b><span class="sn">${note}</span><div class="kf6"><a href="#method">${src}</a><button type="button" class="dl6" data-i="${i}" aria-label="Download ${label} as CSV">CSV</button></div></div>`;
    $('#k4').innerHTML = [
      card(0, `Fast chargers India needs ${yr}`, nf(inF), `${nf(inN.L3)} at 60 kW and ${nf(inN.L3_bus)} for buses`, 'Source: our model'),
      card(1, `Fast chargers Maharashtra needs ${yr}`, nf(mhF), `${nf(mhN.L3)} at 60 kW and ${nf(mhN.L3_bus)} for buses. ${nf(lo)} to ${nf(hi)} if chargers are busy 25% to 10% of the day`, 'Source: our model'),
      card(2, 'Public fast stations in India', nf(stIN), `${nf(stMH)} in Maharashtra. A station has one or more chargers`, 'Source: Ministry of Power'),
      card(3, 'PM E-DRIVE chargers approved', nf(apAll), `${nf(apMH)} for Maharashtra. ${nf(sum(D.approvals, (r) => r.installed || 0))} installed so far`, 'Source: Lok Sabha, Jul 2026'),
    ].join('');
    $$('#k4 .dl6').forEach((b) => (b.onclick = () => download(['neuravolt_fast_need_by_state', 'neuravolt_mh_fast_need', 'neuravolt_fast_stations_by_state', 'neuravolt_pm_edrive'][+b.dataset.i] + '.csv', this.CSV[+b.dataset.i]())));
    /* main chart: demand share vs approval share, by state */
    const apSum = apAll, rows = [...states].filter((p) => fast(p, sc) > 0).sort((a, b) => fast(b, sc) - fast(a, sc)).slice(0, 9).map((p) => [p, fast(p, sc) / inF, apOf(p.state) / apSum]);
    const mx = Math.max(...rows.map((r) => Math.max(r[1], r[2])));
    $('#share7').innerHTML = `<div class="ph7"><h2>Who needs fast chargers, and who got the approvals</h2><p>Share of India, top 9 states by fast-charging demand</p></div>
      <div class="lg7"><span><i class="k-d"></i>Share of demand</span><span><i class="k-a"></i>Share of PM E-DRIVE approvals</span></div>
      <div class="sh7">${rows.map(([p, d, a]) => `<div class="sr ${p.state === 'MH' ? 'mh' : ''}"><span class="nm7">${esc(p.state_name.replace('NCT of ', ''))}</span><div class="pr7"><i class="d" style="width:${((d / mx) * 100).toFixed(1)}%"></i><i class="a" style="width:${Math.max(a ? 0.6 : 0, (a / mx) * 100).toFixed(1)}%"></i></div><span class="v7">${pc(d)}</span><span class="v7 a7">${pc(a)}</span></div>`).join('')}</div>
      <div class="kf6"><a href="#method">Sources: our model, Lok Sabha answer of 22 Jul 2026</a><button type="button" class="dl6" id="sh7csv">CSV</button></div>`;
    $('#sh7csv').onclick = () => download('neuravolt_demand_vs_approvals.csv', toCSV(rows, [['state', (r) => r[0].state_name], ['share_of_fast_demand', (r) => r[1].toFixed(4)], ['share_of_pm_edrive_approvals', (r) => r[2].toFixed(4)]]));
    /* ranked districts */
    const pdl = [...dists].sort((a, b) => run(b, C, sc).need.L3 - run(a, C, sc).need.L3).slice(0, 8), mxp = run(pdl[0], C, sc).need.L3;
    $('#pd').innerHTML = `<div class="ph7"><h2>Maharashtra districts to start with</h2><p>60 kW fast chargers needed ${yr}</p></div>${pdl.map((p, i) => { const n = run(p, C, sc).need.L3; return `<button type="button" class="pr6" data-id="${esc(p.district_key)}"><span class="rk">${i + 1}</span><span class="nm"><b>${esc(p.district_key.split(' (')[0])}</b></span><span class="bw"><i style="width:${((n / mxp) * 100).toFixed(0)}%"></i></span><b class="nv">${nf(n)}</b></button>`; }).join('')}`;
    $$('#pd .pr6').forEach((b) => (b.onclick = () => { V.map.pending = { k: 'd', id: b.dataset.id }; go('map'); }));
    /* decisions: one flat list */
    const pl = V.budget.calc({ budget: 50, kw: 60, govt: 'govt', scen: 'today', basis: 'capex', site: 4 }), unit = C.costs_rs_lakh.ccs2_50kw_evse + C.costs_rs_lakh.upstream_le_100kw;
    $('#dec').innerHTML = `<div class="ph7"><h2>Three decisions for the state</h2><p>Each one opens the screen with its numbers</p></div>
      <ol class="dl7">
        <li><span class="dn">1</span><div><b>Ask the Ministry of Heavy Industries for a PM E-DRIVE fast-charger allocation</b><span>Maharashtra holds ${pc(dShare)} of India's fast-charging demand and has ${nf(apMH)} approvals. Its ${nf(run(MH).need.L3)} needed 60 kW chargers cost ₹${nf((run(MH).need.L3 * unit) / 100, 0)} crore at ₹${nf(unit, 2)} lakh each.</span></div><a class="btn" href="#map" id="d1map">Open on the map</a></li>
        <li><span class="dn">2</span><div><b>Spend a first ₹50 crore on ${nf(pl.give)} fast chargers in ${pl.units.filter((u) => u.a).length} districts</b><span>An example budget, set on the budget screen. Districts get chargers in proportion to need; inside each, towns near a highway and far from listed chargers go first.</span></div><a class="btn" href="#budget">Open the budget</a></li>
        <li><span class="dn">3</span><div><b>Build NH 48 first: ${nf(2 * nh48.n20.length)} stations, ${nf(2 * nh48.n100.length)} of them for trucks</b><span>${esc(this.ends)}, one pair every 20 km as the MoP 2024 guidelines set, each with a named host town.</span></div><a class="btn" href="#highways">Open the corridor</a></li>
      </ol>`;
    $('#d1map').onclick = () => (V.map.pending = { k: 's', id: 'MH' });
    if (this.flash) $$('#v-overview .chg').forEach((e) => { e.classList.remove('flash'); void e.offsetWidth; e.classList.add('flash'); });
    this.flash = true;
  },
  placeMap() {
    const m = this.m; if (!m || !m.W || !this.TM) return; const host = $('.hero6').getBoundingClientRect(), mb = $('#hm').getBoundingClientRect(), ox = mb.left - host.left, oy = mb.top - host.top;
    const tags = $$('#htags .tg5'); let lines = '';
    this.TM.forEach(([ll, dx, dy, c], i) => { const p = m.t.apply(m.px(ll[0], ll[1])); const ax = ox + p[0], ay = oy + p[1], tx = ax + dx, ty = ay + dy; const t = tags[i]; if (!t) return; t.style.left = tx + 'px'; t.style.top = ty + 'px'; lines += `<line x1="${ax}" y1="${ay}" x2="${tx}" y2="${ty}"/><circle cx="${ax}" cy="${ay}" r="5" class="pc t-${c}"/>`; });
    const L = $('#hlead'); L.setAttribute('viewBox', `0 0 ${host.width} ${host.height}`); L.innerHTML = lines;
    declutter(m, '#htags .tg5, #hlead circle');
  },
  print() {
    const sc = this.scen, mhN = run(MH, C, sc).need, mhF = mhN.L3 + mhN.L3_bus, inN = run(IN, C, sc).need, inF = inN.L3 + inN.L3_bus, pl = V.budget.calc({ budget: 50, kw: 60, govt: 'govt', scen: 'today', basis: 'capex', site: 4 });
    const apAll = sum(D.approvals, (r) => r.chargers_approved), stIN = sum(states, (p) => p.stations_fast_mop_dec2025 || 0);
    const top = [...dists].sort((a, b) => b.need_chargers_L3 - a.need_chargers_L3).slice(0, 10);
    /* print CSS hides .app, so the brief must live directly under <body> */
    let pbx = $('#v-overview #pbrief'); if (pbx) { document.querySelectorAll('body > #pbrief').forEach((e) => e.remove()); document.body.appendChild(pbx); }
    pbx = document.querySelector('body > #pbrief');
    pbx.innerHTML = `<h1>Maharashtra gets none of the new charger money</h1><p class="pm">NeuraVolt EV Infra Map. Data as of 30 Nov 2026. Printed ${esc(today)}. ${sc === 'today' ? 'Need today' : 'Need by 2030 at the current trend'}.</p>
      <table><tr><th>Share of India</th><th>Maharashtra</th><th>Source</th></tr><tr><td>Fast-charging demand</td><td>${pc(mhF / inF)}</td><td>NeuraVolt model on VAHAN, 30 Nov 2026</td></tr><tr><td>Public fast stations today</td><td>${pc(MH.stations_fast_mop_dec2025 / stIN)}</td><td>Ministry of Power, Dec 2025</td></tr><tr><td>PM E-DRIVE chargers approved</td><td>${pc(apOf('MH') / apAll)} (${nf(apOf('MH'))} of ${nf(apAll)})</td><td>Lok Sabha answer, 22 Jul 2026</td></tr></table>
      <h2>What the state needs</h2><ul><li>${nf(mhF)} fast chargers: ${nf(mhN.L3)} at 60 kW for cars, taxis and trucks, and ${nf(mhN.L3_bus)} at bus depots. If chargers are busy 25% to 10% of the day instead of 15%, the figure is ${nf(fastAt(MH, 0.25, sc))} to ${nf(fastAt(MH, 0.10, sc))}.</li><li>This is total demand. It is not reduced by the ${nf(MH.stations_fast_mop_dec2025)} public fast stations that exist, because a station holds an unknown number of chargers.</li></ul>
      <h2>Three decisions</h2><ol><li>Ask the Ministry of Heavy Industries for a PM E-DRIVE fast-charger allocation for Maharashtra.</li><li>Spend a first ₹50 crore (an example budget) on ${nf(pl.give)} fast chargers on government land in ${pl.units.filter((u) => u.a).length} districts.</li><li>Build NH 48 first: ${nf(2 * nh48.n20.length)} stations, one pair every 20 km, ${esc(this.ends || '')}.</li></ol>
      <h2>Top 10 districts by 60 kW fast chargers needed today</h2><table><tr><th>#</th><th>District</th><th>EVs</th><th>Needed</th></tr>${top.map((p, i) => `<tr><td>${i + 1}</td><td>${esc(p.district_key)}</td><td>${nf(p.total)}</td><td>${nf(run(p, C, sc).need.L3)}</td></tr>`).join('')}</table>
      <p class="pm">Method: chargers = daily public charging energy by vehicle type, divided by charger power × 24 hours × 15% planned use. 62 automatic data checks pass. Full method and sources on the Method screen.</p>`;
    if (inFrame) { const pb = pbx; pb.classList.add('pview'); pb.setAttribute('aria-hidden', 'false'); pb.insertAdjacentHTML('afterbegin', `<div class="pv-bar"><span>This link blocks the print button. Press Ctrl+P (Cmd+P on a Mac) to print this page, or copy the text.</span><button class="btn sm" type="button" id="pv-copy">Copy the brief</button><button class="btn sm pri" type="button" id="pv-x">Close</button></div>`); $('#pv-copy').onclick = () => exportBox('The one-page brief', pb.innerText.replace(/^.*Close\n/s, ''), 'neuravolt_brief.txt'); $('#pv-x').onclick = () => { pb.classList.remove('pview'); pb.setAttribute('aria-hidden', 'true'); }; $('#pv-x').focus(); return; }
    try { window.print(); } catch (e) { exportBox('The one-page brief', pbx.innerText, 'neuravolt_brief.txt'); }
  },
};
/* hide map labels that collide with a tag, a pin or a bigger label */
function declutter(m, extra) {
  const boxes = [...$$(extra || '.none'), ...$$('.pin', m.host)].map((e) => e.getBoundingClientRect()).filter((r) => r.width);
  const hit = (a, b) => !(a.right < b.left - 2 || a.left > b.right + 2 || a.bottom < b.top - 2 || a.top > b.bottom + 2);
  m.L.lab.selectAll('g.tw').sort((a, b) => b[3] - a[3]).each(function () { const t = this.querySelector('text'), r = t.getBoundingClientRect(); const bad = boxes.some((b) => hit(r, b)); this.style.display = bad ? 'none' : ''; if (!bad) boxes.push(r); });
}

/* ================= MAP EXPLORER ================= */
V.map = {
  st: { layer: 'prio', sel: null, kind: 'in', scen: 'today', mh: false, filt: 'all', tab: 'ov' },
  init() {
    const el = $('#v-map');
    el.innerHTML = `<div class="mapbox" id="mx"></div>
      <div class="glass lpanel"><div class="search" id="mx-s"></div><b id="mx-ttl" style="font-size:15px"></b>${seg('filt', [['all', 'All'], ['High', 'High'], ['Medium', 'Medium'], ['Low', 'Low']], 'all')}<div class="list" id="mx-list"></div></div>
      <div class="glass mtools">${seg('layer', [['prio', 'Priority'], ['gap', 'Gap score'], ['need', 'Chargers needed'], ['fund', 'PM E-DRIVE'], ['ev', 'EVs']], this.st.layer)}<button type="button" class="tgl8" id="mx-ocm" aria-pressed="false">Known stations</button></div>
      <aside class="glass dpanel off" id="mx-d"></aside>`;
    searchBox($('#mx-s'), (x) => this.select(x.k, x.id));
    bindSeg(el, (k, v) => { this.st[k] = v; this.paint(); this.list(); if (k === 'layer' && this.st.kind !== 'in') this.card(); });
    $('#mx-ocm').onclick = (e) => { this.ocm = !this.ocm; e.currentTarget.setAttribute('aria-pressed', this.ocm); this.paint(); };
    this.GS = gapScores('today');
    const m = (this.m = mkMap($('#mx'), D.states, { label: 'Map of India', pad: PH ? [Math.round(innerHeight * 0.42), 16, 80, 16] : [80, 60, 40, 410] }));
    m.draw = () => { basemap(m); this.draw(); };
  },
  show() { if (this.pending) { const x = this.pending; this.pending = null; setTimeout(() => this.select(x.k, x.id), 50); } else if (this.m.W) this.paint(); this.list(); },
  fill(kind) {
    const L = this.st.layer, arr = kind === 'd' ? dists : states;
    if (L === 'prio') return (p) => PC[prioOf(kind, p)];
    const f = { ev: (p) => p.total, need: (p) => allNeed(p, this.st.scen), fund: kind === 'd' ? null : (p) => apOf(p.state), gap: kind === 'd' ? (p) => this.GS[p.district_key].score : (p) => evPerStation(p) }[L]; if (!f) return () => '#dde1d8';
    const sc = fsc(arr.map(f), { ev: GR, need: HT, fund: BL, gap: HT }[L]); return (p) => sc(f(p));
  },
  draw() {
    const m = this.m;
    m.L.area.selectAll('path').data(D.states, (f) => f.properties.state).join('path').attr('class', 'st').attr('d', m.path).on('mousemove', (e, f) => showTip(e, `<b>${esc(f.properties.state_name)}</b><br>${nf(fast(f.properties))} fast chargers needed, ${short(f.properties.total)} EVs<small>Click to open</small>`)).on('mouseleave', hideTip).on('click', (e, f) => this.select('s', f.properties.state));
    m.L.dist.selectAll('path').data(D.districts, (f) => f.properties.district_key).join('path').attr('class', 'st').attr('d', m.path).style('display', 'none').on('mousemove', (e, f) => showTip(e, `<b>${esc(f.properties.district_key)}</b><br>${nf(f.properties.need_chargers_L3)} fast chargers (60 kW) needed`)).on('mouseleave', hideTip).on('click', (e, f) => this.select('d', f.properties.district_key));
    m.L.road.selectAll('path').data(D.routes).join('path').attr('class', 'road').attr('d', (r) => m.path(r.geom)).style('display', 'none');
    this.paint();
  },
  paint() {
    $$('#v-map [data-seg=layer] button').forEach((x) => x.setAttribute('aria-pressed', x.dataset.v === this.st.layer));
    const m = this.m; if (!m.W) return; const mh = this.st.mh, sf = this.fill('s'), df = this.fill('d');
    m.L.area.selectAll('path').classed('sel', (f) => this.st.kind === 's' && f.properties.state === this.st.sel).transition().duration(RM ? 0 : 500).attr('fill', (f) => sf(f.properties)).style('fill-opacity', (f) => (mh ? (f.properties.state === 'MH' ? 0 : 0.18) : 0.72));
    m.L.dist.selectAll('path').style('display', mh ? null : 'none').classed('sel', (f) => this.st.kind === 'd' && f.properties.district_key === this.st.sel).transition().duration(RM ? 0 : 500).attr('fill', (f) => df(f.properties)).style('fill-opacity', 0.74);
    m.L.road.selectAll('path').style('display', mh ? null : 'none');
    towns(m, mh ? (t) => t[4] === 'Maharashtra' && t[3] > 450000 : (t) => t[3] > 6000000);
    const items = (mh ? dists : states).filter((p) => (mh ? p.need_chargers_L3 > 0 : fast(p) >= 150)).map((p) => { const kind = mh ? 'd' : 's', f = D[mh ? 'districts' : 'states'].find((x) => (mh ? x.properties.district_key === p.district_key : x.properties.state === p.state)), [lon, lat] = m.proj.invert(centroid(m, f)), G8 = this.st.layer === 'gap', v = G8 ? (mh ? this.GS[p.district_key].score : Math.round(evPerStation(p))) : mh ? run(p).need.L3 : fast(p); return { id: kind + (p.state || p.district_key), lon, lat, c: PC[prioOf(kind, p)], label: nf(v), tip: `<b>${esc(p.state_name || p.district_key)}</b><br>${nf(v)} ${G8 ? (mh ? 'gap score out of 100' : 'EVs per public station') : 'fast chargers needed'}`, kind, key: p.state || p.district_key }; });
    pins(m, items, (d) => this.select(d.kind, d.key));
    const kp = this.ocm ? OCM : [];
    m.L.node.selectAll('circle.kn').data(kp, (o) => o.id).join('circle').attr('class', 'kn').attr('cx', (o) => m.px(o.lon, o.lat)[0]).attr('cy', (o) => m.px(o.lon, o.lat)[1]).attr('data-r', 4).attr('r', 4 / m.k).on('mousemove', (e, o) => showTip(e, `<b>${esc(o.title || 'Charging station')}</b><br>${esc(o.town || '')}, ${ocmPts(o)} charge points, up to ${nf(o.max_kW || 0)} kW<small>Open Charge Map, 30 Nov 2026</small>`)).on('mouseleave', hideTip);
    m.rescale(); requestAnimationFrame(() => declutter(m));
    const L = this.st.layer;
    const kn = this.ocm ? `<div class="kn8"><i></i>${nf(OCM.length)} known stations (Open Charge Map). It lists about 2% of Maharashtra's stations, so dots show where some are, never how many</div>` : '';
    m.leg.innerHTML = (L === 'gap' ? (mh ? `<b>Gap score, 0 to 100</b><div class="ramp">${HT.map((c) => `<span style="background:${c}"></span>`).join('')}</div><div class="rl"><span>Smaller gap</span><span>Larger gap</span></div><div class="lgn">Pins show the score. Vehicles per charge point 30%, energy 40%, towns far from a station 30%. Confidence low (Open Charge Map, about 2%)</div>` : `<b>EVs per public station</b><div class="ramp">${HT.map((c) => `<span style="background:${c}"></span>`).join('')}</div><div class="rl"><span>Fewer</span><span>More</span></div><div class="lgn">Pins show EVs per station. Ministry of Power counts, Dec 2025</div>`) : L === 'prio' ? `<b>Priority for fast chargers</b><div class="lgi">${['High', 'Medium', 'Low'].map((k) => `<span><i style="background:${PC[k]}"></i>${k}</span>`).join('')}</div><div style="color:var(--mute);font-size:13px;margin-top:4px">Pins show fast chargers needed</div>` : mh && L === 'fund' ? '<b>PM E-DRIVE</b>Shown for states only' : `<b>${{ ev: 'Electric vehicles', need: 'Chargers needed', fund: 'PM E-DRIVE chargers approved' }[L]}</b><div class="ramp">${({ ev: GR, need: HT, fund: BL }[L]).map((c) => `<span style="background:${c}"></span>`).join('')}</div><div class="rl"><span>${L === 'fund' ? 'None' : 'Fewer'}</span><span>More</span></div>`) + kn;
  },
  list() {
    const mh = this.st.mh, f = this.st.filt; $('#mx-ttl').innerHTML = mh ? `<a href="#map" id="mx-back" style="color:var(--blue);text-decoration:underline">India</a> / Maharashtra` : 'All states';
    const G = this.st.layer === 'gap', unit = G ? (mh ? 'gap score' : 'EVs per station') : 'fast';
    let arr = mh ? dists.map((p) => ({ k: 'd', id: p.district_key, n: p.district_key, p, v: G ? this.GS[p.district_key].score : run(p).need.L3, pr: prioD(p.need_chargers_L3) })) : states.map((p) => ({ k: 's', id: p.state, n: p.state_name, p, v: G ? Math.round(evPerStation(p)) : fast(p), pr: prioS(fast(p)) }));
    arr = arr.filter((x) => f === 'all' || x.pr === f).sort((a, b) => b.v - a.v);
    const mx = Math.max(...arr.map((x) => x.v), 1), mev = Math.max(...arr.map((x) => x.p.total), 1);
    $('#mx-list').innerHTML = arr.map((x, i) => `<div class="lc rise ${x.id === this.st.sel ? 'on' : ''}" data-k="${x.k}" data-id="${esc(x.id)}" style="animation-delay:${Math.min(i, 12) * 30}ms" tabindex="0" role="button"><div class="t"><b>${esc(x.n.split(' (')[0])}</b><span class="lv"><b>${nf(x.v)}</b> ${unit}</span></div><div class="mb1"><span class="tr"><span style="width:${((x.v / mx) * 100).toFixed(0)}%"></span></span><span>${short(x.p.total)} EVs</span></div></div>`).join('');
    $$('#mx-list .lc').forEach((c) => { c.onclick = () => this.select(c.dataset.k, c.dataset.id); c.onkeydown = (e) => e.key === 'Enter' && c.click(); });
    const b = $('#mx-back'); if (b) b.onclick = (e) => { e.preventDefault(); this.select('in'); };
  },
  select(kind, id) {
    const m = this.m; Object.assign(this.st, { kind, sel: id || null, mh: kind === 'd' || id === 'MH' });
    const P0 = m.o.pad; m.o.pad = PH ? [Math.round(innerHeight * 0.42), 16, Math.round(innerHeight * 0.45), 16] : [80, 440, 40, 410];
    if (kind === 's') m.fly(D.states.find((f) => f.properties.state === id), 6, 1000, 0.6);
    else if (kind === 'd') m.fly(D.districts.find((f) => f.properties.district_key === id), 9, 1000, 0.72);
    else m.home();
    m.o.pad = P0; this.paint(); this.list(); this.card();
  },
  card() {
    const st = this.st, d = $('#mx-d'); if (st.kind === 'in') { d.classList.add('off'); return; }
    const kind = st.kind, p = kind === 's' ? stateBy[st.sel] : distBy[st.sel], name = kind === 's' ? p.state_name : p.district_key, pr = prioOf(kind, p), n = run(p, C, st.scen).need, v = vehOf(p);
    const tw = kind === 'd' ? (townsBy[p.district_key] || []).slice(0, 3) : [];
    const VPH = { L_2W: 'scoot', L_3W: 'rick', M1: 'gov', M2M3: 'bus' };
    const tabs = kind === 'd' ? { ov: 'Overview', gap: 'Gap', veh: 'Vehicles', chg: 'Chargers', ctx: 'Grid' } : { ov: 'Overview', veh: 'Vehicles', chg: 'Chargers', ctx: 'On the ground' };
    if (!tabs[st.tab]) st.tab = 'ov';
    const gs = kind === 'd' ? this.GS[p.district_key] : null;
    const body = {
      ov: `<div class="stat3"><div><small>EVs</small><b class="n" data-c="${p.total}">0</b></div><div><small>Fast + bus chargers</small><b class="n" data-c="${n.L3 + n.L3_bus}">0</b></div><div><small>Chargers, all 5 types</small><b class="n" data-c="${sum(LEV, (l) => n[l])}">0</b></div></div><p class="defn">Plus ${nf(n.swap)} battery-swap stations, counted separately because a swap station is not a charger.</p>
        <div class="callbox">${kind === 's' ? `${esc(name)} needs ${nf(n.L3 + n.L3_bus)} fast chargers ${st.scen === 'today' ? 'today' : 'by 2030'}. It has ${nf(p.stations_fast_mop_dec2025)} public fast stations (MoP) and ${nf(apOf(p.state))} PM E-DRIVE approvals.` : `Put ${nf(n.L3)} fast chargers in ${esc(name)}${tw.length ? ', starting at ' + tw.map((t) => esc(t.NAME11)).join(', ') : ', on public land such as BEST depots and BMC parking'}.`}</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">${kind === 'd' || st.sel === 'MH' ? `<a class="btn pri sm" href="#budget" id="d-plan">Plan a budget here</a><a class="btn sm" href="#highways">See highways</a>` : `<button class="btn pri sm" type="button" id="d-mh">Open Maharashtra districts</button>`}<a class="btn sm" href="#method" id="d-run">Run the model here</a></div>`,
      veh: `<div class="vtiles">${VEH.map(([k, l, ic]) => `<div class="vt"><div class="im"><svg aria-hidden="true"><use href="#${ic || 'i-car'}"/></svg></div><div><b>${short(v[k])}</b><small>${l}</small></div></div>`).join('')}</div>`,
      chg: `<div style="margin-bottom:10px">${seg('scen', [['today', 'Today'], ['trend', '2030'], ['target', '2030, 30% EV sales']], st.scen)}</div><div class="ntiles">${KIND.map((l) => `<div class="nt"><div class="mini">${rend(l, 1)}</div><div><b class="n" data-c="${n[l]}">0</b><small>${KN2[l]}, ${KSPEC[l][0]}</small></div></div>`).join('')}</div>`,
      gap: gs ? `<div class="gs8"><div class="gsh"><b>${nf(gs.score)}</b><span>Gap score out of 100, rank ${gs.rank} of 35<br>Confidence: low. Supply side uses Open Charge Map, about 2% of real stations</span></div>
        <p class="defn" style="margin:0">Priority is how many chargers are needed. The gap score compares need with the stations we can see, so a district can be high priority and score low.</p>
        ${[['G1', 'Vehicles per charge point', gs.G1, `${nf(Math.round(gs.g1f))} cars, taxis and goods EVs per known fast charge point; ${nf(Math.round(gs.g1s))} two- and three-wheelers per known slow point`, '30%'], ['G2', 'Energy needed against supply', gs.G2, `Public charging needs ${nf(Math.round(gs.kwhPub))} kWh a day; known points can supply ${nf(Math.round(gs.cap))}`, '40%'], ['G3', 'Towns far from a station', gs.G3, gs.far == null ? 'No taluka towns on file' : `${pc(gs.far)} of its ${gs.towns} taluka towns are more than 10 km from a known station`, '30%']].map(([c, l, v, t, w]) => `<div class="gr8"><div class="grh"><span><b>${c}</b> ${l}, weight ${w}</span><b>${nf(v)}</b></div><div class="bt"><i style="width:${v}%"></i></div><small>${t}</small></div>`).join('')}
        <div class="g48"><b>G4 Grid, not in the score</b><span>${gs.G4}</span></div>
        <p class="defn">Based on ${nf(gs.kst)} known stations in the district. Every district looks short, so use the ranking, not the ratios.</p><button class="btn sm" type="button" id="fund8">Fund this district on the Budget screen</button></div>` : '',
      ctx: kind === 's' ? `<div class="kv"><span>EVs per public station (MoP)</span><span>${nf(Math.round(evPerStation(p)))}</span><span>Fast / slow stations (MoP)</span><span>${nf(p.stations_fast_mop_dec2025)} / ${nf(p.stations_slow_mop_dec2025)}</span><span>BHEL portal stations</span><span>${nf(p.stations_bhel_30mar2026)}</span><span>Cars and taxis per fast station</span><span>${nf(p.cars_cabs_per_fast_station)}</span><span>PM E-DRIVE approved</span><span>${nf(apOf(p.state))}</span></div>` : `<div class="kv"><span>People (Census 2011)</span><span>${short(p.Population)}</span><span>EVs per 1,000 people</span><span>${nf(p.ev_per_1000_people, 1)}</span><span>National highway</span><span>${nf(p.nh_km_gis_layer)} km</span><span>Substations with spare power</span><span>${p.msedcl_list_covers_district ? nf(p.msedcl_substations_spare_listed) : 'not listed'}</span>${ok(p.spare_MW_listed) ? `<span>Spare power listed</span><span>${nf(p.spare_MW_listed)} MW</span>` : ''}</div>`,
    };
    d.classList.remove('off');
    d.innerHTML = `<div class="dp-h"><div><span class="pri7">${pr} priority</span><h2>${esc(name)}</h2></div><button class="x" type="button" id="d-x" aria-label="Close">✕</button></div>
      <div class="tabs" role="tablist">${Object.entries(tabs).map(([k, l]) => `<button type="button" role="tab" data-t="${k}" aria-selected="${st.tab === k}">${l}</button>`).join('')}</div>
      <div id="d-body" class="rise">${body[st.tab]}</div>
      <details><summary>Where these numbers come from</summary>Vehicles: VAHAN, 30 Nov 2026. Stations: Ministry of Power, Dec 2025. Funding: Lok Sabha, 22 Jul 2026. Chargers needed: our model, at 15% planned use (see Method). A station holds one or more chargers, so stations are never subtracted from chargers needed.</details>`;
    $$('[data-c]', d).forEach((e) => countTo(e, +e.dataset.c, (x) => (Math.abs(x) >= 1e5 ? short(x) : nf(x)), 700));
    $$('.tabs button', d).forEach((b) => (b.onclick = () => { st.tab = b.dataset.t; this.card(); }));
    const fb = $('#fund8', d); if (fb) fb.onclick = () => { V.budget.focus = p.district_key; go('budget'); };
    bindSeg(d, (k, v) => { st.scen = v; this.card(); if (st.layer === 'need') this.paint(); });
    $('#d-x').onclick = () => this.select('in');
    const mb = $('#d-mh'); if (mb) mb.onclick = () => this.select('s', 'MH');
    const rr = $('#d-run'); if (rr) rr.onclick = () => { V.method.st.geo = (kind === 'd' ? 'd:' : 's:') + (kind === 'd' ? p.district_key : p.state); if (vInit.method) setTimeout(() => { $('#est-geo').value = V.method.st.geo; V.method.calc(); }, 50); };
    const pb = $('#d-plan'); if (pb) pb.onclick = () => (V.budget.focus = kind === 'd' ? p.district_key : null);
  },
};

/* ================= CHARGER TYPES ================= */
let drawerOpen = false;
function closeDrawer() { $('#drawer').classList.remove('on'); $('#scrim').classList.remove('on'); drawerOpen = false; }
$('#scrim').onclick = closeDrawer;
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && drawerOpen) closeDrawer(); });
V.chargers = {
  st: { scen: 'today', area: 'in' },
  init() { this.render(); },
  render() {
    const el = $('#v-chargers'), P = this.st.area === 'in' ? IN : MH, n = run(P, C, this.st.scen).need, tot = sum(LEV, (k) => n[k]);
    const status = { L3: ['b-r', 'No PM E-DRIVE approvals in Maharashtra'] };
    el.innerHTML = `<div class="topbar"><div><h1>Charger types</h1><div class="sub">Six kinds of public charger, each sized for the vehicles that use it. Click one for details.</div></div><span class="sp"></span>${seg('area', [['in', 'India'], ['mh', 'Maharashtra']], this.st.area)}${seg('scen', [['today', 'Today'], ['trend', '2030'], ['target', '2030, 30% EV sales']], this.st.scen)}</div>
      <div class="cgrid">${KIND.map((k, i) => `<div class="cc rise" style="animation-delay:${i * 70}ms" data-k="${k}" tabindex="0" role="button" aria-label="${KN2[k]} details"><div class="top"><div>${status[k] && this.st.area === 'mh' ? `<span class="badge ${status[k][0]}">${status[k][1]}</span>` : ''}<h3>${KN2[k]}</h3><div class="kw">${KSPEC[k][0]}, ${KSPEC[k][1]}</div><div class="big n" data-c="${n[k]}">0</div><div class="kw">${k === 'swap' ? 'stations' : 'chargers'} needed${this.st.scen === 'today' ? ' today' : ' by 2030'}</div></div><div class="r">${rend(k, 1)}</div></div>
        <div class="bot"><div class="row"><span>Serves</span><b>${KSPEC[k][2]}</b></div>${k === 'swap' ? `<div class="row"><span>Counted as stations, not chargers</span><b>separate</b></div>` : `<div class="row"><span>Share of all chargers needed</span><b>${pc(n[k] / tot, 1)}</b></div><div class="prog"><span data-w="${Math.max(1.5, (n[k] / tot) * 100).toFixed(1)}"></span></div>`}</div></div>`).join('')}</div>`;
    bindSeg(el, (k, v) => { this.st[k] = v; this.render(); });
    $$('[data-c]', el).forEach((e) => countTo(e, +e.dataset.c, nf, 900));
    setTimeout(() => $$('.prog span', el).forEach((s) => (s.style.width = s.dataset.w + '%')), 80);
    $$('.cc', el).forEach((c) => { c.onclick = () => this.open(c.dataset.k); c.onkeydown = (e) => e.key === 'Enter' && c.click(); });
  },
  open(k) {
    const n = run(IN).need, mh = run(MH).need, n30 = run(IN, C, 'trend').need, sp = KSPEC[k];
    const top = [...states].map((p) => [p, run(p).need[k]]).sort((a, b) => b[1] - a[1]).slice(0, 5), mx = top[0][1] || 1;
    const be = C.break_even_utilisation['60kW_govt'];
    $('#drawer').innerHTML = `<button class="dr-x" type="button" id="dr-x" aria-label="Close">✕</button><div class="dr-hero"><div class="l"><span class="badge b-g">${sp[0]}</span><h2>${KN2[k]}</h2><div style="color:var(--mute)">${sp[1]}</div><div style="margin-top:14px;font-size:15px">Used by <b>${sp[2].toLowerCase()}</b></div></div><div class="r">${rend(k)}</div></div>
      <div class="dr-body"><div class="spec"><div><small>Needed in India today</small><b class="n">${nf(n[k])}</b></div><div><small>Needed in Maharashtra</small><b class="n">${nf(mh[k])}</b></div><div><small>India by 2030 (trend)</small><b class="n">${nf(n30[k])}</b></div><div><small>${k === 'L3' ? 'Cost per charger' : 'Power'}</small><b>${k === 'L3' ? '₹' + nf(COSTS().L3, 2) + ' lakh' : sp[0]}</b></div>${k === 'L3' ? `<div><small>Pays back when busy</small><b>${pc(be)}+ of the day</b></div><div><small>PM E-DRIVE subsidy</small><b>100% of wiring</b></div>` : ''}</div>
      <h3 style="font-size:15px;margin-bottom:10px">States that need the most</h3><div style="display:grid;gap:8px">${top.map(([p, v]) => `<div class="tl2"><span>${esc(p.state_name)}</span><span class="tr"><span style="width:${((v / mx) * 100).toFixed(0)}%"></span></span><span class="n" style="text-align:right;font-weight:800">${short(v)}</span></div>`).join('')}</div>
      <div style="display:flex;gap:8px;margin-top:18px;flex-wrap:wrap"><a class="btn pri" href="#map" id="dr-map">See on the map</a>${k === 'L3' ? '<a class="btn" href="#budget">Plan a budget</a>' : ''}</div>
      <p style="color:var(--mute);font-size:13px;margin-top:14px">Sized from each vehicle type's daily km, energy per km and share charged in public, at 15% planned use. Drawing is illustrative.</p></div>`;
    $('#drawer').classList.add('on'); $('#scrim').classList.add('on'); drawerOpen = true;
    $('#dr-x').onclick = closeDrawer; $('#dr-map').onclick = () => { V.map.st.layer = 'need'; closeDrawer(); };
  },
};

/* ================= HIGHWAYS ================= */
V.highways = {
  sel: 'NH 48',
  init() {
    const el = $('#v-highways');
    el.innerHTML = `<div class="mapbox" id="hx"></div><div class="glass hlist"><div><h2 class="pt7">Highway corridors</h2><p class="ps7">A station every 20 km each way, and one for trucks and buses every 100 km, as the MoP 2024 guidelines set</p></div><select id="hx-more" aria-label="All routes"><option value="">All ${D.routes.length} national highway routes</option>${D.routes.map((r) => `<option>${esc(r.route)}</option>`).join('')}</select><div class="list" id="hx-list"></div></div>
      <div class="glass hstats" id="hx-stats"></div><div class="glass tline" id="hx-tl"></div>`;
    const m = (this.m = mkMap($('#hx'), D.districts, { label: 'Maharashtra highways', pad: PH ? [Math.round(innerHeight * 0.44), 16, Math.round(innerHeight * 0.3), 16] : [90, 40, 270, 390] }));
    m.leg.remove();
    m.draw = () => { basemap(m); m.L.area.selectAll('path').data(D.districts).join('path').attr('class', 'st').attr('d', m.path).attr('fill', '#fff').style('fill-opacity', 0.0001).style('pointer-events', 'none'); m.L.road.selectAll('path.road').data(D.routes, (r) => r.route).join('path').attr('class', 'road').attr('d', (r) => m.path(r.geom)); m.L.road.selectAll('path.hit').data(D.routes, (r) => r.route).join('path').attr('class', 'hit').attr('d', (r) => m.path(r.geom)).on('mousemove', (e, r) => showTip(e, `<b>${esc(r.route)}</b><br>${nf(r.km)} km, ${nf(2 * r.n20.length)} stations`)).on('mouseleave', hideTip).on('click', (e, r) => this.pick(r.route)); towns(m, (t) => t[4] === 'Maharashtra'); this.pick(this.sel, true); };
    $('#hx-more').onchange = (e) => e.target.value && this.pick(e.target.value);
    const top = [...D.routes].sort((a, b) => b.km - a.km).slice(0, 12); const tp = top.filter((r) => r.route !== nh48.route); tp.unshift(nh48); top.length = 0; top.push(...tp.slice(0, 12));
    $('#hx-list').innerHTML = top.map((r) => { const nd = orderNodes(r), first = nd[0], last = nd.filter((x) => !x.h).slice(-1)[0]; return `<div class="hc" data-r="${esc(r.route)}" tabindex="0" role="button"><div class="t"><b>${esc(r.route.replace('(G.Q)', ''))}</b><span class="badge b-b">${nf(2 * r.n20.length)} stations</span></div><div class="mini">${r.n20.map((_, i) => `<i style="left:${(i / Math.max(1, r.n20.length - 1)) * 100}%"></i>`).join('')}</div><div class="fromto"><span>${esc(first.t.NAME11)}, ${esc(first.t.district_key.split(' (')[0])}</span><span>${nf(r.km)} km</span><span>${esc(last ? last.t.NAME11 + ', ' + last.t.district_key.split(' (')[0] : '')}</span></div></div>`; }).join('');
    $$('#hx-list .hc').forEach((c) => { c.onclick = () => this.pick(c.dataset.r); c.onkeydown = (e) => e.key === 'Enter' && c.click(); });
  },
  show() { if (this.m.W) this.pick(this.sel, true); },
  pick(rt, quiet) {
    this.sel = rt; const m = this.m, r = D.routes.find((x) => x.route === rt); if (!m.W) return;
    $$('#hx-list .hc').forEach((c) => c.classList.toggle('on', c.dataset.r === rt));
    m.L.road.selectAll('path.road').attr('class', (x) => 'road' + (x.route === rt ? ' on' : '')).attr('stroke-dasharray', null);
    const on = m.L.road.selectAll('path.road').filter((x) => x.route === rt).raise().node();
    if (on && !RM) { const L = on.getTotalLength(); d3.select(on).attr('stroke-dasharray', L).attr('stroke-dashoffset', L).transition().delay(400).duration(1800).ease(d3.easeLinear).attr('stroke-dashoffset', 0).on('end', () => d3.select(on).attr('stroke-dasharray', null)); }
    const nodes = orderNodes(r);
    m.L.node.selectAll('circle').data(nodes).join('circle').attr('class', 'pop').attr('cx', (d) => m.px(...d.c)[0]).attr('cy', (d) => m.px(...d.c)[1]).attr('data-r', (d) => (d.h ? 8 : 6.5)).attr('r', (d) => (d.h ? 8 : 6.5) / m.k).attr('fill', (d) => (d.h ? '#1d2420' : '#fff')).attr('stroke', (d) => (d.h ? '#fff' : '#2f5d62')).attr('stroke-width', 3).attr('vector-effect', 'non-scaling-stroke').style('animation-delay', (d, i) => (RM ? 0 : 0.6 + i * 0.06) + 's').on('mousemove', (e, d) => showTip(e, `<b>${d.h ? 'Heavy-vehicle stop' : 'Stop'} ${d.i}</b>${esc(d.t.NAME11)}, ${esc(d.t.district_key)}<small>${nf(d.d, 1)} km from the town</small>`)).on('mouseleave', hideTip);
    const near = OCM.filter((o) => distToRoute(r, o.lon, o.lat) <= 2);
    m.L.pt.selectAll('circle.kn').data(near, (o) => o.id).join('circle').attr('class', 'kn').attr('cx', (o) => m.px(o.lon, o.lat)[0]).attr('cy', (o) => m.px(o.lon, o.lat)[1]).attr('data-r', 4.5).attr('r', 4.5 / m.k).on('mousemove', (e, o) => showTip(e, `<b>${esc(o.title || 'Charging station')}</b><br>${esc(o.town || '')}, up to ${nf(o.max_kW || 0)} kW<small>Open Charge Map, within 2 km of the road</small>`)).on('mouseleave', hideTip);
    nodes.forEach((n) => (n.kc = nearOCM(n.c[0], n.c[1])));
    m.rescale(); driveCar(m, r); m.fly({ type: 'Feature', geometry: r.geom }, 10, quiet ? 0 : 1000);
    $('#hx-stats').innerHTML = `<div><small>Length in Maharashtra</small><b data-c="${r.km}">0</b> km</div><div><small>Stations needed</small><b data-c="${2 * r.n20.length}">0</b></div><div><small>For trucks and buses</small><b data-c="${2 * r.n100.length}">0</b></div><div class="kn9"><small>Known stations within 2 km</small><b data-c="${near.length}">0</b><span>Open Charge Map, about 2% coverage. Does not reduce the ${nf(2 * r.n20.length)} needed</span></div>`;
    $$('#hx-stats [data-c]').forEach((e) => countTo(e, +e.dataset.c, nf, 700));
    const n20 = nodes.filter((x) => !x.h), W = Math.max(100, n20.length * 9);
    $('#hx-tl').innerHTML = `<div class="rh"><h3>${esc(rt.replace('(G.Q)', ''))}</h3><span class="meta7">${nf(n20.length)} stops, 2 stations each, from ${esc(n20[0].t.NAME11)} to ${esc(n20[n20.length - 1].t.NAME11)}</span><span class="meta7"><i class="far-k"></i>Town name in red: none within 15 km, so the stop needs a highway rest-stop site</span><span class="meta7"><i class="kn-k"></i>Filled stop: a known station within 2 km of the stop. The CSV gives the km for every stop</span><span class="sp"></span><button class="btn sm" type="button" id="hx-csv">Download stops</button></div>
      <div class="tl-track" tabindex="0" aria-label="Stops along the route"><div class="tl-in" style="min-width:${n20.length * 40}px"><div class="ln"></div><div class="ln p" style="opacity:.0"></div>${n20.map((x, i) => `<div class="tn${i % 2 ? ' up' : ''}${x.kc <= 2 ? ' near' : ''}" style="left:calc(48px + ${(i / Math.max(1, n20.length - 1)) * 100}% - ${(i / Math.max(1, n20.length - 1)) * 96}px)"><i style="animation-delay:${0.4 + i * 0.05}s"></i><b>km ${i * 20}</b><span class="${x.d > 15 ? 'far' : ''}">${i && n20[i - 1].t.NAME11 === x.t.NAME11 ? '' : esc(x.t.NAME11)}</span></div>`).join('')}</div></div>`;
    $('#hx-csv').onclick = () => download('neuravolt_' + rt.replace(/\W+/g, '_') + '_stops.csv', toCSV(nodes, [['route', () => rt], ['stop', (n) => n.i], ['type', (n) => (n.h ? 'heavy 100 km' : '20 km')], ['lon', (n) => n.c[0]], ['lat', (n) => n.c[1]], ['stations', () => 2], ['host_town', (n) => n.t.NAME11], ['district', (n) => n.t.district_key], ['km_to_town', (n) => n.d.toFixed(1)], ['km_to_nearest_known_charger_ocm', (n) => n.kc.toFixed(1)]]));
  },
};

/* ================= BUDGET ================= */
const kmNH = (x) => { if (x.nh != null) return x.nh; if (x._nh == null) { let lon = x.lon, lat = x.lat; if (lon == null) { const f = D.districts.find((g) => g.properties.district_key === x.d); [lon, lat] = d3.geoCentroid(f); } x._nh = Math.min(...D.routes.map((r) => distToRoute(r, lon, lat))); } return x._nh; };
V.budget = {
  st: { budget: 50, kw: 60, govt: 'govt', scen: 'today', basis: 'capex', site: 4, evse120: 14.5 }, uptime: 0.65, focus: null,
  calc: R.budget.calc,
  init() {
    const el = $('#v-budget'), s = this.st;
    el.innerHTML = `<div class="mapbox" id="bx"></div><aside class="glass bpanel"><h2>Where should the money go?</h2><p class="ps7">Pick a budget. ₹50 crore is an example, not an allotted sum</p><div class="bval" id="b-val"></div><input type="range" id="b-r" min="5" max="500" step="5" value="${s.budget}" aria-label="Budget in crore rupees"><div class="ticks"><span>₹5 cr</span><span>₹100 cr</span><span>₹250 cr</span><span>₹500 cr</span></div>
      <div class="opts"><label>Charger size</label>${seg('kw', [['60', '60 kW'], ['120', '120 kW']], s.kw)}<label>Land</label>${seg('govt', [['govt', 'Government'], ['other', 'Private']], s.govt)}<label>Need</label>${seg('scen', [['today', 'Today'], ['trend', '2030']], s.scen)}<label>The budget pays for</label>${seg('basis', [['capex', 'Everything'], ['subsidy', 'Only the subsidy']], s.basis)}</div>
      <div class="res3"><div><b id="b-n">0</b><small>fast chargers</small></div><div><b id="b-d">0</b><small>districts</small></div><div><b id="b-mw">0</b><small>MW new load</small></div></div><div id="b-line" style="font-size:13px;color:var(--ink2)"></div>
      <div style="font-weight:800;margin:14px 0 8px">Biggest allocations, funded of needed</div><div id="b-top" style="display:grid;gap:7px"></div>
      <div style="font-weight:800;margin:16px 0 4px">Will they pay back?</div><label for="b-up" style="font-size:13px">If <b id="b-upv"></b> of chargers are working</label><input type="range" id="b-up" min="0.4" max="1" step="0.05" value="${this.uptime}"><div class="gauge" id="b-g"><div class="bl" id="b-bl"></div><div class="nd" id="b-nd"></div></div><div class="ticks" style="margin-top:4px"><span>0%</span><span>10%</span><span>20%</span><span>30% of the day in use</span></div><div class="verdict" id="b-v"></div>
      <div style="display:flex;gap:8px;margin-top:14px"><button class="btn pri sm" type="button" id="b-csv">Download plan</button><button class="btn sm" type="button" id="b-copy">Copy</button></div></aside>
      <aside class="glass sites"><h2 class="pt7">Where the chargers go</h2><p class="ps7">Districts by funded chargers. Inside a district, towns near a highway and far from listed chargers come first</p><div class="list" id="b-sites" tabindex="0" aria-label="Funded chargers by district and town"></div></aside>`;
    const m = (this.m = mkMap($('#bx'), D.districts, { label: 'Funded chargers in Maharashtra', pad: PH ? [Math.round(innerHeight * 0.6), 16, 16, 16] : [30, 350, 30, 420] }));
    m.draw = () => { basemap(m); m.L.area.selectAll('path').data(D.districts, (f) => f.properties.district_key).join('path').attr('class', 'st').attr('d', m.path).attr('fill', '#fff').style('fill-opacity', 0.8).on('mousemove', (e, f) => { const u = this.res && this.res.units.find((x) => x.p.district_key === f.properties.district_key); showTip(e, `<b>${esc(f.properties.district_key)}</b><br>${u ? nf(u.a) + ' of ' + nf(u.need) + ' needed chargers funded' : ''}`); }).on('mouseleave', hideTip); towns(m, (t) => t[4] === 'Maharashtra'); this.render(); };
    $('#b-r').oninput = (e) => { s.budget = +e.target.value; this.render(); };
    bindSeg(el, (k, v) => { s[k] = v; this.render(); });
    $('#b-up').oninput = (e) => { this.uptime = +e.target.value; this.gauge(); };
    const csv = () => toCSV(this.res.sites, [['district', (x) => x.d], ['town', (x) => x.town], ['chargers', (x) => x.n], ['kW', () => this.res.kw], ['cost_rs_lakh', (x) => x.cost.toFixed(2)], ['km_to_NH', (x) => kmNH(x).toFixed(1)]]);
    $('#b-csv').onclick = () => download(`neuravolt_plan_${s.budget}cr.csv`, csv()); $('#b-copy').onclick = () => copy(csv());
  },
  show() { if (this.m.W) this.render(); },
  render() {
    const s = this.st, res = (this.res = this.calc(s)), m = this.m;
    $('#b-val').textContent = `₹${s.budget} crore`;
    countTo($('#b-n'), res.give, nf, 500); countTo($('#b-d'), res.units.filter((u) => u.a > 0).length, nf, 500); countTo($('#b-mw'), (res.give * res.kw) / 1000, (x) => nf(x, 1), 500);
    $('#b-line').innerHTML = `₹${nf(res.capex, 2)} lakh per charger, of which the scheme pays ₹${nf(res.subsidy, 2)} lakh. ${res.N > res.tn ? `<b class="ok">Covers all ${nf(res.tn)} chargers needed at ${res.kw} kW.</b>` : `Covers <b>${pc(res.give / res.tn)}</b> of the ${nf(res.tn)} chargers needed at ${res.kw} kW${s.scen === 'today' && res.kw == 60 ? ` (${nf(fastAt(MH, C.planning_utilisation))} with bus depots)` : ''}.`}`;
    $('#b-top').innerHTML = [...res.units].sort((a, b) => b.a - a.a).slice(0, 6).map((u) => `<div class="tl2"><span>${esc(u.p.district_key.split(' (')[0])}</span><span class="tr"><span style="width:${u.need ? ((u.a / u.need) * 100).toFixed(0) : 0}%"></span></span><span class="n" style="text-align:right">${nf(u.a)}/${nf(u.need)}</span></div>`).join('');
    const byD = d3.groups(res.sites, (x) => x.d).map(([d, xs]) => [d, xs, sum(xs, (x) => x.n)]).sort((a, b) => b[2] - a[2]);
    $('#b-sites').innerHTML = `<table class="bt7"><thead><tr><th>District and towns</th><th class="r">Chargers</th><th class="r">km to NH</th></tr></thead>${byD.map(([d, xs, n]) => `<tbody class="${d === this.focus ? 'fz8' : ''}"><tr class="dg"><th scope="rowgroup">${esc(d.split(' (')[0])}</th><td class="r">${nf(n)}</td><td></td></tr>${xs.map((x) => `<tr><td>${esc(x.town.split(':')[0])}</td><td class="r">${nf(x.n)}</td><td class="r">${nf(kmNH(x), 1)}</td></tr>`).join('')}</tbody>`).join('')}</table>`;
    this.gauge();
    if (this.focus) { const fz = $('#b-sites .fz8'); if (fz) setTimeout(() => fz.scrollIntoView({ block: 'start', behavior: RM ? 'auto' : 'smooth' }), 300); }
    if (!m.W) return;
    const sc = fsc(res.units.map((u) => u.a).filter((a) => a > 0), HT), au = Object.fromEntries(res.units.map((u) => [u.p.district_key, u.a]));
    m.L.area.selectAll('path').transition().duration(RM ? 0 : 500).attr('fill', (f) => (au[f.properties.district_key] > 0 ? sc(au[f.properties.district_key]) : 'url(#zero8)'));
    const st2 = res.sites.filter((x) => x.t), sel = m.L.pt.selectAll('circle').data(st2, (d) => d.t.SDTCODE11);
    sel.exit().remove();
    sel.enter().append('circle').attr('class', 'drop').style('animation-delay', (d, i) => (RM ? 0 : Math.min(i, 120) * 0.012 + 's')).merge(sel).attr('cx', (d) => m.px(d.lon, d.lat)[0]).attr('cy', (d) => m.px(d.lon, d.lat)[1]).attr('data-r', (d) => 3 + Math.sqrt(d.n) * 1.8).attr('r', (d) => (3 + Math.sqrt(d.n) * 1.8) / m.k).attr('fill', '#1d2420').attr('stroke', '#fff').attr('stroke-width', 2).attr('vector-effect', 'non-scaling-stroke')
      .on('mousemove', (e, d) => showTip(e, `<b>${esc(d.town)}</b><br>${nf(d.n)} chargers, ₹${nf(d.cost, 1)} lakh<small>${esc(d.d)}, ${nf(kmNH(d), 1)} km to a highway</small>`)).on('mouseleave', hideTip);
    m.rescale();
    m.leg.innerHTML = `<b>Fast chargers funded</b><div class="ramp">${HT.map((c) => `<span style="background:${c}"></span>`).join('')}</div><div class="rl"><span>Fewer</span><span>More</span></div><div class="lgl"><i class="z8"></i>No chargers at this budget (${res.units.filter((u) => !u.a).length} districts)</div>`;
  },
  gauge() {
    const res = this.res; if (!res) return; const use = C.planning_utilisation * this.uptime, X = (v) => Math.min(100, (v / 0.3) * 100);
    $('#b-upv').textContent = pc(this.uptime); $('#b-g').style.setProperty('--be', X(res.be) + '%'); $('#b-bl').style.left = X(res.be) + '%'; $('#b-nd').style.left = `calc(${X(use)}% - 3px)`;
    $('#b-v').innerHTML = use >= res.be ? `<span class="ok">Pays back:</span> busy ${pc(use, 1)} of the day, break-even is ${pc(res.be, 1)}.` : `<span class="bad">Loses money:</span> busy only ${pc(use, 1)} of the day, break-even is ${pc(res.be, 1)}. Fix broken chargers first.`;
  },
};

/* ================= METHOD ================= */
V.method = {
  st: { geo: 'd:Pune', scen: 'today' },
  init() {
    const el = $('#v-method'), pass = D.reconciliation.filter((r) => String(r.verdict).startsWith('PASS')).length;
    const tbl = (h, rows) => `<div class="tw"><table><thead><tr>${h.map((x) => `<th>${x}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    el.innerHTML = `<div class="topbar"><div><h1>How we calculated it</h1><div class="sub">Vehicle registrations become a charger plan in five steps. Try any area: the numbers match our released data exactly.</div></div></div>
      <section class="fml8" id="fml8" aria-labelledby="fml8-h"><h2 id="fml8-h">The formula, for every area and charger type</h2>
        <p class="fx8" role="math" aria-label="Chargers of type L equal the sum over vehicle types s of vehicles times km a day times kWh per km times public share times type share of L, divided by kW of L times 24 hours times 15 percent">Chargers<sub>L</sub> <i>=</i> <span class="sg8">Σ<sub>s</sub></span> (vehicles <i>×</i> km/day <i>×</i> kWh/km <i>×</i> public share <i>×</i> type share<sub>L</sub>) <i>÷</i> (kW<sub>L</sub> <i>×</i> 24 h <i>×</i> 15%)</p>
        <dl class="lg8"><div><dt>L</dt><dd>charger type: slow 3.3 kW, AC 22 kW, DC 60 kW, bus depot 120 kW</dd></div><div><dt>Σ<sub>s</sub></dt><dd>add up every vehicle type: two-wheelers, autos, cars, taxis, buses, goods</dd></div><div><dt>Top line</dt><dd>energy a day that must come from public chargers, in kWh</dd></div><div><dt>Bottom line</dt><dd>energy one charger gives in a day, busy 15% of the time</dd></div></dl>
        <p class="lv8" id="fml8x" aria-live="polite"></p></section>
      <div class="m7"><div class="ex7" id="ex7"></div><figure class="hl7"><div id="plug7" aria-label="A plug drawn toward a wall socket that it cannot reach"></div><figcaption>Move the pointer near the plug. It reaches for the socket and stops short, the way demand outruns funded chargers</figcaption></figure></div>
      <div class="flow5">${[['i-2w', 'Count vehicles', 'Every EV by type, from VAHAN'], ['i-road', 'Daily distance', 'km a day for each type'], ['i-bolt', 'Energy', 'kWh per km × km'], ['i-plug', 'Public share', 'the part charged outside home'], ['i-check', 'Chargers', 'energy ÷ (kW × 24 h × 15% busy)']].map(([ic, b, s], i) => `<div class="f5 rise" style="animation-delay:${i * 80}ms"><span class="ic"><svg aria-hidden="true"><use href="#${ic}"/></svg></span><b>${i + 1}. ${b}</b><small>${s}</small></div>`).join('')}</div>
      <div class="calc"><div class="card"><div class="ctl"><label for="est-geo">Area</label><select id="est-geo"><option value="in:IN">India</option><optgroup label="States">${[...states].sort((a, b) => a.state_name.localeCompare(b.state_name)).map((p) => `<option value="s:${p.state}">${esc(p.state_name)}</option>`).join('')}</optgroup><optgroup label="Maharashtra districts">${[...dists].sort((a, b) => a.district_key.localeCompare(b.district_key)).map((p) => `<option value="d:${esc(p.district_key)}">${esc(p.district_key)}</option>`).join('')}</optgroup></select></div>
        <div class="ctl"><label for="est-u">How busy each charger is: <span id="est-uv"></span></label><input type="range" id="est-u" min="0.05" max="0.4" step="0.01" value="${C.planning_utilisation}"><span style="font-size:13px;color:var(--mute)">We plan for 15% of the day. Busier chargers mean fewer are needed.</span></div>
        <div class="ctl"><label>Year</label>${seg('scen', [['today', 'Today'], ['trend', '2030'], ['target', '2030, 30% EV sales']], 'today')}</div><div id="est-check"></div></div>
        <div class="card"><h3 id="est-h" style="font-size:20px;margin-bottom:12px"></h3><div class="etiles" id="est-tiles">${KIND.map((l) => `<div class="nt"><div class="mini">${rend(l, 1)}</div><div><b data-n="${l}">0</b><small>${KN2[l]}</small></div></div>`).join('')}</div></div></div>
      <div class="row7"><section class="panel7" id="tor8"></section><section class="panel7"><div class="ph7"><h2>2030 in three views</h2><p>Maharashtra fast chargers needed (60 kW and bus)</p></div><div id="sc8"></div></section></div>
      <h2 style="font-size:20px;margin:6px 0 12px">Seven data layers</h2>
      <div class="l7g">${[['i-2w', 'Vehicles', 'VAHAN, 30 Nov 2026: every state, Maharashtra by district'], ['i-plug', 'Chargers today', 'Ministry of Power, BHEL portal, PM E-DRIVE, Open Charge Map'], ['i-pinmap', 'Boundaries', '36 states and UTs, 35 Maharashtra districts'], ['i-road', 'Roads', 'National highways, 4,270 segments of about 5 km'], ['i-grid', 'People', 'Census 2011: population, urban homes, homes with a car'], ['i-bolt', 'Electricity', 'MSEDCL substations with spare power, power plants, EV tariff'], ['i-rupee', 'Rules and costs', 'MoP 2024 guidelines, PM E-DRIVE costs, BEE charger mix']].map(([ic, b, s]) => `<div class="l7"><div class="im"><svg aria-hidden="true"><use href="#${ic}"/></svg></div><div><b>${b}</b><small>${s}</small></div></div>`).join('')}</div>
      <section class="panel7" style="margin-bottom:16px"><div class="ph7"><h2>How the station sources fit together</h2><p>Counts come from official sources; locations from open data. They are never added together</p></div>
        <table class="bt7"><thead><tr><th>Source</th><th>Type</th><th>What it gives</th><th>Used for</th><th>Confidence</th></tr></thead><tbody>
        <tr><td>Ministry of Power, Dec 2025</td><td>Official</td><td>Public station counts by state, fast and slow</td><td>State comparisons, EVs per station</td><td>High</td></tr>
        <tr><td>BHEL charging portal, 30 Mar 2026</td><td>Official</td><td>Public station counts by state</td><td>Cross-check of the MoP counts</td><td>High</td></tr>
        <tr><td>PM E-DRIVE, Lok Sabha 22 Jul 2026</td><td>Official</td><td>Chargers approved and installed by state</td><td>The funding comparison</td><td>High</td></tr>
        <tr><td>Open Charge Map, 30 Nov 2026</td><td>Open</td><td>${nf(D.ocm.length)} Maharashtra stations with places and power; ${nf(OCM.length)} kept after quality checks and removing ${nf(OCM_DUP)} duplicates within 100 m</td><td>Dots on the map, distances to a known charger, the Gap Score supply side</td><td>Low, about 2% of real stations</td></tr>
        </tbody></table><p class="defn">Rule: official counts set how many; open points only show where some stations are. Stations are never subtracted from chargers needed.</p></section>
      <h2 style="font-size:20px;margin:6px 0 12px">How we know it is right</h2>
      <div class="proof" id="h-proof">${[[`${D.meta.checks}/${D.meta.checks}`, 'data checks pass on the released files'], [selfTest() ? '35/35' : 'check', 'districts reproduce our files exactly on this site'], [`${pass}/${D.reconciliation.length}`, 'match outside sources; the 2 misses are the highway map being 13% short'], [`${D.audit.length}`, 'problems found by an outside reviewer, all handled']].map(([b, s]) => `<div class="pf"><b>${b}</b><small>${s}</small></div>`).join('')}</div>
      <div class="acc"><details><summary>All assumptions, with sources</summary>${tbl(['Vehicle', 'km/day', 'kWh/km', 'Charged in public', 'Charger type'], Object.entries(CFG0.segments).map(([k, q]) => [esc(k), q.km_day, q.kwh_km, pc(q.public_share), Object.entries(q.level_split).map(([l, v]) => KN2[l] + ' ' + pc(v)).join(', ')]))}<p>${Object.values(CFG0._sources).map(esc).join('<br>')}</p></details>
      <details><summary>Checked against outside sources</summary>${tbl(['What', 'Ours', 'Outside', 'Result'], D.reconciliation.map((r) => [esc(r.metric), esc(r.our_value), esc(r.independent_source_value), esc(r.verdict)]))}</details>
      <details id="ratio8"><summary>EVs per public station, every state</summary><div class="tw"><table><thead><tr><th>State</th><th>EVs (VAHAN)</th><th>Public stations (MoP)</th><th>EVs per station</th></tr></thead><tbody>${[...states].sort((a, b) => evPerStation(b) - evPerStation(a)).map((p) => `<tr><td>${esc(p.state_name)}</td><td>${nf(p.total)}</td><td>${nf((p.stations_fast_mop_dec2025 || 0) + (p.stations_slow_mop_dec2025 || 0))}</td><td>${nf(Math.round(evPerStation(p)))}</td></tr>`).join('')}</tbody></table></div><button class="btn sm" type="button" id="ratio-csv">CSV</button></details>
      <details><summary>Independent audit log</summary>${tbl(['#', 'Problem', 'Status'], D.audit.map((r) => [esc(r.finding), esc(r.issue), esc(r.status)]))}</details>
      <details><summary>Known limits</summary><ul>${['Station locations come from Open Charge Map, about 2% of Maharashtra, so we never colour the map by them.', 'Stations and chargers are different units; we never subtract one from the other.', `The highway map has ${nf(Math.round(sum(D.routes_raw, (r) => r.km)))} km of the official 18,459 km and no state expressways, so the Mumbai to Pune Expressway and Samruddhi Mahamarg are not on it yet.`, 'OpenStreetMap stations, fuel pumps and geocoded MSETCL substations are not in this build.', 'One 2030 growth factor for all vehicle types.', 'Sites are taluka towns, not exact plots.', 'Spare substation power in MW is known only for Pune.', 'Charger drawings are illustrations, not specific products.'].map((x) => `<li>${x}</li>`).join('')}</ul></details></div>
      <p class="credits">Base map: Natural Earth (public domain). Plug figure: Hairline by Lucas Marques (MIT licence).</p>`;
    try { if (window.HL && !RM) { this.hl = window.HL.plug($('#plug7'), { intensity: 0.6, label: 'A plug drawn toward a wall socket that it cannot reach' }); } else if (window.HL) { this.hl = window.HL.plug($('#plug7'), { intensity: 0 }); } } catch (e) { console.warn(e); }
    $('#ratio-csv').onclick = () => download('neuravolt_evs_per_station_by_state.csv', toCSV(states, [['state', (p) => p.state_name], ['evs_vahan', (p) => p.total], ['public_stations_mop_dec2025', (p) => (p.stations_fast_mop_dec2025 || 0) + (p.stations_slow_mop_dec2025 || 0)], ['evs_per_station', (p) => evPerStation(p).toFixed(1)]]));
    this.tornado();
    $('#est-geo').value = this.st.geo; $('#est-geo').onchange = (e) => { this.st.geo = e.target.value; this.calc(); };
    $('#est-u').oninput = (e) => { C.planning_utilisation = +e.target.value; this.calc(); };
    bindSeg(el, (k, v) => { this.st.scen = v; this.calc(); });
    this.calc();
  },
  tornado() {
    const base = fastAt(MH, C.planning_utilisation), cfgW = (f) => { const c = JSON.parse(JSON.stringify(C)); f(c); return c; }, mf = (c, sc = 'today') => { const n = run(MH, c, sc).need; return n.L3 + n.L3_bus; };
    const rows = [
      ['How busy each charger is', '25% to 10% of the day', mf(cfgW((c) => (c.planning_utilisation = 0.25))), mf(cfgW((c) => (c.planning_utilisation = 0.1))), 'our planning setting'],
      ['E-bus distance and energy', '148 km at 0.85 kWh, to 200 km at 1.25 kWh', base, mf(cfgW((c) => { c.segments.M2M3.km_day = 200; c.segments.M2M3.kwh_km = 1.25; })), 'ICCT Indore study against the operator figure; open decision'],
      ['Car share charged in public', '7% to 20%', mf(cfgW((c) => (c.segments.M1_car.public_share = 0.07))), base, 'published ranges in our Round 1 method'],
      ['Taxi distance a day', '100 km to 200 km', base, mf(cfgW((c) => (c.segments.M1_cab.km_day = 200))), 'published ranges in our Round 1 method'],
      ['Car distance a day', '20 km to 50 km', mf(cfgW((c) => (c.segments.M1_car.km_day = 20))), base, 'published ranges in our Round 1 method'],
    ].sort((a, b) => b[3] - b[2] - (a[3] - a[2]));
    const lo = Math.min(...rows.map((r) => r[2])), hi = Math.max(...rows.map((r) => r[3])), X = (v) => ((v - lo) / (hi - lo || 1)) * 100;
    $('#tor8').innerHTML = `<div class="ph7"><h2>What moves the answer most</h2><p>Maharashtra fast chargers needed today: ${nf(base)}. Each bar changes one assumption and keeps the rest</p></div>
      <div class="tor">${rows.map(([l, rng, a, b, src]) => `<div class="tr8"><div class="tl8"><b>${l}</b><small>${rng}, ${src}</small></div><div class="tb8"><i class="base" style="left:${X(base)}%"></i><span style="left:${X(a)}%;width:${Math.max(0.6, X(b) - X(a))}%"></span></div><div class="tv8">${nf(a)} to ${nf(b)}</div></div>`).join('')}</div>
      <p class="defn">The black line is today's figure. Each range comes from a published source listed under All assumptions, not from new guesses.</p>`;
    const sc = [['Today', fastAt(MH, C.planning_utilisation), 'VAHAN, 30 Nov 2026'], ['2030, current trend', mf(C, 'trend'), `Each figure × ${CFG0.growth_multiplier_2030.trend}`], ['2030, 30% of sales are EVs', mf(C, 'target'), `Each figure × ${CFG0.growth_multiplier_2030.policy_target_30pct}`]], smax = Math.max(...sc.map((x) => x[1]));
    $('#sc8').innerHTML = sc.map(([l, v, s2]) => `<div class="sc8r"><div class="grh"><span>${l}</span><b>${nf(v)}</b></div><div class="bt"><i style="width:${((v / smax) * 100).toFixed(1)}%"></i></div><small>${s2}. At 25% to 10% use: ${nf(Math.round(v * (C.planning_utilisation / 0.25)))} to ${nf(Math.round(v * (C.planning_utilisation / 0.1)))}</small></div>`).join('');
  },
  calc() {
    const [k, id] = this.st.geo.split(/:(.+)/), p = k === 'in' ? IN : k === 's' ? stateBy[id] : distBy[id], nm = k === 'in' ? 'India' : k === 's' ? p.state_name : id;
    const r = run(p, C, this.st.scen), isDef = JSON.stringify(C) === JSON.stringify(CFG0);
    $('#est-uv').textContent = pc(C.planning_utilisation) + ' of the day'; $('#est-h').textContent = `${nm}: chargers needed ${this.st.scen === 'today' ? 'today' : 'by 2030'}`;
    KIND.forEach((l) => countTo($(`#est-tiles [data-n="${l}"]`), r.need[l], nf, 500));
    let chk = ''; if (isDef && this.st.scen === 'today' && k !== 'in') chk = LEV.every((l) => r.need[l] === p['need_chargers_' + l]) && r.need.swap === p.need_swap_stations ? '<span class="badge b-g">Same as our released data file</span>' : '<span class="badge b-r">Differs from file</span>'; else if (!isDef) chk = `<span class="badge b-a">You changed an assumption</span> <button class="btn sm" type="button" id="est-reset">Reset</button>`;
    $('#est-check').innerHTML = chk; const rb = $('#est-reset'); if (rb) rb.onclick = () => { C = JSON.parse(JSON.stringify(CFG0)); $('#est-u').value = C.planning_utilisation; this.calc(); };
    const q = C.segments.M1_car, rn = run(p, C);
    { const kw = C.charger_kw.L3, d = kw * 24 * C.planning_utilisation, mlt = multOf(C, this.st.scen); $('#fml8x').innerHTML = `<span>${esc(nm)}, DC 60 kW${this.st.scen === 'today' ? ', today' : ', by 2030'}</span> <b>${nf(Math.round(r.kwh.L3))} kWh</b> <i>÷</i> (${kw} kW <i>×</i> 24 h <i>×</i> ${pc(C.planning_utilisation)}) <i>=</i> <b>${nf(Math.round(r.kwh.L3))} ÷ ${nf(Math.round(d))}</b> ${mlt === 1 ? '' : ` <i>×</i> ${mlt.toFixed(1)} growth to 2030`} <i>=</i> <b class="ans8">${nf(r.need.L3)} chargers</b>`; }
    $('#ex7').innerHTML = `<h2>Worked example: ${esc(nm)}, 60 kW fast chargers today</h2>
      <div class="eq7"><span><b>${nf(r.st.M1_car)}</b><small>electric cars</small></span><i>×</i><span><b>${q.km_day} km</b><small>a day</small></span><i>×</i><span><b>${q.kwh_km} kWh</b><small>per km</small></span><i>×</i><span><b>${pc(q.public_share)}</b><small>charged in public</small></span><i>×</i><span><b>${pc(q.level_split.L3)}</b><small>at fast chargers</small></span></div>
      <p class="eqn">Add taxis and goods vehicles the same way: <b>${nf(rn.kwh.L3)} kWh a day</b>. Divide by ${C.charger_kw.L3} kW × 24 hours × ${pc(C.planning_utilisation)} planned use: <b>${nf(rn.need.L3)} fast chargers</b>.</p>
      <p class="eqn s">If chargers are busy 25% of the day, ${nf(run(p, cfgAt(0.25)).need.L3)} are needed; at 10%, ${nf(run(p, cfgAt(0.10)).need.L3)}. Planned use is the assumption that moves the answer most.</p>`;
  },
};

/* ================= ROADMAP ================= */
V.roadmap = {
  init() {
    const el = $('#v-roadmap');
    const ST = [
      ['Prototype', 'Built, Dec 2026', 'National state view, Maharashtra by district, national highways in Maharashtra', 'This app, the offline file, 62 data checks', ['VAHAN by district for Maharashtra', 'MoP and BHEL station counts by state', 'Open Charge Map points', 'NH network and MSEDCL substation list'], true],
      ['Multi-state', 'About 3 months', '10 largest EV states, every district; Samruddhi Mahamarg corridor', 'Automatic monthly VAHAN refresh; DISCOM substation lists for each state', ['VAHAN by district for 10 states', 'District boundaries with LGD codes (the government\'s standard place codes)', 'Each DISCOM\'s substation list', 'State highway network']],
      ['National', 'About 6 to 9 months', 'All 36 states and UTs, districts and an urban grid', 'Direct station feed from the BHEL portal and the national EV app; a checker for PM E-DRIVE proposals', ['Station-level feed from BHEL', 'Urban 1 km grid for large cities', 'PM E-DRIVE proposal files']],
      ['Operational tool', 'Run with MHI, ICAT and state nodal agencies', 'Used every month by the people who fund and approve chargers', 'Grid load checks with each DISCOM; tracking chargers installed against chargers recommended; operator use data through OCPI, the common charger data standard', ['Installation status from PM E-DRIVE', 'Operator use data (OCPI)', 'DISCOM load data']],
    ];
    el.innerHTML = `<div class="topbar"><div><h1>From Maharashtra to all of India</h1><div class="sub">Data formats, codes and norms are settings, so adding a state mostly means loading its data. The model and the 62 checks stay the same.</div></div></div>
      <ol class="rm8">${ST.map(([h, when, scope, adds, data, now], i) => `<li class="rs8${now ? ' cur8' : ''}"><div class="rmh"><span class="rn">${i + 1}</span><div><h2>${h}</h2><span class="rw">${when}</span></div></div><dl><dt>Covers</dt><dd>${scope}</dd><dt>Adds</dt><dd>${adds}</dd><dt>Data it needs</dt><dd><ul>${data.map((d) => `<li>${d}</li>`).join('')}</ul></dd></dl></li>`).join('')}</ol>
      <div class="row7"><section class="panel7"><div class="ph7"><h2>How another state is added</h2><p>The same steps for every state; no code changes</p></div><ol class="steps8">${['Load its VAHAN registrations by RTO and map each RTO to a district', 'Load district boundaries with LGD codes', 'Load its DISCOM substation list and the national highway segments', 'Run the same model settings, the file every number on this site comes from', 'Run the 62 data checks and reconcile totals with VAHAN and the Ministry of Power'].map((s) => `<li>${s}</li>`).join('')}</ol></section>
      <section class="panel7"><div class="ph7"><h2>Already national today</h2><p>What works for every state now</p></div><ul class="ok8"><li>The India map, priority and need for all 36 states and UTs</li><li>The calculator on the Method screen runs for any state</li><li>EVs per public station for every state, from Ministry of Power counts</li></ul><div class="acts6"><button class="btn" type="button" id="rm-ka">Run the model for Karnataka</button></div></section></div>
      <section class="panel7" id="tours"><div class="ph7"><h2>Walk a user's journey</h2><p>Each step is marked Done, Partial or Later. Later steps arrive in the stage shown</p></div><div class="acts6"><button class="btn pri" type="button" data-tour="j1">State EV nodal officer, Maharashtra</button><button class="btn" type="button" data-tour="j2">PM E-DRIVE programme officer, MHI</button></div></section>`;
    $('#rm-ka').onclick = () => { V.method.st.geo = 's:KA'; go('method'); if (vInit.method) setTimeout(() => { $('#est-geo').value = 's:KA'; V.method.calc(); }, 60); };
    $$('#tours [data-tour]').forEach((b) => (b.onclick = () => demo(0, b.dataset.tour)));
  },
};

/* ================= GUIDED DEMO and user journeys ================= */
const TOURS = {
  demo: [
    ['overview', 'India at a glance', 'Fast chargers each state needs today, worked out from registered EVs. Darker means more needed.', () => { const b = $('#htools [data-v=today]'); if (b && b.getAttribute('aria-pressed') !== 'true') b.click(); scrollTo({ top: 0, behavior: RM ? 'auto' : 'smooth' }); }],
    ['overview', 'Is the money following the need?', 'Each state\'s share of demand against its share of PM E-DRIVE approvals. Maharashtra: 17% of demand, 0% of approvals.', () => { setTimeout(() => $('#share7') && $('#share7').scrollIntoView({ behavior: RM ? 'auto' : 'smooth', block: 'center' }), 300); }],
    ['map', 'Every state, one click away', 'Chargers needed and EVs for all 36 states and union territories. Next, we open Maharashtra.', () => { Object.assign(V.map.st, { layer: 'need', scen: 'today' }); V.map.pending = { k: 'in' }; }],
    ['map', 'Maharashtra, district by district', 'All 35 districts, ranked High, Medium or Low by fast chargers needed.', () => { Object.assign(V.map.st, { layer: 'prio', scen: 'today' }); V.map.pending = { k: 's', id: 'MH' }; }],
    ['map', 'Pune needs 143 fast chargers', 'About 3 lakh EVs. The panel names the towns to start in: Daund, Baramati and Indapur.', () => { Object.assign(V.map.st, { layer: 'prio', scen: 'today', tab: 'ov' }); V.map.pending = { k: 'd', id: 'Pune' }; }],
    ['map', 'Where supply falls short', 'Gap score 39 of 100. Marked low confidence: open data lists only about 2% of real stations.', () => { Object.assign(V.map.st, { scen: 'today', tab: 'gap' }); V.map.pending = { k: 'd', id: 'Pune' }; }],
    ['budget', 'What \u20b950 crore buys', '226 fast chargers in 28 districts. Shared by need, then to towns near a highway and far from known chargers.', () => { Object.assign(V.budget.st, { budget: 50, kw: 60, govt: 'govt', scen: 'today', basis: 'capex' }); }],
    ['highways', 'Highways: NH 48 first', '44 stations over 434 km: a pair every 20 km, and 8 for trucks and buses, as the 2024 guidelines ask.', () => { V.highways.sel = 'NH 48'; }],
    ['chargers', 'The right charger for each vehicle', 'The need split by charger type, from slow plugs for scooters to fast chargers for cars and buses.', () => {}],
    ['method', 'How we got 143 for Pune', 'The formula: vehicles \u00d7 km a day \u00d7 energy per km \u00d7 share charged in public, divided by what one charger gives in a day.', () => { setTimeout(() => $('#fml8') && $('#fml8').scrollIntoView({ behavior: RM ? 'auto' : 'smooth', block: 'center' }), 350); }],
    ['roadmap', 'From one state to all of India', 'The model stays the same. Adding a state means loading its data: 10 states next, then all of India.', () => {}],
  ],
  j1: [
    ['map', 'How does Maharashtra compare?', 'The India map: fast chargers needed and EVs per public station for every state.', () => { V.map.st.layer = 'gap'; V.map.pending = { k: 'in' }; }, 'Done'],
    ['map', 'Which districts are short?', 'The Gap Score layer ranks Maharashtra\'s 35 districts on density, energy and access.', () => { V.map.st.layer = 'gap'; V.map.pending = { k: 's', id: 'MH' }; }, 'Done'],
    ['map', 'Why does Pune score badly?', 'The Gap Score tab breaks the score into G1 to G4. A city view at 1 km comes in Stage 3.', () => { V.map.st.tab = 'gap'; V.map.pending = { k: 'd', id: 'Pune' }; }, 'Partial'],
    ['highways', 'Are the corridors covered?', 'NH 48 with stops every 20 km and the known chargers within 2 km. The Mumbai to Pune Expressway comes with the state road data in Stage 2.', () => { V.highways.sel = 'NH 48'; }, 'Partial'],
    ['method', '2030, and what if the assumptions differ?', 'Today, the 2030 trend and the 30% sales target, plus the chart of what moves the answer most.', () => {}, 'Done'],
    ['budget', 'Where should the money go first?', 'Any budget, split by need and then by town.', () => {}, 'Done'],
    ['overview', 'Export a proposal pack', 'The one-page brief and a CSV on every card. A separate pack for each agency comes in Stage 2.', () => {}, 'Partial'],
    ['roadmap', 'Track it every month', 'Monthly VAHAN refresh arrives in Stage 2.', () => {}, 'Later'],
  ],
  j2: [
    ['overview', 'Is money following the gap?', 'Each state\'s share of fast-charging demand against its share of PM E-DRIVE approvals.', () => { setTimeout(() => $('#share7') && $('#share7').scrollIntoView({ behavior: RM ? 'auto' : 'smooth', block: 'center' }), 300); }, 'Done'],
    ['roadmap', 'Is a state\'s site list in the right places?', 'The proposal checker comes in Stage 3, using the same site scores the Budget screen uses.', () => {}, 'Later'],
    ['highways', 'Is spacing within the norms?', 'Stations needed at 20 km, with known chargers within 2 km. Measured spacing needs station-level data from BHEL (Stage 3).', () => { V.highways.sel = 'NH 48'; }, 'Partial'],
    ['roadmap', 'Allocate a national sum across states', 'The national allocation simulator comes in Stage 3.', () => {}, 'Later'],
    ['map', 'Which states have a gap but no proposal?', 'The Gap layer on the India map shows EVs per public station; states with no approvals show 0 in the panel.', () => { V.map.st.layer = 'gap'; V.map.pending = { k: 'in' }; }, 'Partial'],
    ['roadmap', 'Where are approved chargers stuck?', 'The execution tracker comes in Stage 4, once installation status is shared.', () => {}, 'Later'],
    ['method', 'Answers for Parliament', 'EVs per public station for every state, as a table with a CSV.', () => { setTimeout(() => { const d = $('#ratio8'); if (d) { d.open = true; d.scrollIntoView({ block: 'center' }); } }, 400); }, 'Done'],
    ['roadmap', 'Check it every month', 'Monthly refresh arrives in Stage 2.', () => {}, 'Later'],
  ],
};
let dI = -1, dT = 0, dTour = 'demo';
function demo(i, tour) {
  if (tour) dTour = tour; const T = TOURS[dTour];
  clearTimeout(dT); if (i < 0 || i >= T.length) { $('#coach').hidden = true; dI = -1; return; }
  dI = i; const [v, h, p, f, stt] = T[i]; f(); go(v); if (v === 'map' && vInit.map) V.map.show();
  $('#coach').hidden = false; $('#c-step').innerHTML = `${dTour === 'demo' ? 'Guide' : dTour === 'j1' ? 'Nodal officer' : 'MHI officer'}, step ${i + 1} of ${T.length}${stt ? ` <span class="st8 s-${stt.toLowerCase()}">${stt}</span>` : ''}`; $('#c-h').textContent = h; $('#c-p').textContent = p; $('#c-n').textContent = i === T.length - 1 ? 'Finish' : 'Next'; $('#c-b').disabled = i === 0;
  const pb = $('#c-pb'); pb.style.transition = RM ? 'none' : 'transform .3s'; pb.style.transform = `scaleX(${(i + 1) / T.length})`;
}
/* the presenter moves the guide: Next and Back, arrow keys or a clicker (Page Up/Down); it never moves on its own */
$('#c-n').onclick = () => demo(dI + 1); $('#c-b').onclick = () => demo(Math.max(0, dI - 1)); $('#top-demo').onclick = () => demo(0, 'demo'); $('#c-x').onclick = () => demo(-1);
document.addEventListener('keydown', (e) => {
  if (dI < 0 || e.target.closest('input,select,textarea')) return;
  if (['ArrowRight', 'PageDown'].includes(e.key)) { e.preventDefault(); demo(dI + 1); }
  else if (['ArrowLeft', 'PageUp'].includes(e.key)) { e.preventDefault(); demo(Math.max(0, dI - 1)); }
  else if (e.key === 'Escape') demo(-1);
});

window.addEventListener('hashchange', route);
route();
window.NV_TEST = { run, CFG0, dists, states, IN, selfTest, V, R, gapScores, OCM, exportBox, TOURS };
}
