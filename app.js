(() => {
"use strict";
const CFG = window.DUCK_CONFIG || {};
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
const COLORS = { up: "#26a9c9", down: "#eb6263", even: "#8a9690", gold: "#e8c372", series: ["#338ced", "#e76624", "#00a888", "#d28e05"] };
const AV = ["#e8c372","#7fd1e6","#f2a07b","#9fd89a","#c7a6f5","#f5a3c0","#8fb8f5","#e6d27f","#79d6b9","#f0b37a"];

// ---------- formatting ----------
const money = (v, sign = false) => {
  const a = Math.round(Math.abs(v) * 100) / 100, s = a.toLocaleString("en-US", { minimumFractionDigits: a % 1 ? 2 : 0, maximumFractionDigits: 2 });
  return (v < 0 ? "−" : sign && v > 0 ? "+" : "") + "$" + s;
};
const moneyShort = v => { const a = Math.abs(v); const s = a >= 1000 ? (a / 1000).toFixed(a >= 10000 ? 0 : 1).replace(/\.0$/, "") + "k" : Math.round(a); return (v < 0 ? "−$" : "$") + s; };
const pct = v => (isFinite(v) ? (v * 100).toFixed(0) + "%" : "—");
const pctSigned = v => (isFinite(v) ? (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v * 100).toFixed(1) + "%" : "—");
const cls = v => (v > 0 ? "up" : v < 0 ? "down" : "even");
const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const fmtDate = d => `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
const fmtShort = d => `${MONTHS[d.getMonth()]} ’${String(d.getFullYear()).slice(2)}`;
const initials = n => n.split(/\s+/).map(w => w[0]).join("").slice(0, 2).toUpperCase();
const avColor = name => { let h = 0; for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0; return AV[h % AV.length]; };

// ---------- CSV + parsing ----------
function parseCSV(text) {
  const rows = []; let row = [], f = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === ",") { row.push(f); f = ""; }
    else if (c === "\n") { row.push(f); rows.push(row); row = []; f = ""; }
    else if (c !== "\r") f += c;
  }
  if (f !== "" || row.length) { row.push(f); rows.push(row); }
  return rows;
}
function num(s) {
  if (s == null) return null;
  s = String(s).trim(); if (!s) return null;
  let neg = /^\(.*\)$/.test(s) || /^-|^−/.test(s);
  const n = parseFloat(s.replace(/[^0-9.]/g, ""));
  return isNaN(n) ? null : neg ? -n : n;
}
function parseDate(s) {
  s = (s || "").trim(); if (!s) return null;
  let m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (m) { let y = +m[3]; if (y < 100) y += 2000; return new Date(y, +m[1] - 1, +m[2]); }
  const d = new Date(s); return isNaN(d) ? null : d;
}
function parseLog(rows) {
  let hi = rows.findIndex(r => r.some(c => c.trim().toLowerCase() === "names"));
  if (hi < 0) hi = 0;
  const hr = rows[hi], nameCol = hr.findIndex(c => c.trim().toLowerCase() === "names");
  const start = nameCol >= 0 ? nameCol + 1 : 2, labelCol = start - 1, dateCol = Math.max(0, labelCol - 1);
  const seen = {}, cols = [];
  for (let c = start; c < hr.length; c++) {
    let n = (hr[c] || "").trim(); if (!n) continue;
    seen[n] = (seen[n] || 0) + 1; if (seen[n] > 1) n = `${n} (${seen[n]})`;
    cols.push({ c, name: n });
  }
  const games = []; let cur = null;
  for (let i = hi + 1; i < rows.length; i++) {
    const r = rows[i], label = (r[labelCol] || "").trim().toLowerCase();
    if (label.startsWith("buy")) {
      const date = parseDate(r[dateCol]);
      cur = { date, raw: {} }; games.push(cur);
      for (const { c, name } of cols) { const v = num(r[c]); if (v != null) cur.raw[name] = { buyIn: v, payOut: null }; }
    } else if (label.startsWith("pay") && cur) {
      for (const { c, name } of cols) { const v = num(r[c]); if (v != null) { (cur.raw[name] ||= { buyIn: null, payOut: null }).payOut = v; } }
    }
  }
  const out = games.filter(g => g.date && Object.keys(g.raw).length).map((g, i) => {
    const results = Object.entries(g.raw).map(([name, o]) => ({ name, buyIn: o.buyIn || 0, payOut: o.payOut || 0, net: (o.payOut || 0) - (o.buyIn || 0) }))
      .filter(r => r.buyIn || r.payOut);
    return { date: g.date, results };
  }).filter(g => g.results.length).sort((a, b) => a.date - b.date);
  out.forEach((g, i) => { g.id = i; g.pot = g.results.reduce((s, r) => s + r.buyIn, 0); g.key = g.date.toISOString().slice(0, 10); });
  return out;
}

// ---------- stats ----------
function computeStats(games) {
  const P = {};
  for (const g of games) for (const r of g.results) {
    const p = P[r.name] ||= { name: r.name, games: 0, net: 0, buyIn: 0, payOut: 0, wins: 0, losses: 0, evens: 0, best: null, worst: null, hist: [] };
    p.games++; p.net += r.net; p.buyIn += r.buyIn; p.payOut += r.payOut;
    r.net > 0 ? p.wins++ : r.net < 0 ? p.losses++ : p.evens++;
    if (!p.best || r.net > p.best.net) p.best = { net: r.net, game: g };
    if (!p.worst || r.net < p.worst.net) p.worst = { net: r.net, game: g };
    const rank = [...g.results].sort((a, b) => b.net - a.net).findIndex(x => x.name === r.name) + 1;
    p.hist.push({ game: g, ...r, cum: p.net, rank, of: g.results.length });
  }
  for (const p of Object.values(P)) {
    p.winRate = p.wins / p.games; p.roi = p.buyIn ? p.net / p.buyIn : NaN; p.avgBuyIn = p.buyIn / p.games; p.avgNet = p.net / p.games;
    let run = 0, best = 0, bestL = 0, runL = 0;
    for (const h of p.hist) { if (h.net > 0) { run++; runL = 0; } else if (h.net < 0) { runL++; run = 0; } else { run = 0; runL = 0; } best = Math.max(best, run); bestL = Math.max(bestL, runL); }
    p.longestWin = best; p.longestLoss = bestL;
    const last = p.hist[p.hist.length - 1]; let cs = 0; const dir = Math.sign(last.net);
    if (dir) for (let i = p.hist.length - 1; i >= 0 && Math.sign(p.hist[i].net) === dir; i--) cs++;
    p.streak = dir * cs;
    p.firstNight = p.hist[0].game.date; p.lastNight = last.game.date;
    p.peak = Math.max(0, ...p.hist.map(h => h.cum)); p.trough = Math.min(0, ...p.hist.map(h => h.cum));
    p.wonFirst = p.hist.filter(h => h.rank === 1).length;
  }
  return P;
}
function headToHead(games, a, b) {
  let w = 0, l = 0, t = 0, n = 0, aNet = 0, bNet = 0;
  for (const g of games) {
    const ra = g.results.find(r => r.name === a), rb = g.results.find(r => r.name === b);
    if (!ra || !rb) continue; n++; aNet += ra.net; bNet += rb.net;
    ra.net > rb.net ? w++ : ra.net < rb.net ? l++ : t++;
  }
  return { n, w, l, t, aNet, bNet };
}

// ---------- state ----------
const S = { lbAll: false, move: {}, all: [], games: [], P: {}, season: "all", lbSort: "net", lbAsc: false, lbMin: 1, lbQ: "", player: null, cmp: [], night: null, source: "", fetchedAt: null, hash: "" };
const ranked = () => Object.values(S.P).sort((a, b) => b.net - a.net || b.games - a.games);

// ---------- tooltip ----------
const tip = $("#tip");
function showTip(html, e) {
  tip.innerHTML = html; tip.classList.add("show");
  const w = tip.offsetWidth, h = tip.offsetHeight;
  let x = e.clientX + 16, y = e.clientY + 16;
  if (x + w > innerWidth - 8) x = e.clientX - w - 16;
  if (y + h > innerHeight - 8) y = e.clientY - h - 16;
  tip.style.left = Math.max(8, x) + "px"; tip.style.top = Math.max(8, y) + "px";
}
const hideTip = () => tip.classList.remove("show");
const row = (k, v, color) => `<div class="r"><span>${color ? `<i class="sw" style="background:${color}"></i>` : ""}${esc(k)}</span><b class="num">${v}</b></div>`;

// ---------- svg helpers ----------
const NS = "http://www.w3.org/2000/svg";
function svgEl(tag, attrs = {}, parent) { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; }
function niceTicks(min, max, count = 5) {
  if (min === max) { min -= 1; max += 1; }
  const span = max - min, step0 = span / count, mag = Math.pow(10, Math.floor(Math.log10(step0))), err = step0 / mag;
  const step = (err >= 7.5 ? 10 : err >= 3.5 ? 5 : err >= 1.5 ? 2 : 1) * mag;
  const lo = Math.floor(min / step) * step, hi = Math.ceil(max / step) * step, t = [];
  for (let v = lo; v <= hi + step / 2; v += step) t.push(+v.toFixed(6));
  return t;
}
function frame(el, height, padL = 56) {
  el.innerHTML = "";
  const W = Math.max(280, el.clientWidth), H = height, m = { t: 12, r: 18, b: 30, l: padL };
  const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, height: H, role: "img" }, el);
  return { svg, W, H, m, iw: W - m.l - m.r, ih: H - m.t - m.b };
}
function yAxis(f, ticks, y, fmt) {
  const g = svgEl("g", { class: "grid" }, f.svg), a = svgEl("g", { class: "axis" }, f.svg);
  for (const t of ticks) {
    svgEl("line", { x1: f.m.l, x2: f.W - f.m.r, y1: y(t), y2: y(t) }, g);
    const tx = svgEl("text", { x: f.m.l - 10, y: y(t) + 4, "text-anchor": "end" }, a); tx.textContent = fmt(t);
  }
}

// Line chart: series [{name,color,points:[{x:Date,y,meta}]}]
function lineChart(el, series, { height = 300, area = false, xs } = {}) {
  const f = frame(el, height);
  const allPts = series.flatMap(s => s.points);
  if (!allPts.length) { el.innerHTML = `<div class="empty">No games in this range.</div>`; return; }
  const dates = xs || [...new Set(allPts.map(p => +p.x))].sort((a, b) => a - b);
  const x0 = dates[0], x1 = dates[dates.length - 1] === x0 ? x0 + 864e5 : dates[dates.length - 1];
  const ys = allPts.map(p => p.y).concat(0), ticks = niceTicks(Math.min(...ys), Math.max(...ys), 5);
  const y = v => f.m.t + f.ih - (v - ticks[0]) / (ticks[ticks.length - 1] - ticks[0]) * f.ih;
  const x = d => f.m.l + (+d - x0) / (x1 - x0) * f.iw;
  yAxis(f, ticks, y, moneyShort);
  // x labels
  const ax = svgEl("g", { class: "axis" }, f.svg), nLab = Math.max(2, Math.floor(f.iw / 90));
  const step = (x1 - x0) / (nLab - 1);
  for (let i = 0; i < nLab; i++) { const d = new Date(x0 + step * i), t = svgEl("text", { x: x(d), y: f.H - 8, "text-anchor": i === 0 ? "start" : i === nLab - 1 ? "end" : "middle" }, ax); t.textContent = fmtShort(d); }
  svgEl("line", { class: "zero", x1: f.m.l, x2: f.W - f.m.r, y1: y(0), y2: y(0) }, f.svg);
  const defs = svgEl("defs", {}, f.svg);
  series.forEach((s, si) => {
    if (!s.points.length) return;
    const pts = [{ x: s.points[0].x, y: 0, start: true }, ...s.points];
    const d = pts.map((p, i) => `${i ? "L" : "M"}${x(p.x).toFixed(1)},${y(p.y).toFixed(1)}`).join("");
    if (area) {
      const gid = "ga" + Math.random().toString(36).slice(2);
      const lg = svgEl("linearGradient", { id: gid, x1: 0, x2: 0, y1: 0, y2: 1 }, defs);
      svgEl("stop", { offset: "0%", "stop-color": s.color, "stop-opacity": .35 }, lg); svgEl("stop", { offset: "100%", "stop-color": s.color, "stop-opacity": 0 }, lg);
      svgEl("path", { d: d + `L${x(pts[pts.length - 1].x)},${y(0)}L${x(pts[0].x)},${y(0)}Z`, fill: `url(#${gid})` }, f.svg);
    }
    const path = svgEl("path", { d, fill: "none", stroke: s.color, "stroke-width": 2.25, "stroke-linejoin": "round", "stroke-linecap": "round" }, f.svg);
    const len = path.getTotalLength ? path.getTotalLength() : 0;
    if (len) { path.style.strokeDasharray = len; path.style.strokeDashoffset = len; path.getBoundingClientRect(); path.style.transition = `stroke-dashoffset 1.4s cubic-bezier(.3,.7,.2,1) ${si * .12}s`; path.style.strokeDashoffset = 0; }
    const lp = s.points[s.points.length - 1];
    svgEl("circle", { cx: x(lp.x), cy: y(lp.y), r: 4.5, fill: s.color, stroke: "#0c1411", "stroke-width": 2 }, f.svg);
  });
  // hover
  const cross = svgEl("line", { y1: f.m.t, y2: f.m.t + f.ih, stroke: "rgba(255,255,255,.35)", "stroke-dasharray": "3 3", opacity: 0 }, f.svg);
  const dots = series.map(s => svgEl("circle", { r: 5, fill: s.color, stroke: "#0c1411", "stroke-width": 2, opacity: 0 }, f.svg));
  const hit = svgEl("rect", { x: f.m.l, y: f.m.t, width: f.iw, height: f.ih, fill: "transparent" }, f.svg);
  const move = e => {
    const r = f.svg.getBoundingClientRect(), mx = (e.clientX - r.left) * (f.W / r.width);
    let best = dates[0]; for (const d of dates) if (Math.abs(x(d) - mx) < Math.abs(x(best) - mx)) best = d;
    cross.setAttribute("x1", x(best)); cross.setAttribute("x2", x(best)); cross.setAttribute("opacity", 1);
    let html = `<div class="h">${fmtDate(new Date(best))}</div>`;
    series.forEach((s, i) => {
      let p = null; for (const q of s.points) if (+q.x <= best) p = q;
      const exact = s.points.find(q => +q.x === best);
      if (p) { dots[i].setAttribute("cx", x(p.x)); dots[i].setAttribute("cy", y(p.y)); dots[i].setAttribute("opacity", 1); } else dots[i].setAttribute("opacity", 0);
      const v = p ? money(p.y, true) : "—";
      html += row(series.length > 1 ? s.name : "Running total", v, series.length > 1 ? s.color : null);
      if (exact && exact.meta != null) html += `<div class="r"><span>${series.length > 1 ? "&nbsp;&nbsp;that night" : "That night"}</span><b class="num ${cls(exact.meta)}">${money(exact.meta, true)}</b></div>`;
    });
    showTip(html, e);
  };
  hit.addEventListener("pointermove", move); hit.addEventListener("pointerdown", move);
  hit.addEventListener("pointerleave", () => { hideTip(); cross.setAttribute("opacity", 0); dots.forEach(d => d.setAttribute("opacity", 0)); });
}

// Vertical bars: items [{label, value, color?, tip, onClick?}]
function barChart(el, items, { height = 240, diverging = true, fmt = moneyShort, color } = {}) {
  const f = frame(el, height);
  if (!items.length) { el.innerHTML = `<div class="empty">No games in this range.</div>`; return; }
  const vals = items.map(i => i.value).concat(0), ticks = niceTicks(Math.min(...vals), Math.max(...vals), 4);
  const y = v => f.m.t + f.ih - (v - ticks[0]) / (ticks[ticks.length - 1] - ticks[0]) * f.ih;
  yAxis(f, ticks, y, fmt);
  const band = f.iw / items.length, bw = Math.max(2, Math.min(38, band - 2));
  const ax = svgEl("g", { class: "axis" }, f.svg), every = Math.ceil(items.length / Math.max(1, Math.floor(f.iw / 70)));
  items.forEach((it, i) => {
    const cx = f.m.l + band * i + band / 2, v = it.value, top = y(Math.max(0, v)), h = Math.max(1, Math.abs(y(v) - y(0)));
    const fill = it.color || color || (v >= 0 ? COLORS.up : COLORS.down), rr = Math.min(4, bw / 2, h);
    // rounded at data end only
    const x0 = cx - bw / 2, x1 = cx + bw / 2;
    const d = v >= 0
      ? `M${x0},${y(0)}V${top + rr}Q${x0},${top} ${x0 + rr},${top}H${x1 - rr}Q${x1},${top} ${x1},${top + rr}V${y(0)}Z`
      : `M${x0},${y(0)}V${y(v) - rr}Q${x0},${y(v)} ${x0 + rr},${y(v)}H${x1 - rr}Q${x1},${y(v)} ${x1},${y(v) - rr}V${y(0)}Z`;
    const p = svgEl("path", { d, fill }, f.svg);
    p.style.transformOrigin = `${cx}px ${y(0)}px`; p.style.transform = "scaleY(0)"; p.style.transition = `transform .7s cubic-bezier(.3,.7,.2,1) ${Math.min(i * 18, 600)}ms`;
    requestAnimationFrame(() => requestAnimationFrame(() => p.style.transform = "scaleY(1)"));
    const hit = svgEl("rect", { x: f.m.l + band * i, y: f.m.t, width: band, height: f.ih, fill: "transparent", style: it.onClick ? "cursor:pointer" : "" }, f.svg);
    hit.addEventListener("pointermove", e => { p.setAttribute("opacity", .8); showTip(it.tip, e); });
    hit.addEventListener("pointerleave", () => { p.removeAttribute("opacity"); hideTip(); });
    if (it.onClick) hit.addEventListener("click", it.onClick);
    if (i % every === 0 && it.label) { const t = svgEl("text", { x: cx, y: f.H - 8, "text-anchor": "middle" }, ax); t.textContent = it.label; }
  });
  svgEl("line", { class: "zero", x1: f.m.l, x2: f.W - f.m.r, y1: y(0), y2: y(0) }, f.svg);
}

// Horizontal diverging bars for one night
function hBars(el, items) {
  el.innerHTML = "";
  const W = Math.max(280, el.clientWidth), rowH = 30, labW = Math.min(120, W * .28), valW = 74, H = items.length * rowH + 8;
  const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, height: H }, el);
  const max = Math.max(1, ...items.map(i => Math.abs(i.value))), mid = labW + (W - labW - valW) / 2, half = (W - labW - valW) / 2 - 4;
  svgEl("line", { class: "zero", x1: mid, x2: mid, y1: 0, y2: H }, svg);
  items.forEach((it, i) => {
    const yy = i * rowH + 4, w = Math.max(2, Math.abs(it.value) / max * half), pos = it.value >= 0;
    const lab = svgEl("text", { x: 0, y: yy + 18, fill: "#eef2ef", "font-size": 13, "font-weight": 600, style: "cursor:pointer" }, svg); lab.textContent = it.label;
    lab.addEventListener("click", () => goPlayer(it.label));
    const bx = pos ? mid : mid - w, r = Math.min(4, w / 2);
    const d = pos ? `M${bx},${yy + 5}H${bx + w - r}Q${bx + w},${yy + 5} ${bx + w},${yy + 5 + r}V${yy + 21 - r}Q${bx + w},${yy + 21} ${bx + w - r},${yy + 21}H${bx}Z`
                  : `M${mid},${yy + 5}H${bx + r}Q${bx},${yy + 5} ${bx},${yy + 5 + r}V${yy + 21 - r}Q${bx},${yy + 21} ${bx + r},${yy + 21}H${mid}Z`;
    const p = svgEl("path", { d, fill: it.value > 0 ? COLORS.up : it.value < 0 ? COLORS.down : COLORS.even }, svg);
    p.style.transformOrigin = `${mid}px 0`; p.style.transform = "scaleX(0)"; p.style.transition = `transform .6s cubic-bezier(.3,.7,.2,1) ${i * 40}ms`;
    requestAnimationFrame(() => requestAnimationFrame(() => p.style.transform = "scaleX(1)"));
    const v = svgEl("text", { x: W, y: yy + 18, "text-anchor": "end", "font-size": 13, "font-family": "JetBrains Mono, monospace", "font-weight": 700, fill: it.value > 0 ? COLORS.up : it.value < 0 ? COLORS.down : COLORS.even }, svg); v.textContent = money(it.value, true);
    const hit = svgEl("rect", { x: labW, y: yy, width: W - labW - valW, height: rowH, fill: "transparent" }, svg);
    hit.addEventListener("pointermove", e => showTip(it.tip, e)); hit.addEventListener("pointerleave", hideTip);
  });
}
function sparkline(hist, w = 90, h = 26) {
  const pts = [0, ...hist.map(x => x.cum)], min = Math.min(...pts), max = Math.max(...pts), sp = max - min || 1;
  const d = pts.map((v, i) => `${i ? "L" : "M"}${(i / Math.max(1, pts.length - 1) * w).toFixed(1)},${(h - 2 - (v - min) / sp * (h - 4)).toFixed(1)}`).join("");
  const z = h - 2 - (0 - min) / sp * (h - 4), last = pts[pts.length - 1];
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><line x1="0" x2="${w}" y1="${z}" y2="${z}" stroke="rgba(255,255,255,.15)" stroke-dasharray="2 2"/><path d="${d}" fill="none" stroke="${last >= 0 ? COLORS.up : COLORS.down}" stroke-width="1.6" stroke-linejoin="round"/></svg>`;
}

// ---------- count-up ----------
function countUp(el, to, fmt, dur = 1400) {
  const t0 = performance.now();
  const tick = t => { const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 4); el.textContent = fmt(to * e); if (k < 1) requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
}

// ---------- renderers ----------
function renderKPIs(first) {
  const g = S.games, P = ranked();
  const pot = g.reduce((s, x) => s + x.pot, 0);
  let big = null; for (const x of g) for (const r of x.results) if (!big || r.net > big.net) big = { ...r, date: x.date };
  const range = g.length ? `${fmtShort(g[0].date)} – ${fmtShort(g[g.length - 1].date)}` : "";
  const items = [
    { k: "Game nights", v: g.length, f: v => Math.round(v), d: range },
    { k: "Players", v: P.length, f: v => Math.round(v), d: `${P.filter(p => p.games >= 10).length} regulars with 10+ nights` },
    { k: "Money on the felt", v: pot, f: v => "$" + Math.round(v).toLocaleString("en-US"), d: g.length ? `avg ${money(pot / g.length)} a night` : "" },
    { k: "Biggest night", v: big ? big.net : 0, f: v => "+$" + Math.round(v).toLocaleString("en-US"), d: big ? `${big.name} · ${fmtDate(big.date)}` : "" },
  ];
  $("#kpis").innerHTML = items.map((it, i) => `<div class="kpi"><div class="k">${it.k}</div><div class="v" id="kpi${i}">${it.f(it.v)}</div><div class="d">${esc(it.d)}</div></div>`).join("");
  if (first) items.forEach((it, i) => countUp($("#kpi" + i), it.v, it.f));
}

function computeMovement() {
  S.move = {};
  if (S.games.length < 2) return;
  const prev = computeStats(S.games.slice(0, -1)), last = S.games[S.games.length - 1];
  const prevRank = Object.fromEntries(Object.values(prev).sort((a, b) => b.net - a.net || b.games - a.games).map((p, i) => [p.name, i + 1]));
  ranked().forEach((p, i) => { if (!last.results.some(r => r.name === p.name)) return; S.move[p.name] = prevRank[p.name] ? prevRank[p.name] - (i + 1) : "new"; });
}
const moveBadge = n => { const m = S.move[n]; if (m == null || m === 0) return ""; if (m === "new") return `<span class="mv new" title="First night">new</span>`; return `<span class="mv ${m > 0 ? "up" : "down"}" title="${m > 0 ? "Up" : "Down"} ${Math.abs(m)} since the last night">${m > 0 ? "▲" : "▼"}${Math.abs(m)}</span>`; };

function renderRecap() {
  const el = $("#recap"), g = S.games[S.games.length - 1];
  if (!g) { el.innerHTML = ""; return; }
  const rs = [...g.results].sort((a, b) => b.net - a.net), top = rs[0], low = rs[rs.length - 1];
  const days = Math.round((Date.now() - g.date) / 864e5);
  const ago = days <= 0 ? "today" : days === 1 ? "yesterday" : days < 60 ? `${days} days ago` : `${Math.round(days / 30)} months ago`;
  const climber = Object.entries(S.move).filter(([, m]) => typeof m === "number" && m > 0).sort((a, b) => b[1] - a[1])[0];
  el.innerHTML = `<div class="recap-main">
      <p class="eyebrow" style="margin:0 0 8px">Latest night · ${fmtDate(g.date)} · ${ago}</p>
      <h3 class="recap-title"><span>${esc(top.name)}</span> took down <span class="up num">${money(top.net, true)}</span></h3>
      <p class="recap-sub">${g.results.length} players bought in for ${money(g.pot)}.${low.net < 0 ? ` ${esc(low.name)} had the rough night at <span class="down num">${money(low.net, true)}</span>.` : ""}${climber ? ` ${esc(climber[0])} climbed ${climber[1]} spot${climber[1] === 1 ? "" : "s"} on the board.` : ""}</p>
      <button class="btn" id="recapGo">Replay the night →</button>
    </div>
    <ol class="recap-list">${rs.slice(0, 3).map((r, i) => `<li data-p="${esc(r.name)}"><span class="rk">${i + 1}</span><span class="av" style="background:${avColor(r.name)}">${esc(initials(r.name))}</span><span class="nm">${esc(r.name)}</span><b class="num up">${money(r.net, true)}</b></li>`).join("")}</ol>`;
  $("#recapGo").onclick = () => goNight(g.id);
  el.querySelectorAll("li[data-p]").forEach(li => li.onclick = () => goPlayer(li.dataset.p));
}

function renderPodium() {
  const top = ranked().slice(0, 3), order = [1, 0, 2];
  $("#podium").innerHTML = order.filter(i => top[i]).map(i => {
    const p = top[i];
    return `<div class="pod p${i + 1}" data-p="${esc(p.name)}"><div class="medal">${i + 1}</div><div class="nm">${esc(p.name)}</div><div class="net num ${cls(p.net)}">${money(p.net, true)}</div><div class="meta">${p.games} nights · ${pct(p.winRate)} winning nights</div></div>`;
  }).join("");
  $("#podium").querySelectorAll(".pod").forEach(el => el.onclick = () => goPlayer(el.dataset.p));
}

const LB_COLS = [
  { k: "rank", t: "#", l: true },
  { k: "name", t: "Player", l: true, sort: true },
  { k: "net", t: "Net", sort: true },
  { k: "games", t: "Nights", sort: true },
  { k: "winRate", t: "Win %", sort: true, title: "Share of nights finished up" },
  { k: "roi", t: "ROI", sort: true, title: "Net profit ÷ total bought in", x: 2 },
  { k: "buyIn", t: "Bought in", sort: true, x: 1 },
  { k: "avgBuyIn", t: "Avg buy-in", sort: true, x: 1 },
  { k: "best", t: "Best night", sort: true, x: 1 },
  { k: "form", t: "Last 5", l: false, x: 2 },
  { k: "trend", t: "Trend", x: 1 },
];
function renderLeaderboard() {
  const base = ranked(), rankOf = Object.fromEntries(base.map((p, i) => [p.name, i + 1]));
  let list = base.filter(p => p.games >= S.lbMin && p.name.toLowerCase().includes(S.lbQ.toLowerCase()));
  const key = S.lbSort, val = p => key === "best" ? p.best.net : key === "name" ? p.name.toLowerCase() : p[key];
  list.sort((a, b) => { const A = val(a), B = val(b); const c = typeof A === "string" ? A.localeCompare(B) : (isNaN(A) ? -1e9 : A) - (isNaN(B) ? -1e9 : B); return S.lbAsc ? c : -c; });
  const maxAbs = Math.max(1, ...base.map(p => Math.abs(p.net)));
  const head = `<thead><tr>${LB_COLS.map(c => `<th class="${c.l ? "l " : ""}${c.x ? "x" + c.x + " " : ""}${c.sort ? "sort " : ""}${S.lbSort === c.k ? "active " + (S.lbAsc ? "asc" : "") : ""}" data-k="${c.k}" ${c.title ? `title="${c.title}"` : ""}>${c.t}</th>`).join("")}</tr></thead>`;
  const total = list.length, LIMIT = 15, capped = !S.lbAll && !S.lbQ && total > LIMIT;
  if (capped) list = list.slice(0, LIMIT);
  const body = list.map(p => `<tr class="click" data-p="${esc(p.name)}">
    <td class="rank">${rankOf[p.name]}${moveBadge(p.name)}</td>
    <td class="l"><span class="av" style="background:${avColor(p.name)}">${esc(initials(p.name))}</span><span class="pname">${esc(p.name)}</span></td>
    <td class="num ${cls(p.net)}"><b>${money(p.net, true)}</b><span class="bar-in" style="width:${Math.round(Math.abs(p.net) / maxAbs * 50)}px;background:${p.net >= 0 ? COLORS.up : COLORS.down}"></span></td>
    <td class="num">${p.games}</td>
    <td class="num">${pct(p.winRate)}</td>
    <td class="num x2 ${cls(p.roi)}">${pctSigned(p.roi)}</td>
    <td class="num x1">${money(p.buyIn)}</td>
    <td class="num x1">${money(p.avgBuyIn)}</td>
    <td class="num x1 ${cls(p.best.net)}">${money(p.best.net, true)}</td>
    <td class="x2"><span class="form">${p.hist.slice(-5).map(h => `<i class="${h.net > 0 ? "w" : h.net < 0 ? "l" : "e"}" title="${fmtDate(h.game.date)}: ${money(h.net, true)}"></i>`).join("")}</span></td>
    <td class="x1">${sparkline(p.hist)}</td></tr>`).join("");
  $("#lbTable").innerHTML = head + `<tbody>${body || `<tr><td colspan="11" class="empty">No players match.</td></tr>`}</tbody>`;
  $("#lbMore").innerHTML = total > LIMIT && !S.lbQ ? `<button class="btn ghost" id="lbMoreBtn">${S.lbAll ? "Show top 15" : `Show all ${total} players`}</button>` : "";
  const mb = $("#lbMoreBtn"); if (mb) mb.onclick = () => { S.lbAll = !S.lbAll; renderLeaderboard(); if (!S.lbAll) $("#lbTable").scrollIntoView({ block: "nearest" }); };
  $("#lbTable").querySelectorAll("th.sort").forEach(th => th.onclick = () => { const k = th.dataset.k; if (S.lbSort === k) S.lbAsc = !S.lbAsc; else { S.lbSort = k; S.lbAsc = k === "name"; } renderLeaderboard(); });
  $("#lbTable").querySelectorAll("tr.click").forEach(tr => tr.onclick = () => goPlayer(tr.dataset.p));
}

function renderPlayerSelect() {
  const sel = $("#playerSelect"), list = ranked();
  sel.innerHTML = list.map(p => `<option value="${esc(p.name)}">${esc(p.name)}</option>`).join("");
  if (!S.P[S.player]) S.player = list[0] && list[0].name;
  sel.value = S.player;
}
function renderProfile() {
  const el = $("#profile"), p = S.P[S.player];
  if (!p) { el.innerHTML = `<div class="card empty">No games for this player in this season.</div>`; return; }
  const list = ranked(), rank = list.findIndex(x => x.name === p.name) + 1;
  const tags = [];
  if (rank <= 3) tags.push([`#${rank} on the board`, "gold"]);
  if (p.games >= 10) tags.push(["10+ nights club", "gold"]); else if (p.games >= 3) tags.push(["Custom Nit Chip", "gold"]);
  if (p.buyIn >= 1000) tags.push(["Money Bags", "gold"]);
  if (p.streak >= 2) tags.push([`On a ${p.streak}-night heater`, ""]);
  if (p.streak <= -2) tags.push([`${-p.streak} rough nights in a row`, ""]);
  tags.push([`Since ${fmtShort(p.firstNight)}`, ""]);
  // rivals
  const rivals = list.filter(q => q.name !== p.name).map(q => ({ q, ...headToHead(S.games, p.name, q.name) })).filter(r => r.n > 0).sort((a, b) => b.n - a.n || (b.w - b.l) - (a.w - a.l));
  const eligible = rivals.filter(r => r.n >= 3);
  const nemesis = [...eligible].sort((a, b) => (a.w - a.l) - (b.w - b.l))[0];
  const victim = [...eligible].sort((a, b) => (b.w - b.l) - (a.w - a.l))[0];
  el.innerHTML = `
  <div class="card prof-head">
    <div class="prof-av" style="background:${avColor(p.name)}">${esc(initials(p.name))}</div>
    <div><h3 class="prof-name">${esc(p.name)}</h3><div class="prof-tags">${tags.map(([t, c]) => `<span class="tag ${c}">${esc(t)}</span>`).join("")}</div></div>
    <div class="prof-net"><div class="k">${S.season === "all" ? "All-time net" : S.season + " net"}</div><div class="v ${cls(p.net)}" id="profNet">${money(p.net, true)}</div><button class="btn ghost sm" id="shareBtn">Copy link to ${esc(p.name)}</button></div>
  </div>
  <div class="stats">
    ${stat("Nights played", p.games, `${p.wins} up · ${p.losses} down${p.evens ? ` · ${p.evens} even` : ""}`)}
    ${stat("Winning nights", pct(p.winRate), `${p.wonFirst} night${p.wonFirst === 1 ? "" : "s"} as top winner`)}
    ${stat("ROI", `<span class="${cls(p.roi)}">${pctSigned(p.roi)}</span>`, `on ${money(p.buyIn)} bought in`)}
    ${stat("Avg per night", `<span class="${cls(p.avgNet)}">${money(p.avgNet, true)}</span>`, `avg buy-in ${money(p.avgBuyIn)}`)}
    ${stat("Best night", `<span class="up">${money(p.best.net, true)}</span>`, fmtDate(p.best.game.date))}
    ${stat("Worst night", `<span class="${cls(p.worst.net)}">${money(p.worst.net, true)}</span>`, fmtDate(p.worst.game.date))}
    ${stat("Longest heater", p.longestWin, `winning nights in a row`)}
    ${stat("Peak bankroll", `<span class="up">${money(p.peak, true)}</span>`, `lowest point ${money(p.trough, true)}`)}
  </div>
  ${pctCard(p)}
  <div class="card"><div class="card-title">Running profit</div><div class="chart" id="profCum"></div></div>
  <div class="card"><div class="card-title">Result each night</div><div class="chart" id="profBars"></div></div>
  <div class="two">
    <div class="card"><div class="card-title">Rivalries</div>
      <div class="callouts">
        <div class="callout"><div class="k">Nemesis</div><div class="v">${nemesis && nemesis.l > nemesis.w ? esc(nemesis.q.name) : "None yet"}</div><div class="muted">${nemesis && nemesis.l > nemesis.w ? `finished ahead ${nemesis.l} of ${nemesis.n} nights` : "nobody has the edge"}</div></div>
        <div class="callout"><div class="k">Favorite target</div><div class="v">${victim && victim.w > victim.l ? esc(victim.q.name) : "None yet"}</div><div class="muted">${victim && victim.w > victim.l ? `beat them ${victim.w} of ${victim.n} nights` : "no clear mark"}</div></div>
      </div>
      <div>${rivals.slice(0, 8).map(r => `<div class="rival"><span class="av" style="background:${avColor(r.q.name)}">${esc(initials(r.q.name))}</span><span class="who" data-p="${esc(r.q.name)}">${esc(r.q.name)}</span><span class="muted">${r.n} together</span><span class="wl" title="Nights ${esc(p.name)} finished ahead / behind"><b style="flex:${r.w || .001};background:${COLORS.up}"></b><b style="flex:${r.l || .001};background:${COLORS.down}"></b></span><span class="rec">${r.w}–${r.l}${r.t ? "–" + r.t : ""}</span></div>`).join("") || `<div class="empty">No shared nights yet.</div>`}</div>
    </div>
    <div class="card nbn"><div class="card-title">Night by night</div><div class="table-wrap nbn-scroll"><table><thead><tr><th class="l">Date</th><th>Buy-in</th><th>Cash-out</th><th>Net</th><th>Finish</th></tr></thead><tbody>
      ${[...p.hist].reverse().map(h => `<tr class="click" data-g="${h.game.id}"><td class="l">${fmtDate(h.game.date)}</td><td class="num">${money(h.buyIn)}</td><td class="num">${money(h.payOut)}</td><td class="num ${cls(h.net)}"><b>${money(h.net, true)}</b></td><td class="num">${h.rank}/${h.of}</td></tr>`).join("")}
    </tbody></table></div></div>
  </div>`;
  lineChart($("#profCum"), [{ name: p.name, color: p.net >= 0 ? COLORS.up : COLORS.down, points: p.hist.map(h => ({ x: h.game.date, y: h.cum, meta: h.net })) }], { area: true, height: 280 });
  barChart($("#profBars"), p.hist.map(h => ({ label: fmtShort(h.game.date), value: h.net, onClick: () => goNight(h.game.id),
    tip: `<div class="h">${fmtDate(h.game.date)}</div>${row("Buy-in", money(h.buyIn))}${row("Cash-out", money(h.payOut))}${row("Net", `<span class="${cls(h.net)}">${money(h.net, true)}</span>`)}${row("Finish", `${h.rank} of ${h.of}`)}` })), { height: 220 });
  el.querySelectorAll(".who").forEach(w => w.onclick = () => goPlayer(w.dataset.p));
  $("#shareBtn").onclick = async e => {
    const url = location.origin + location.pathname + "#player=" + encodeURIComponent(p.name), b = e.currentTarget;
    try { await navigator.clipboard.writeText(url); b.textContent = "Link copied ✓"; } catch { b.textContent = url; }
    setTimeout(() => { b.textContent = `Copy link to ${p.name}`; }, 2200);
  };
  el.querySelectorAll("tr[data-g]").forEach(tr => tr.onclick = () => goNight(+tr.dataset.g));
}
function pctCard(p) {
  const pool = Object.values(S.P).filter(q => q.games >= 3);
  if (pool.length < 4 || p.games < 3) return `<div class="card vs"><div class="card-title">Versus the table</div><p class="muted" style="margin:0">Ranked against other players once ${esc(p.name)} has 3+ nights this season.</p></div>`;
  const rows = [
    ["Net profit", q => q.net, v => money(v, true)],
    ["Avg per night", q => q.avgNet, v => money(v, true)],
    ["ROI", q => q.roi, pctSigned],
    ["Winning nights", q => q.winRate, pct],
    ["Nights played", q => q.games, v => v],
    ["Avg buy-in", q => q.avgBuyIn, v => money(v)],
  ];
  const body = rows.map(([k, f, fmt]) => {
    const vals = pool.map(f).filter(isFinite), v = f(p);
    const below = vals.filter(x => x < v).length, eq = vals.filter(x => x === v).length;
    const pc = Math.round((below + (eq - 1) / 2) / Math.max(1, vals.length - 1) * 100);
    const rank = vals.filter(x => x > v).length + 1;
    return `<div class="vs-row"><span class="vs-k">${k}</span><span class="vs-track"><span class="vs-fill" style="width:${Math.max(3, pc)}%"></span></span><span class="vs-v num">${fmt(v)}</span><span class="vs-r">${rank === 1 ? "Best" : ordinal(rank)} of ${vals.length}</span></div>`;
  }).join("");
  return `<div class="card vs"><div class="card-title">Versus the table <span class="muted" style="text-transform:none;letter-spacing:0;font-weight:500">· among ${pool.length} players with 3+ nights</span></div>${body}</div>`;
}
const ordinal = n => n + (["th", "st", "nd", "rd"][(n % 100 - 20) % 10] || ["th", "st", "nd", "rd"][n % 100] || "th");
const stat = (k, v, d) => `<div class="stat"><div class="k">${k}</div><div class="v num">${v}</div><div class="d">${esc(d)}</div></div>`;

function renderCompare() {
  const list = ranked();
  S.cmp = S.cmp.filter(n => S.P[n]);
  if (!S.cmp.length) S.cmp = list.slice(0, Math.min(3, list.length)).map(p => p.name);
  // stable colors per selected slot
  const colorOf = n => COLORS.series[S.cmp.indexOf(n)];
  const rest = list.filter(p => !S.cmp.includes(p.name));
  $("#cmpChips").innerHTML = S.cmp.map(n => `<button class="chip on" data-p="${esc(n)}" style="color:${colorOf(n)}" title="Remove ${esc(n)}"><i class="sw" style="background:${colorOf(n)}"></i><span style="color:var(--text)">${esc(n)}</span><span class="x">×</span></button>`).join("") +
    (S.cmp.length < 4 ? `<select class="input add" id="cmpAdd" aria-label="Add a player"><option value="">+ Add a player</option>${rest.map(p => `<option value="${esc(p.name)}">${esc(p.name)} (${money(p.net, true)})</option>`).join("")}</select>` : `<span class="muted" style="align-self:center;font-size:13px">Four is the max. Remove one to add another.</span>`);
  $("#cmpChips").querySelectorAll(".chip").forEach(c => c.onclick = () => { S.cmp = S.cmp.filter(x => x !== c.dataset.p); if (!S.cmp.length) S.cmp = [list[0].name]; renderCompare(); });
  const add = $("#cmpAdd"); if (add) add.onchange = () => { if (add.value) { S.cmp.push(add.value); renderCompare(); } };
  const sel = S.cmp.map(n => S.P[n]);
  $("#cmpLegend").innerHTML = sel.map(p => `<span><i style="background:${colorOf(p.name)}"></i>${esc(p.name)}</span>`).join("");
  lineChart($("#cmpChart"), sel.map(p => ({ name: p.name, color: colorOf(p.name), points: p.hist.map(h => ({ x: h.game.date, y: h.cum, meta: h.net })) })), { height: 320, xs: S.games.map(g => +g.date) });
  const rows = [
    ["Net", p => p.net, v => money(v, true), true],
    ["Nights", p => p.games, v => v, true],
    ["Win %", p => p.winRate, pct, true],
    ["ROI", p => p.roi, pctSigned, true],
    ["Avg per night", p => p.avgNet, v => money(v, true), true],
    ["Avg buy-in", p => p.avgBuyIn, v => money(v), null],
    ["Total bought in", p => p.buyIn, v => money(v), null],
    ["Best night", p => p.best.net, v => money(v, true), true],
    ["Worst night", p => p.worst.net, v => money(v, true), true],
    ["Longest heater", p => p.longestWin, v => v, true],
    ["Top-winner nights", p => p.wonFirst, v => v, true],
  ];
  $("#cmpTable").innerHTML = `<thead><tr><th class="l">Stat</th>${sel.map(p => `<th><span style="color:${colorOf(p.name)}">●</span> ${esc(p.name)}</th>`).join("")}</tr></thead><tbody>` +
    rows.map(([k, f, fmt, hi]) => { const vs = sel.map(f), best = hi ? Math.max(...vs.filter(v => isFinite(v))) : null;
      return `<tr><td class="l">${k}</td>${vs.map(v => `<td class="num ${hi && sel.length > 1 && v === best ? "best" : ""}">${fmt(v)}</td>`).join("")}</tr>`; }).join("") + `</tbody>`;
  // head to head pairs
  const pairs = []; for (let i = 0; i < sel.length; i++) for (let j = i + 1; j < sel.length; j++) pairs.push([sel[i], sel[j]]);
  $("#h2hCard").innerHTML = `<div class="card-title">Head to head · nights both played, who finished higher</div><div class="h2h">` + (pairs.map(([a, b]) => {
    const h = headToHead(S.games, a.name, b.name);
    return `<div class="h2h-row"><div class="a"><b>${esc(a.name)}</b> <span class="rec" style="color:${colorOf(a.name)}">${h.w}</span></div><div class="muted">${h.n} night${h.n === 1 ? "" : "s"}${h.t ? ` · ${h.t} tied` : ""}</div><div><span class="rec" style="color:${colorOf(b.name)}">${h.l}</span> <b>${esc(b.name)}</b></div></div>`;
  }).join("") || `<div class="empty">Pick at least two players.</div>`) + `</div>`;
}

function renderNights() {
  const g = S.games;
  barChart($("#potChart"), g.map(x => {
    const top = [...x.results].sort((a, b) => b.net - a.net)[0];
    return { label: fmtShort(x.date), value: x.pot, color: COLORS.gold, onClick: () => goNight(x.id),
      tip: `<div class="h">${fmtDate(x.date)}</div>${row("Bought in", money(x.pot))}${row("Players", x.results.length)}${row("Top winner", `${esc(top.name)} <span class="up">${money(top.net, true)}</span>`)}` };
  }), { height: 220, diverging: false });
  if (S.night == null || !g.find(x => x.id === S.night)) S.night = g.length ? g[g.length - 1].id : null;
  $("#nightList").innerHTML = [...g].reverse().map(x => {
    const top = [...x.results].sort((a, b) => b.net - a.net)[0];
    return `<button class="night ${x.id === S.night ? "on" : ""}" data-g="${x.id}"><div class="dt"><span>${fmtDate(x.date)}</span><span class="num muted">${money(x.pot)}</span></div><div class="info">${x.results.length} players · top: ${esc(top.name)} <span class="up">${money(top.net, true)}</span></div></button>`;
  }).join("");
  $("#nightList").querySelectorAll(".night").forEach(b => b.onclick = () => { S.night = +b.dataset.g; renderNights(); });
  renderNightDetail();
}
function renderNightDetail() {
  const x = S.games.find(g => g.id === S.night), el = $("#nightDetail");
  if (!x) { el.innerHTML = `<div class="empty">No games in this range.</div>`; return; }
  const rs = [...x.results].sort((a, b) => b.net - a.net), idx = S.games.indexOf(x);
  const paid = x.results.reduce((s, r) => s + r.payOut, 0), diff = paid - x.pot;
  el.innerHTML = `<div class="nd-head"><div><p class="eyebrow" style="margin:0 0 6px">Night ${idx + 1} of ${S.games.length}</p><h3>${fmtDate(x.date)}</h3></div>
    <div class="nd-stats"><div><div class="k">Players</div><div class="v">${x.results.length}</div></div><div><div class="k">Bought in</div><div class="v">${money(x.pot)}</div></div><div><div class="k">Biggest win</div><div class="v up">${money(rs[0].net, true)}</div></div></div></div>
    <div class="chart" id="ndBars"></div>
    ${Math.abs(diff) > .009 ? `<p class="muted" style="font-size:12px;margin:12px 0 0">Cash-outs ${diff > 0 ? "exceed" : "fall short of"} buy-ins by ${money(Math.abs(diff))} this night (as recorded in the sheet).</p>` : ""}`;
  hBars($("#ndBars"), rs.map(r => ({ label: r.name, value: r.net, tip: `<div class="h">${esc(r.name)}</div>${row("Buy-in", money(r.buyIn))}${row("Cash-out", money(r.payOut))}${row("Net", `<span class="${cls(r.net)}">${money(r.net, true)}</span>`)}` })));
}

function renderRecords() {
  const P = ranked(), g = S.games;
  if (!g.length) { $("#recordsGrid").innerHTML = ""; $("#awards").innerHTML = ""; return; }
  let big = null, bad = null;
  for (const x of g) for (const r of x.results) { if (!big || r.net > big.net) big = { ...r, g: x }; if (!bad || r.net < bad.net) bad = { ...r, g: x }; }
  const pot = [...g].sort((a, b) => b.pot - a.pot)[0], crowd = [...g].sort((a, b) => b.results.length - a.results.length)[0];
  const by = (f, min = 1) => P.filter(p => p.games >= min).sort((a, b) => f(b) - f(a))[0];
  const most = by(p => p.games), heat = by(p => p.longestWin), roi = by(p => p.roi, 5), cons = by(p => p.winRate + p.games / 1e4, 5), bags = by(p => p.buyIn), high = by(p => p.avgBuyIn, 3), crown = by(p => p.wonFirst);
  const recs = [
    ["♠", "Biggest single night", big.name, money(big.net, true), fmtDate(big.g.date), () => goNight(big.g.id)],
    ["♥", "Toughest night", bad.name, money(bad.net, true), fmtDate(bad.g.date), () => goNight(bad.g.id)],
    ["♦", "Longest heater", heat.name, `${heat.longestWin} nights`, "winning nights in a row", () => goPlayer(heat.name)],
    ["♣", "Most nights on top", crown.name, `${crown.wonFirst} nights`, "finished as the night's biggest winner", () => goPlayer(crown.name)],
    roi && ["♠", "Sharpest ROI", roi.name, pctSigned(roi.roi), "min. 5 nights", () => goPlayer(roi.name)],
    cons && ["♥", "Most consistent", cons.name, pct(cons.winRate), "winning nights, min. 5", () => goPlayer(cons.name)],
    ["♦", "Iron man", most.name, `${most.games} nights`, "most nights played", () => goPlayer(most.name)],
    ["♣", "Biggest pot", fmtDate(pot.date), money(pot.pot), `${pot.results.length} players bought in`, () => goNight(pot.id)],
  ].filter(Boolean);
  $("#recordsGrid").innerHTML = recs.map((r, i) => `<div class="record" data-i="${i}"><div class="ic ${r[0] === "♥" || r[0] === "♦" ? "red" : ""}">${r[0]}</div><div class="k">${r[1]}</div><div class="who">${esc(r[2])}</div><div class="v num">${r[3]}</div><div class="d">${esc(r[4])}</div></div>`).join("");
  $("#recordsGrid").querySelectorAll(".record").forEach(el => el.onclick = recs[+el.dataset.i][5]);
  const aw = [
    ["3+", "Custom Nit Chip", "Played at the Duck House 3 or more times", P.filter(p => p.games >= 3)],
    ["10+", "Duck House Regular", "Played at the Duck House 10 or more times", P.filter(p => p.games >= 10)],
    ["$1k", "Money Bags", "Total buy-in of $1,000 or more", P.filter(p => p.buyIn >= 1000)],
  ];
  // The Corkscrew: the night of the single biggest loss, paired with that night's biggest winner.
  let screw = null;
  for (const x of g) for (const r of x.results) if (r.net < 0 && (!screw || r.net <= screw.loser.net)) screw = { g: x, loser: r };
  if (screw) { const w = [...screw.g.results].sort((a, b) => b.net - a.net)[0]; screw.winner = w && w.net > 0 ? w : null; }
  const screwHtml = screw && screw.winner ? `<div class="award corkscrew" id="corkscrew"><div class="chipicon"><span><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M5 4h14M12 4v4"/><path d="M12 8c4 0 4 3 0 3s-4 3 0 3 4 3 0 3"/><path d="M12 17v3"/></svg></span></div>
    <div class="cs-body"><h3>The Corkscrew</h3><p>The night someone got screwed the hardest: the biggest single-night loss, and who walked off with the most that night.</p></div>
    <div class="cs-line"><span class="cs-who" data-p="${esc(screw.winner.name)}">${esc(screw.winner.name)}</span> <span class="up num">${money(screw.winner.net, true)}</span> <span class="cs-verb">screwed</span> <span class="cs-who" data-p="${esc(screw.loser.name)}">${esc(screw.loser.name)}</span> <span class="down num">${money(screw.loser.net, true)}</span><button class="cs-date" type="button">${fmtDate(screw.g.date)} →</button></div></div>` : "";
  $("#awards").innerHTML = screwHtml + aw.map(([ic, t, d, m]) => `<div class="award"><div class="chipicon"><span>${ic}</span></div><h3>${t}</h3><p>${d} · ${m.length} member${m.length === 1 ? "" : "s"}</p><div class="members">${m.map(p => `<span data-p="${esc(p.name)}">${esc(p.name)}</span>`).join("") || `<span class="muted">No one yet</span>`}</div></div>`).join("");
  $("#awards").querySelectorAll("[data-p]").forEach(s => s.onclick = () => goPlayer(s.dataset.p));
  const csd = $("#awards .cs-date"); if (csd) csd.onclick = () => goNight(screw.g.id);
}

// ---------- navigation ----------
function goPlayer(name) { if (!S.P[name]) return; S.player = name; $("#playerSelect").value = name; renderProfile(); $("#players").scrollIntoView({ behavior: "smooth" }); history.replaceState(null, "", "#player=" + encodeURIComponent(name)); }
function goNight(id) { S.night = id; renderNights(); $("#nights").scrollIntoView({ behavior: "smooth" }); }

// ---------- season ----------
function applySeason() {
  S.games = S.season === "all" ? S.all : S.all.filter(g => String(g.date.getFullYear()) === S.season);
  S.P = computeStats(S.games);
}
function renderSeasonSelect() {
  const years = [...new Set(S.all.map(g => g.date.getFullYear()))].sort((a, b) => b - a), sel = $("#season");
  sel.innerHTML = `<option value="all">All time</option>` + years.map(y => `<option value="${y}">${y} season</option>`).join("");
  if (S.season !== "all" && !years.includes(+S.season)) S.season = "all";
  sel.value = S.season;
}

function renderAll(first) {
  applySeason();
  computeMovement(); renderKPIs(first); renderRecap(); renderPodium(); renderLeaderboard(); renderPlayerSelect(); renderProfile(); renderCompare(); renderNights(); renderRecords();
}

// ---------- data loading ----------
function sources() {
  const id = CFG.sheetId, gid = CFG.gid || "0", list = [];
  // Google URLs are fetched without extra query parameters; the browser cache is bypassed with cache: "no-store".
  const pubs = [].concat(CFG.publishedCsvUrl || [], CFG.altPublishedCsvUrls || []);
  pubs.forEach((u, i) => list.push(["live", u, i ? `Published link (variant ${i + 1})` : "Published link"]));
  if (id) {
    list.push(["live", `https://docs.google.com/spreadsheets/d/${id}/pub?gid=${gid}&single=true&output=csv`, "Published tab by sheet id"]);
    list.push(["live", `https://docs.google.com/spreadsheets/d/${id}/gviz/tq?tqx=out:csv&gid=${gid}&headers=1`, "Shared sheet (view by link)"]);
  }
  list.push(["snapshot", "data/snapshot.csv?_=" + Date.now(), "Saved copy"]);
  return list;
}
S.diag = [];
async function load() {
  const diag = [];
  for (const [kind, url, label] of sources()) {
    const t0 = performance.now();
    try {
      const res = await fetch(url, { cache: "no-store", redirect: "follow" });
      if (!res.ok) { diag.push([label, `HTTP ${res.status}`]); continue; }
      const text = await res.text();
      if (/<html/i.test(text.slice(0, 500))) { diag.push([label, "got a web page, not CSV (not published, or access blocked)"]); continue; }
      const games = parseLog(parseCSV(text));
      if (!games.length) { diag.push([label, `CSV read (${text.length} bytes) but no game nights found: starts with "${text.slice(0, 80).replace(/\s+/g, " ")}"`]); continue; }
      diag.push([label, `OK, ${games.length} nights (${Math.round(performance.now() - t0)} ms)`]);
      S.diag = diag; console.info("[Duck House] data sources", diag);
      return { kind, text, games };
    } catch (e) { diag.push([label, `blocked or offline (${e && e.message || e})`]); }
  }
  S.diag = diag; console.warn("[Duck House] data sources", diag);
  return null;
}
function renderDiag() {
  const el = $("#diag"); if (!el) return;
  el.innerHTML = `<summary>Data source details</summary><ul>${S.diag.map(([l, r]) => `<li><b>${esc(l)}:</b> ${esc(r)}</li>`).join("")}</ul>`;
}
function setLive(kind, at) {
  const el = $("#live"), t = $("#liveText");
  el.className = "live " + (kind === "live" ? "on" : kind === "snapshot" ? "snap" : "");
  const time = at.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  t.textContent = kind === "live" ? "Live" : kind === "snapshot" ? "Snapshot" : "Offline";
  el.title = kind === "live" ? `Synced with the Duck House sheet at ${time}` : "Showing a saved copy of the data; the live sheet couldn't be reached. Tap for details.";
  $("#footNote").textContent = kind === "live" ? `Live from the Duck House sheet · last checked ${time}` : "Showing a saved copy of the data. The live sheet couldn't be reached.";
}
async function refresh(first) {
  const r = await load();
  if (!r) { renderDiag(); if (first) { $("#kpis").innerHTML = `<div class="card empty" style="grid-column:1/-1">Couldn't load the stats right now. Try again in a minute.</div>`; setLive("off", new Date()); } return; }
  setLive(r.kind, new Date()); renderDiag();
  if (r.text === S.hash && !first) return;
  S.hash = r.text; S.all = r.games;
  renderSeasonSelect(); renderAll(first);
}

// ---------- wiring ----------
function init() {
  const h = decodeURIComponent(location.hash || "");
  const m = h.match(/^#player=(.+)$/); if (m) S.player = m[1];
  $("#season").onchange = e => { S.season = e.target.value; renderAll(true); };
  $("#lbSearch").oninput = e => { S.lbQ = e.target.value; renderLeaderboard(); };
  $("#lbMin").querySelectorAll("button").forEach(b => b.onclick = () => { $("#lbMin").querySelectorAll("button").forEach(x => x.classList.toggle("on", x === b)); S.lbMin = +b.dataset.v; renderLeaderboard(); });
  $("#playerSelect").onchange = e => { S.player = e.target.value; renderProfile(); history.replaceState(null, "", "#player=" + encodeURIComponent(S.player)); };
  const step = d => { const l = ranked(), i = l.findIndex(p => p.name === S.player); S.player = l[(i + d + l.length) % l.length].name; $("#playerSelect").value = S.player; renderProfile(); };
  $("#pPrev").onclick = () => step(-1); $("#pNext").onclick = () => step(1);
  addEventListener("keydown", e => { if (e.key === "/" && !/input|select|textarea/i.test(document.activeElement.tagName)) { e.preventDefault(); $("#lbSearch").focus(); $("#leaderboard").scrollIntoView({ behavior: "smooth" }); } });
  $("#lbSearch").placeholder = matchMedia("(hover:hover)").matches ? "Search players  ·  press /" : "Search players";
  $("#live").onclick = () => { const d = $("#diag"); d.open = true; d.scrollIntoView({ behavior: "smooth", block: "center" }); };
  document.addEventListener("scroll", hideTip, { passive: true, capture: true });
  addEventListener("scroll", () => $("#nav").classList.toggle("scrolled", scrollY > 10), { passive: true });
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) e.target.classList.add("in"); }), { threshold: .08 });
  document.querySelectorAll(".reveal").forEach(s => io.observe(s));
  const links = [...document.querySelectorAll(".nav-links a")];
  const spy = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) links.forEach(a => { const on = a.getAttribute("href") === "#" + e.target.id; a.classList.toggle("active", on); if (on && innerWidth <= 900) { const bar = a.parentElement; bar.scrollTo({ left: a.offsetLeft - (bar.clientWidth - a.offsetWidth) / 2, behavior: "smooth" }); } }); }), { rootMargin: "-45% 0px -50% 0px" });
  document.querySelectorAll("section[id]").forEach(s => spy.observe(s));
  let rt; let lastW = innerWidth;
  addEventListener("resize", () => { if (innerWidth === lastW) return; lastW = innerWidth; clearTimeout(rt); rt = setTimeout(() => S.all.length && renderAll(false), 200); });
  refresh(true).then(() => { if (m && S.P[S.player]) setTimeout(() => $("#players").scrollIntoView(), 300); });
  setInterval(() => { if (!document.hidden) refresh(false); }, Math.max(30, CFG.refreshSeconds || 120) * 1000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(false); });
}
init();
})();
