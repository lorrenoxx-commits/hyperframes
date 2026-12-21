/* SERIEUX?! — moteur d'animation déterministe.
 * Chaque image se calcule uniquement à partir du temps t : window.seek(t).
 * Le rendu (tools/render.mjs) appelle seek(t) image par image et capture la page.
 * Aucune horloge, aucun hasard non graine : deux rendus donnent la même vidéo.
 */
(function () {
  const EP = window.EP;
  if (!EP) throw new Error("EP manquant : le fichier shots.js de l'épisode n'est pas chargé");
  const W = 1080, H = 1920;
  const OUTRO_DUR = 2.4;
  const epPath = new URLSearchParams(location.search).get("ep") || "shots.example.js";
  const base = epPath.replace(/[^/]*$/, "");
  const $ = (id) => document.getElementById(id);

  // ---------- outils ----------
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const lerp = (a, b, p) => a + (b - a) * p;
  const outPow = (p, k = 4) => 1 - Math.pow(1 - clamp(p), k);
  const outBack = (p, s = 1.9) => { p = clamp(p) - 1; return p * p * ((s + 1) * p + s) + 1; };
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hash(n, s) {
    let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(s + 1, 0xc2b2ae35);
    x ^= x >>> 16; x = Math.imul(x, 0x7feb352d); x ^= x >>> 15; x = Math.imul(x, 0x846ca68b); x ^= x >>> 16;
    return (x >>> 0) / 4294967296;
  }
  // Tremblement « caméra à la main » : par à-coups, 12 positions par seconde.
  function jit(t, seed, amp) {
    const k = Math.floor(t * 12);
    return [(hash(k, seed) - 0.5) * 2 * amp, (hash(k, seed + 77) - 0.5) * 2 * amp, (hash(k, seed + 151) - 0.5) * 0.5 * (amp / 4)];
  }
  const fmtNum = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0");

  // ---------- préparation ----------
  // EP.speed : accélère tout le montage (les temps du fichier restent ceux de la voix non accélérée ;
  // la voix doit recevoir le même atempo). Les durées d'animation (entrées, compteurs, outro) ne changent pas.
  const SPEED = EP.speed || 1;
  if (SPEED !== 1) {
    const TIME_KEYS = ["t", "t0", "t1", "at", "strike", "shrinkAt"];
    const scale = (o) => {
      if (Array.isArray(o)) return o.forEach(scale);
      if (!o || typeof o !== "object") return;
      for (const k of Object.keys(o)) {
        if (TIME_KEYS.includes(k) && typeof o[k] === "number") o[k] /= SPEED;
        else if (k !== "roll") scale(o[k]);
      }
    };
    scale(EP.shots);
    if (EP.outro && EP.outro.t != null) EP.outro.t /= SPEED;
  }
  const shots = EP.shots.slice().sort((a, b) => a.t0 - b.t0);
  const lastEnd = shots.length ? shots[shots.length - 1].t1 : 0;
  const bodyEnd = EP.outro && EP.outro.t != null ? EP.outro.t : lastEnd;
  // Écran des sources : 2 s (durée réelle, jamais accélérée) entre la fin du récit et l'outro.
  const sources = Array.isArray(EP.sources) ? EP.sources : [];
  const SRC_DUR = sources.length ? 2 : 0;
  const srcT = SRC_DUR ? bodyEnd : null;
  const outroT = EP.outro === false ? null : bodyEnd + SRC_DUR;
  const DURATION = outroT == null ? lastEnd + SRC_DUR : outroT + OUTRO_DUR;

  // Lampe qui déconne : niveaux de luminosité précalculés pour chaque personnage.
  function buildLamp(shot, idx) {
    const s = shot.subj;
    if (!s) return null;
    const rng = mulberry32(((s.seed != null ? s.seed : (idx + 1) * 7919) >>> 0) || 1);
    const R = (a, b) => a + (b - a) * rng();
    const DARK = s.dark != null ? s.dark : 0.09;
    const modes = (s.lamp || [{ t: shot.t0 + 0.05, m: "L" }]).slice().sort((a, b) => a.t - b.t);
    const seg = [[-1e9, DARK]];
    const ev = [];
    modes.forEach((md, i) => {
      const tEnd = i + 1 < modes.length ? modes[i + 1].t : shot.t1;
      let t = md.t;
      if (md.m === "L") {
        const n = 2 + Math.floor(rng() * 3); // 2 à 4 clignotements avant de tenir
        for (let k = 0; k < n; k++) {
          const on = R(0.5, 1.35);
          seg.push([t, on]); ev.push({ t, k: "zap", v: on });
          t += R(0.03, 0.09);
          seg.push([t, R(0.03, 0.15)]);
          t += R(0.035, 0.12);
        }
        seg.push([t, 1.3]); ev.push({ t, k: "zap", v: 1.2 });
        t += 0.07; seg.push([t, 1]);
        // petites défaillances pendant le plan
        let g = t + R(0.7, 1.6);
        while (g < tEnd - 0.45) {
          const nd = 1 + Math.floor(rng() * 2.4);
          let u = g;
          for (let k = 0; k < nd; k++) {
            seg.push([u, R(0.06, 0.45)]); ev.push({ t: u, k: "click", v: 1 });
            u += R(0.03, 0.08);
            seg.push([u, k === nd - 1 ? 1 : R(0.85, 1.3)]);
            u += R(0.03, 0.06);
          }
          g = u + R(1.1, 2.8);
        }
      } else {
        const n = 1 + Math.floor(rng() * 3);
        for (let k = 0; k < n; k++) {
          seg.push([t, R(0.05, 0.2)]); t += R(0.03, 0.08);
          seg.push([t, R(0.55, 1.05)]); ev.push({ t, k: "zap", v: 0.6 }); t += R(0.03, 0.07);
        }
        seg.push([t, DARK]);
      }
    });
    seg.sort((a, b) => a[0] - b[0]);
    return { seg, ev };
  }
  function lampLevel(L, t) {
    let lv = L.seg[0][1];
    for (let i = 0; i < L.seg.length; i++) { if (L.seg[i][0] <= t) lv = L.seg[i][1]; else break; }
    return lv;
  }
  shots.forEach((s, i) => { s._i = i; s._lamp = buildLamp(s, i); });

  // ---------- images : chaque source a son <img> déjà décodé, on n'en change que l'affichage ----------
  const layers = { plate: $("plate"), subj: $("subj"), inset: $("inset"), obj: $("obj") };
  Object.values(layers).forEach((l) => (l.innerHTML = ""));
  const imgs = {}; // clé couche|src -> <img>
  const loads = [];
  function addImg(layer, src) {
    const key = layer + "|" + src;
    if (imgs[key]) return;
    const im = new Image();
    im.decoding = "sync";
    im.style.display = "none";
    im.src = base + src;
    loads.push(im.decode().catch(() => { throw new Error("image introuvable : " + base + src); }));
    layers[layer].appendChild(im);
    imgs[key] = im;
  }
  shots.forEach((s) => {
    if (s.plate) addImg("plate", s.plate.img);
    if (s.subj) addImg("subj", s.subj.img);
    if (s.inset) addImg("inset", s.inset.img);
    if (s.obj) addImg("obj", s.obj.img);
  });
  function show(layer, src) {
    let shown = null;
    for (const k in imgs) {
      if (!k.startsWith(layer + "|")) continue;
      const on = src != null && k === layer + "|" + src;
      imgs[k].style.display = on ? "block" : "none";
      if (on) shown = imgs[k];
    }
    return shown;
  }

  // ---------- mots-clés ----------
  const kwBack = $("kwBack"), kwFront = $("kwFront");
  let kwKey = null, kwEl = null, kwStrike = null;
  function kwText(k, t) {
    if (!k.roll) return k.text;
    const r = k.roll;
    const p = outPow((t - k.t) / (r.d || 0.9), 3);
    return (r.pre || "") + fmtNum(lerp(r.from, r.to, p)) + (r.suf || "");
  }
  function renderKw(shot, t) {
    const list = (shot && shot.kw) || [];
    let k = null, idx = -1;
    for (let i = 0; i < list.length; i++) if (list[i].t <= t) { k = list[i]; idx = i; }
    const key = k ? shot._i + ":" + idx : null;
    if (key !== kwKey) {
      kwBack.innerHTML = ""; kwFront.innerHTML = "";
      kwEl = null; kwStrike = null; kwKey = key;
      if (k) {
        kwEl = document.createElement("div");
        kwEl.className = "kw";
        kwEl.style.fontSize = (k.size || 190) + "px";
        kwEl.style.top = (k.top != null ? k.top : 230) + "px";
        const main = document.createElement("span");
        main.className = "main";
        main.style.position = "relative";
        main.style.display = "inline-block";
        kwEl.appendChild(main);
        if (k.sub) { const sb = document.createElement("span"); sb.className = "sub"; sb.textContent = k.sub; kwEl.appendChild(sb); }
        if (k.strike != null) { kwStrike = document.createElement("div"); kwStrike.className = "strike"; main.appendChild(kwStrike); }
        (k.behind ? kwBack : kwFront).appendChild(kwEl);
      }
    }
    if (!k) return;
    const main = kwEl.querySelector(".main");
    const txt = kwText(k, t);
    const html = txt.split("|").map((s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;")).join("<br>");
    if (main._html !== html) { main._html = html; main.innerHTML = html; if (kwStrike) main.appendChild(kwStrike); }
    const next = list[idx + 1];
    const end = next ? next.t : shot.t1;
    const life = Math.max(0.2, end - k.t);
    const pin = (t - k.t) / (k.inDur || 0.17);
    const sc = lerp(k.from || 1.45, 1, outPow(pin)) * (1 + (k.grow != null ? k.grow : 0.07) * clamp((t - k.t) / life));
    let blur = lerp(16, 0, outPow(pin));
    if (k.defocus) blur += 11 * clamp(((t - k.t) / life - 0.45) / 0.4);
    const [jx, jy, jr] = jit(t, 1000 + shot._i * 31 + idx, k.shake != null ? k.shake : 3.2);
    kwEl.style.transform = `translate(${jx}px,${jy}px) rotate(${jr}deg) scale(${sc})`;
    kwEl.style.filter = blur > 0.05 ? `blur(${blur.toFixed(2)}px)` : "none";
    kwEl.style.opacity = clamp(pin * 4);
    if (kwStrike) {
      const sp = outPow((t - k.strike) / 0.18, 3);
      kwStrike.style.width = (t >= k.strike ? sp * 104 : 0) + "%";
      kwStrike.style.left = "-2%";
    }
  }

  // ---------- écran des sources ----------
  // EP.sources : ["Franceinfo", { n: "Actu-Juridique", d: "compte rendu du procès" }, …] (7 au plus pour rester lisible)
  const srcEl = $("sources"), srcList = srcEl.querySelector(".list");
  const srcRows = sources.map((s) => {
    const row = document.createElement("div"); row.className = "row";
    const n = document.createElement("div"); n.className = "n"; n.textContent = typeof s === "string" ? s : s.n; row.appendChild(n);
    if (s.d) { const d = document.createElement("div"); d.className = "d"; d.textContent = s.d; row.appendChild(d); }
    srcList.appendChild(row);
    return row;
  });
  function renderSources(u) {
    srcEl.style.opacity = 1;
    srcEl.querySelector(".in").style.transform = `scale(${lerp(1, 1.025, clamp(u / SRC_DUR))})`;
    [srcEl.querySelector(".hd"), ...srcRows].forEach((r, i) => {
      const p = outPow((u - i * 0.035) / 0.2);
      r.style.opacity = p;
      r.style.transform = `translateY(${lerp(26, 0, p)}px)`;
    });
  }

  // ---------- outro SERIEUX? -> SRX?! ----------
  const outroEl = $("outro"), word = outroEl.querySelector(".word"), black = $("black");
  const LETTERS = "SERIEUX?!".split("");
  const spans = LETTERS.map((c) => { const s = document.createElement("span"); s.textContent = c; word.appendChild(s); return s; });
  let widths = null;
  function measure() { widths = spans.map((s) => s.getBoundingClientRect().width); }
  // Calqué image par image sur l'outro de référence (benzema_dossier.mov, 30 i/s) :
  // entrée 1,05 -> 0,962 en 0,13 s, puis lente croissance continue jusqu'à 1 (0,9 s) ;
  // E, I, E, U se compriment et s'estompent en douceur, décalés d'une image ou deux ;
  // le « ! » entre étiré en hauteur (1,5 -> 1) pendant que le mot fait un petit bond (1,053) ;
  // tout est fixe ensuite, puis fondu au noir. Aucun tremblement.
  const DROPS = [[1, 0.95], [3, 0.99], [4, 1.04], [5, 1.1]]; // index, début (s)
  const DROP_DUR = 0.17, BANG = 1.333;
  const smooth = (p) => { p = clamp(p); return p * p * (3 - 2 * p); };
  function renderOutro(u) {
    if (!widths) measure();
    outroEl.style.opacity = 1;
    word.style.opacity = lerp(0.75, 1, clamp(u / 0.07));
    let sc = u < 0.133 ? lerp(1.05, 0.962, outPow(u / 0.133, 3)) : lerp(0.962, 1, clamp((u - 0.133) / 0.767));
    const v = u - BANG;
    if (v > 0) sc *= v < 0.08 ? 1 + 0.053 * outPow(v / 0.08, 2) : v < 0.11 ? 1.053 : 1 + 0.053 * (1 - smooth((v - 0.11) / 0.09));
    word.style.transform = `scale(${sc})`;
    spans.forEach((s, i) => { s.style.width = widths[i] + "px"; s.style.opacity = 1; s.style.transform = "none"; });
    DROPS.forEach(([i, t0]) => {
      const p = (u - t0) / DROP_DUR;
      if (p <= 0) return;
      const e = smooth(p);
      spans[i].style.width = widths[i] * (1 - e) + "px";
      spans[i].style.transform = `scaleX(${1 - e})`;
      spans[i].style.opacity = p >= 1 ? 0 : 1 - 0.65 * clamp(p / 0.4) - 0.35 * clamp((p - 0.4) / 0.6);
    });
    const bang = spans[8];
    const on = v > -0.001;
    bang.style.width = widths[8] * (on ? outPow((v + 0.034) / 0.067, 2) : 0) + "px";
    bang.style.opacity = on ? 1 : 0;
    bang.style.transform = on ? `scale(${lerp(0.3, 1, clamp(v / 0.033))},${lerp(1.5, 1, outPow(v / 0.067, 2))})` : "none";
    black.style.opacity = clamp((u - 2.14) / 0.19);
  }

  // ---------- seek ----------
  function place(im, w, h, left, top) {
    im.style.width = w + "px"; im.style.height = h + "px"; im.style.left = left + "px"; im.style.top = top + "px";
  }
  function seek(t) {
    const inOutro = outroT != null && t >= outroT;
    const inSrc = srcT != null && t >= srcT && t < srcT + SRC_DUR;
    const shot = inOutro || inSrc ? null : shots.find((s) => t >= s.t0 && t < s.t1) || null;

    // photo plein cadre
    const pl = shot && shot.plate;
    const pim = show("plate", pl ? pl.img : null);
    if (pim) {
      const p = clamp((t - shot.t0) / (shot.t1 - shot.t0));
      const z = pl.zoom || [1.0, 1.1];
      const [jx, jy] = jit(t, 300 + shot._i, pl.shake != null ? pl.shake : 2);
      pim.style.transform = `translate(${jx}px,${jy}px) scale(${lerp(z[0], z[1], p)})`;
      pim.style.filter = `brightness(${pl.dark != null ? pl.dark : 0.85})` + (pl.blur ? ` blur(${pl.blur}px)` : "");
      pim.style.objectPosition = pl.pos || "50% 50%";
    }
    $("pfade").style.display = pl && !pl.nofade ? "block" : "none";

    // personnage détouré + lampe
    const sj = shot && shot.subj;
    const sim = show("subj", sj ? sj.img : null);
    if (sim) {
      const h = sj.h || 1250;
      const w = (h * sim.naturalWidth) / sim.naturalHeight;
      place(sim, w, h, (W - w) / 2 + (sj.dx || 0), H - h - (sj.bottom || 0));
      const p = clamp((t - shot.t0) / (shot.t1 - shot.t0));
      const rise = sj.rise ? lerp(90, 0, outPow((t - shot.t0) / 0.45)) : 0;
      const [jx, jy] = jit(t, 600 + shot._i, sj.shake != null ? sj.shake : 2);
      sim.style.transform = `translate(${jx}px,${jy + rise}px) scale(${lerp(1, sj.push || 1.05, p)})`;
      const lv = lampLevel(shot._lamp, t);
      sim.style.filter = `brightness(${lv.toFixed(3)})` + (lv > 1.05 ? ` contrast(1.08)` : "");
    }

    // photo encadrée
    const ins = shot && shot.inset;
    const iim = show("inset", ins ? ins.img : null);
    if (iim) {
      const w = ins.w || 640;
      const h = (w * iim.naturalHeight) / iim.naturalWidth;
      place(iim, w, h, (W - w) / 2 + (ins.dx || 0), ins.top != null ? ins.top : 820);
      const at = ins.at != null ? ins.at : shot.t0;
      const p = (t - at) / 0.38;
      const [jx, jy] = jit(t, 800 + shot._i, 2);
      let sc = p <= 0 ? 0 : lerp(0.55, 1, outBack(p));
      if (ins.shrinkAt != null) sc *= lerp(1, ins.shrinkTo || 0.7, outPow((t - ins.shrinkAt) / 0.3, 3));
      sc *= 1 + 0.03 * clamp((t - at) / (shot.t1 - at));
      iim.style.transform = `translate(${jx}px,${jy}px) rotate(${ins.rot != null ? ins.rot : -3}deg) scale(${sc})`;
      iim.style.opacity = clamp(p * 3);
      iim.style.filter = p < 1 ? `blur(${lerp(8, 0, outPow(p))}px)` : "none";
    }

    // objet détouré (valise, médaille, livre…)
    const ob = shot && shot.obj;
    const oim = show("obj", ob ? ob.img : null);
    if (oim) {
      const w = ob.w || 620;
      const h = (w * oim.naturalHeight) / oim.naturalWidth;
      place(oim, w, h, (W - w) / 2 + (ob.dx || 0), ob.top != null ? ob.top : 900);
      const at = ob.at != null ? ob.at : shot.t0;
      const p = (t - at) / 0.4;
      const [jx, jy, jr] = jit(t, 900 + shot._i, 3);
      let sc = p <= 0 ? 0 : lerp(0.4, 1, outBack(p, 2.2));
      if (ob.shrinkAt != null) sc *= lerp(1, ob.shrinkTo || 0.62, outPow((t - ob.shrinkAt) / 0.32, 3));
      const dy = ob.shrinkAt != null ? lerp(0, ob.shrinkDy || 120, outPow((t - ob.shrinkAt) / 0.32, 3)) : 0;
      oim.style.transform = `translate(${jx}px,${jy + dy}px) rotate(${jr}deg) scale(${sc})`;
      oim.style.opacity = clamp(p * 3);
    }

    renderKw(shot, t);

    // carte citation
    const cd = $("card"), c = shot && shot.card;
    if (c && t >= c.t) {
      if (cd._key !== shot._i) { cd._key = shot._i; cd.querySelector(".hd").textContent = c.hd || ""; cd.querySelector(".tx").textContent = c.tx || ""; }
      const p = (t - c.t) / 0.28;
      cd.style.left = (c.left != null ? c.left : 220) + "px";
      cd.style.top = (c.top != null ? c.top : 1480) + "px";
      cd.style.opacity = clamp(p * 2);
      const [jx, jy] = jit(t, 1200 + shot._i, 1.2);
      cd.style.transform = `translate(${jx}px,${jy + lerp(40, 0, outPow(p))}px)`;
    } else cd.style.opacity = 0;

    if (inSrc) renderSources(t - srcT); else srcEl.style.opacity = 0;
    if (inOutro) renderOutro(t - outroT);
    else { outroEl.style.opacity = 0; black.style.opacity = 0; }
  }

  // ---------- événements sonores (lus par tools/render.mjs) ----------
  function sfxEvents() {
    const ev = [];
    shots.forEach((s) => {
      (s.kw || []).forEach((k) => {
        ev.push({ t: Math.max(0, k.t - 0.05), k: "whoosh", v: 1 });
        ev.push({ t: k.t, k: "hit", v: k.hitV != null ? k.hitV : 0.7 });
        if (k.strike != null) ev.push({ t: k.strike, k: "strike", v: 1 });
        if (k.roll) ev.push({ t: k.t, k: "roll", v: 1, d: k.roll.d || 0.9 });
      });
      if (s.inset) ev.push({ t: s.inset.at != null ? s.inset.at : s.t0, k: "pop", v: 1 });
      if (s.obj) ev.push({ t: s.obj.at != null ? s.obj.at : s.t0, k: "pop", v: 1 });
      if (s.card) ev.push({ t: s.card.t, k: "tick", v: 1 });
      if (s._lamp) s._lamp.ev.forEach((e) => { if (e.t < s.t1) ev.push(e); });
    });
    if (srcT != null) ev.push({ t: srcT, k: "tick", v: 1 });
    if (outroT != null) ev.push({ t: outroT, k: "hit", v: 1 }, { t: outroT + 0.95, k: "strike", v: 1 }, { t: outroT + 1.333, k: "hit", v: 1 });
    return ev.sort((a, b) => a.t - b.t);
  }

  window.seek = seek;
  window.EP_DURATION = DURATION;
  window.EP_NO_SOURCES = !sources.length;
  window.sfxEvents = sfxEvents;
  // le fond de l'outro est une image CSS : la charger avant la première capture
  const outroBg = new Image(); outroBg.src = "outro_bg.jpg";
  loads.push(outroBg.decode().catch(() => {}));
  window.__ready = Promise.all([document.fonts.ready, ...loads]).then(() => { measure(); seek(0); return true; });
})();
