// Motor dos jogos do Pé de Mesa. Não toca na tela: serve igual no navegador e num servidor.
// J.novo(jogo, lugares, humanos) cria a partida; J.agir(s, lugar, acao) devolve false se a jogada é ilegal;
// J.passo(s) avança as pausas (s.turn === -1); J.bot(s, lugar) escolhe a jogada do robô.
(function (root) {
  const rnd = n => Math.floor(Math.random() * n);
  const mix = a => { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const seq = n => Array.from({ length: n }, (_, i) => i);
  const fala = (s, k, tx) => { s.say = { k, tx, id: (s.say ? s.say.id : 0) + 1 }; };

  /* ---------- TRUCO ---------- carta = valor*4 + naipe; valores 4567QJKA23; naipes ouros, espadas, copas, paus */
  const PASSOS = { p: [1, 3, 6, 9, 12], m: [2, 4, 8, 10, 12] };
  const GRITO = ['', 'Truco!', 'Seis!', 'Nove!', 'Doze!'];
  const FIXAS = [3, 14, 29, 12]; // 4 de paus, 7 de copas, ás de espadas, 7 de ouros
  function forca(s, c, virada) {
    if (virada) return -1;
    if (s.m === 'm') { const f = FIXAS.indexOf(c); if (f >= 0) return 103 - f; }
    else if ((c >> 2) === ((s.vira >> 2) + 1) % 10) return 100 + (c & 3);
    return c >> 2;
  }
  // quem responde pelo time: gente antes de robô
  const porta = (s, t) => { const l = seq(s.n).filter(k => k % 2 === t); return l.find(k => s.hum[k]) ?? l[0]; };
  function trucoDar(s) {
    const d = mix(seq(40)), P = PASSOS[s.m], lim = s.m === 'm' ? 10 : 11;
    s.hands = seq(s.n).map(() => d.splice(0, 3).sort((a, b) => a - b));
    s.vira = s.m === 'p' ? d.pop() : null;
    s.table = []; s.tricks = []; s.val = P[0]; s.last = -1; s.ask = null; s.res = null; s.blind = false;
    s.dealer = (s.dealer + 1) % s.n; s.lead = s.turn = (s.dealer + 1) % s.n; s.ph = 'play';
    const a = s.score[0] >= lim, b = s.score[1] >= lim;
    s.noask = a || b;
    if (a !== b) { s.ph = 'onze'; s.ask = { team: a ? 0 : 1 }; s.turn = porta(s, a ? 0 : 1); }
    else if (a && s.m === 'p') s.blind = true;
  }
  function trucoFim(s, team, pts) {
    if (team >= 0) s.score[team] = Math.min(12, s.score[team] + pts);
    s.res = { team, pts }; s.ph = 'mao'; s.turn = -1;
  }
  function decide(t) { // undefined: mão ainda aberta; -1: ninguém leva
    const [a, b, c] = t;
    if (t.length < 2) return;
    if (a === -1 && b !== -1) return b;
    if (a !== -1 && (b === -1 || a === b)) return a;
    if (t.length < 3) return;
    return c !== -1 ? c : a;
  }
  const podePedir = (s, k) => s.ph === 'play' && s.turn === k && !s.noask && s.last !== k % 2 && s.val < 12;
  const subir = (s, v) => PASSOS[s.m][PASSOS[s.m].indexOf(v) + 1];
  function trucoAgir(s, k, a) {
    const t = k % 2;
    if (s.ph === 'onze') {
      if (a.t === 'yes') { s.val = s.m === 'm' ? 4 : 3; s.ph = 'play'; s.ask = null; s.turn = s.lead; fala(s, k, 'Vamos jogar!'); return true; }
      if (a.t === 'no') { fala(s, k, 'Corremos.'); trucoFim(s, 1 - t, PASSOS[s.m][0]); return true; }
      return false;
    }
    if (s.ph === 'ask') {
      const q = s.ask;
      if (a.t === 'no') { fala(s, k, 'Corri!'); trucoFim(s, q.team, s.val); return true; }
      if (a.t === 'yes') { s.val = q.to; s.last = q.team; s.ask = null; s.ph = 'play'; s.turn = q.back; fala(s, k, 'Desce!'); return true; }
      if (a.t === 'up' && q.to < 12) {
        s.val = q.to; s.last = q.team; const to = subir(s, q.to);
        s.ask = { team: t, by: k, to, back: q.back }; s.turn = porta(s, 1 - t); fala(s, k, GRITO[PASSOS[s.m].indexOf(to)]); return true;
      }
      return false;
    }
    if (s.ph !== 'play') return false;
    if (a.t === 'ask') {
      if (!podePedir(s, k)) return false;
      const to = subir(s, s.val);
      s.ask = { team: t, by: k, to, back: k }; s.ph = 'ask'; s.turn = porta(s, 1 - t); fala(s, k, GRITO[PASSOS[s.m].indexOf(to)]); return true;
    }
    if (a.t !== 'c' || !Number.isInteger(a.i) || s.hands[k][a.i] === undefined) return false;
    const h = !!a.h && s.tricks.length > 0, c = s.hands[k].splice(a.i, 1)[0];
    s.table.push({ k, c, h });
    if (s.table.length < s.n) { s.turn = (k + 1) % s.n; return true; }
    const f = s.table.map(x => forca(s, x.c, x.h)), m = Math.max(...f), top = s.table.filter((_, i) => f[i] === m);
    const emp = top.some(x => x.k % 2 !== top[0].k % 2);
    s.tricks.push(emp ? -1 : top[0].k % 2);
    s.lead = emp ? top[top.length - 1].k : top[0].k; s.best = emp ? -1 : top[0].k;
    s.ph = 'vaza'; s.turn = -1; return true;
  }
  function trucoPasso(s) {
    if (s.ph === 'vaza') {
      const w = decide(s.tricks);
      if (w !== undefined) return trucoFim(s, w, w < 0 ? 0 : s.val);
      s.table = []; s.ph = 'play'; s.turn = s.lead;
    } else if (s.ph === 'mao') {
      const w = s.score.findIndex(x => x >= 12);
      if (w >= 0) { s.ph = 'over'; s.win = w; } else trucoDar(s);
    }
  }
  function chance(s, k) { // estimativa de 0 a 1 de levar a mão
    const pw = c => { const f = forca(s, c); let n = 0; for (let x = 0; x < 40; x++) if (forca(s, x) < f) n++; return (n / 39) ** (s.n / 2); };
    const me = k % 2, q = s.hands[k].map(pw).sort((a, b) => b - a), a = q[0] || 0, b = q[1] || 0;
    const w = s.tricks.filter(x => x === me).length, l = s.tricks.filter(x => x === 1 - me).length, e = s.tricks.filter(x => x < 0).length;
    let p = e || (w && l) ? a : w ? 1 - (1 - a) * (1 - b) : l ? a * b : .55 * a + .35 * b + .1 * (q[2] || 0);
    if (s.ph !== 'onze' && s.table.length) {
      const top = s.table.reduce((x, y) => forca(s, y.c, y.h) > forca(s, x.c, x.h) ? y : x), f = forca(s, top.c, top.h);
      if (top.k % 2 === me) p = Math.max(p, e || w ? .5 + (f >= 100 ? .45 : f / 25) : p);
      else if (e || w) p = s.hands[k].some(c => forca(s, c) > f) ? (s.table.length === s.n - 1 ? 1 : p) : (e || l ? .02 : a * .9);
    }
    return p;
  }
  function trucoBot(s, k) {
    const p = chance(s, k), r = Math.random();
    if (s.ph === 'onze') return { t: p > .5 || r < .15 ? 'yes' : 'no' };
    if (s.ph === 'ask') return { t: p > .86 && s.ask.to < 12 && r < .7 ? 'up' : p > .56 || r < .1 ? 'yes' : 'no' };
    if (podePedir(s, k) && (p > .8 ? r < .6 : p > .68 ? r < .25 : r < .04)) return { t: 'ask' };
    const o = s.hands[k].map((c, i) => [forca(s, c), i]).sort((a, b) => a[0] - b[0]), lo = o[0][1];
    if (!s.table.length) return { t: 'c', i: s.tricks.length ? o[o.length - 1][1] : o[o.length > 2 ? 1 + (r < .4) : o.length - 1][1] };
    const top = s.table.reduce((x, y) => forca(s, y.c, y.h) > forca(s, x.c, x.h) ? y : x), f = forca(s, top.c, top.h);
    if (top.k % 2 === k % 2 && (s.table.length === s.n - 1 || f > 8)) return { t: 'c', i: lo };
    const g = o.find(x => x[0] > f) || o.find(x => x[0] === f);
    return { t: 'c', i: g ? g[1] : lo };
  }

  /* ---------- DOMINÓ ---------- */
  const PED = []; for (let a = 0; a < 7; a++) for (let b = a; b < 7; b++) PED.push([a, b]);
  const soma = h => h.reduce((t, i) => t + PED[i][0] + PED[i][1], 0);
  function domDar(s) {
    const d = mix(seq(28));
    s.hands = seq(s.n).map(() => d.splice(0, 7).sort((a, b) => a - b));
    s.yard = s.n === 2 ? d : []; s.board = []; s.o = 0; s.passes = 0; s.res = null; s.ph = 'play'; s.must = null; s.lastp = null;
    if (s.start >= 0) { s.turn = s.start; return; }
    let best = -1; // na primeira rodada sai a maior carroça (ou a pedra mais alta)
    s.hands.forEach((h, k) => h.forEach(i => { const [a, b] = PED[i], v = a === b ? 100 + a : a + b; if (v > best) { best = v; s.must = i; s.turn = k; } }));
  }
  function domJogadas(s, k) {
    const h = s.hands[k];
    if (!s.board.length) return h.map((id, i) => ({ t: 'p', i, e: 'R' })).filter(m => s.must == null || h[m.i] === s.must);
    const L = s.board[0][0], R = s.board[s.board.length - 1][1], r = [];
    h.forEach((id, i) => { const p = PED[id]; if (p.includes(R)) r.push({ t: 'p', i, e: 'R' }); if (p.includes(L)) r.push({ t: 'p', i, e: 'L' }); });
    return r;
  }
  function domFim(s, k, pts, how) {
    if (k >= 0) { s.score[k % 2] = Math.min(6, s.score[k % 2] + pts); s.start = k; }
    s.res = { team: k < 0 ? -1 : k % 2, k, pts, how }; s.ph = 'rodada'; s.turn = -1;
  }
  function domAgir(s, k, a) {
    if (s.ph !== 'play') return false;
    const mv = domJogadas(s, k), nx = (k + 1) % s.n;
    if (a.t === 'd') { if (mv.length || !s.yard.length) return false; s.hands[k].push(s.yard.pop()); fala(s, k, 'Comprei'); return true; }
    if (a.t === 'x') {
      if (mv.length || s.yard.length) return false;
      fala(s, k, 'Toc, toc'); s.turn = nx;
      if (++s.passes >= s.n) {
        const t = s.hands.map(soma), m = Math.min(...t), w = seq(s.n).filter(i => t[i] === m);
        domFim(s, w.every(i => i % 2 === w[0] % 2) ? w[0] : -1, 1, 'fechado');
      }
      return true;
    }
    const m = mv.find(x => x.i === a.i && x.e === a.e); if (!m) return false;
    const [x, y] = PED[s.hands[k].splice(a.i, 1)[0]]; let pts = 1, how = 'batida';
    s.must = null; s.passes = 0;
    if (!s.board.length) s.board.push([x, y]);
    else {
      const L = s.board[0][0], R = s.board[s.board.length - 1][1], dois = [x, y].includes(L) && [x, y].includes(R) && (x !== y ? L !== R : L === R);
      if (x === y) { pts = dois ? 4 : 2; how = dois ? 'cruzada' : 'carroça'; } else if (dois) { pts = 3; how = 'lá e lô'; }
      if (a.e === 'R') s.board.push(x === R ? [x, y] : [y, x]); else { s.board.unshift(y === L ? [x, y] : [y, x]); s.o++; }
    }
    s.lastp = a.e;
    if (!s.hands[k].length) { fala(s, k, 'Bati!'); domFim(s, k, pts, how); } else s.turn = nx;
    return true;
  }
  function domPasso(s) {
    if (s.ph !== 'rodada') return;
    const w = s.score.findIndex(x => x >= 6);
    if (w >= 0) { s.ph = 'over'; s.win = w; } else domDar(s);
  }
  function domBot(s, k) {
    const mv = domJogadas(s, k), h = s.hands[k];
    if (!mv.length) return { t: s.yard.length ? 'd' : 'x' };
    const nota = m => {
      const [a, b] = PED[h[m.i]]; let v = (a + b) * .5 + (a === b ? 4 : 0) + Math.random();
      if (s.board.length) {
        const end = m.e === 'R' ? s.board[s.board.length - 1][1] : s.board[0][0], novo = a === end ? b : a;
        v += h.filter((id, i) => i !== m.i && PED[id].includes(novo)).length * 2;
      }
      return v;
    };
    return mv.map(m => [nota(m), m]).sort((x, y) => y[0] - x[0])[0][1];
  }

  /* ---------- POKER ---------- carta = valor*4 + naipe; valores 2..A */
  const MAOS = ['Carta alta', 'Par', 'Dois pares', 'Trinca', 'Sequência', 'Flush', 'Full house', 'Quadra', 'Straight flush'];
  const CEGAS = [20, 40, 80, 150, 300, 600, 1000];
  const seguida = m => { for (let h = 12; h >= 4; h--) if (((m >> (h - 4)) & 31) === 31) return h; return (m & 0x100F) === 0x100F ? 3 : -1; };
  function avaliar(cs) {
    const n = new Array(13).fill(0), sm = [0, 0, 0, 0], sn = [0, 0, 0, 0]; let m = 0;
    for (const c of cs) { const r = c >> 2, u = c & 3; n[r]++; sm[u] |= 1 << r; sn[u]++; m |= 1 << r; }
    const pt = (cat, ks) => { let v = cat; for (let i = 0; i < 5; i++) v = v * 13 + (ks[i] || 0); return v; };
    const alto = (mask, q, fora = []) => { const r = []; for (let i = 12; i >= 0 && r.length < q; i--) if ((mask >> i & 1) && !fora.includes(i)) r.push(i); return r; };
    const f = sn.findIndex(x => x >= 5);
    if (f >= 0) { const h = seguida(sm[f]); if (h >= 0) return pt(8, [h]); }
    const g = q => { const r = []; for (let i = 12; i >= 0; i--) if (n[i] === q) r.push(i); return r; };
    const q4 = g(4), q3 = g(3), q2 = g(2);
    if (q4.length) return pt(7, [q4[0], ...alto(m, 1, [q4[0]])]);
    if (q3.length && (q3.length > 1 || q2.length)) return pt(6, [q3[0], Math.max(q3[1] ?? -1, q2[0] ?? -1)]);
    if (f >= 0) return pt(5, alto(sm[f], 5));
    const st = seguida(m); if (st >= 0) return pt(4, [st]);
    if (q3.length) return pt(3, [q3[0], ...alto(m, 2, [q3[0]])]);
    if (q2.length > 1) return pt(2, [q2[0], q2[1], ...alto(m, 1, [q2[0], q2[1]])]);
    if (q2.length) return pt(1, [q2[0], ...alto(m, 3, [q2[0]])]);
    return pt(0, alto(m, 5));
  }
  const nomeMao = v => MAOS[Math.floor(v / 371293)];
  const vivos = s => seq(s.n).filter(k => !s.fold[k]);
  const ativos = s => vivos(s).filter(k => s.stack[k] > 0);
  const por = (s, k, v) => { v = Math.min(v, s.stack[k]); s.stack[k] -= v; s.bet[k] += v; s.put[k] += v; };
  function pokDar(s) {
    s.hand++; const bb = s.bb = CEGAS[Math.min(CEGAS.length - 1, Math.floor((s.hand - 1) / 5))];
    const z = () => seq(s.n).map(() => 0), d = s.deck = mix(seq(52)), nx = k => { do k = (k + 1) % s.n; while (!s.stack[k]); return k; };
    s.fold = s.stack.map(x => x <= 0); s.hands = s.fold.map(f => f ? [] : d.splice(0, 2)); s.board = []; s.bet = z(); s.put = z(); s.acted = z(); s.res = null; s.show = false;
    s.btn = nx(s.btn); const a = vivos(s).length === 2 ? s.btn : nx(s.btn), b = nx(a);
    por(s, a, bb / 2); por(s, b, bb); s.cur = bb; s.minr = bb; s.ph = 'bet'; pokProx(s, b);
  }
  function pokProx(s, de) {
    const v = vivos(s), at = ativos(s);
    if (v.length === 1) return pokFim(s);
    if (!(at.length === 1 && s.bet[at[0]] >= Math.max(...v.filter(k => k !== at[0]).map(k => s.bet[k]))))
      for (let i = 1; i <= s.n; i++) { const j = (de + i) % s.n; if (!s.fold[j] && s.stack[j] > 0 && (!s.acted[j] || s.bet[j] < s.cur)) { s.turn = j; return; } }
    s.ph = 'rua'; s.turn = -1;
  }
  function pokFim(s) {
    const v = vivos(s), sc = {}, ganho = seq(s.n).map(() => 0), put = s.put.slice(); let sobra = 0;
    if (v.length > 1) { s.show = true; v.forEach(k => sc[k] = avaliar(s.hands[k].concat(s.board))); } else sc[v[0]] = 1;
    while (put.some(x => x > 0)) {
      const m = Math.min(...put.filter(x => x > 0)), q = seq(s.n).filter(k => put[k] > 0); let pot = m * q.length + sobra; sobra = 0;
      q.forEach(k => put[k] -= m);
      const e = q.filter(k => !s.fold[k]); if (!e.length) { sobra = pot; continue; }
      const top = Math.max(...e.map(k => sc[k])), w = e.filter(k => sc[k] === top), cada = Math.floor(pot / w.length);
      w.forEach((k, i) => ganho[k] += cada + (i < pot - cada * w.length ? 1 : 0));
    }
    if (sobra) ganho[v[0]] += sobra;
    ganho.forEach((g, k) => s.stack[k] += g);
    const tops = v.filter(k => sc[k] === Math.max(...v.map(x => sc[x])));
    s.res = { w: tops, amt: tops.map(k => ganho[k]), nm: s.show ? nomeMao(sc[tops[0]]) : '' };
    s.ph = 'fim'; s.turn = -1;
  }
  function pokAgir(s, k, a) {
    if (s.ph !== 'bet') return false;
    const falta = s.cur - s.bet[k];
    if (a.t === 'f') { s.fold[k] = true; fala(s, k, 'Passo fora'); }
    else if (a.t === 'c') { fala(s, k, !falta ? 'Mesa' : s.stack[k] <= falta ? 'All-in!' : 'Pago'); por(s, k, falta); }
    else if (a.t === 'r') {
      const max = s.bet[k] + s.stack[k], v = Math.floor(Number(a.v)); if (!Number.isFinite(v) || max <= s.cur) return false;
      const alvo = Math.min(max, Math.max(v, s.cur + s.minr)), alta = alvo - s.cur;
      fala(s, k, alvo === max ? 'All-in!' : s.cur ? 'Aumento' : 'Aposto'); por(s, k, alvo - s.bet[k]);
      s.minr = Math.max(s.minr, alta); s.cur = alvo; s.acted = s.acted.map(() => 0);
    } else return false;
    s.acted[k] = 1; pokProx(s, k); return true;
  }
  function pokPasso(s) {
    if (s.ph === 'rua') {
      s.bet = s.bet.map(() => 0); s.acted = s.acted.map(() => 0); s.cur = 0; s.minr = s.bb;
      if (s.board.length === 5) return pokFim(s);
      s.board.push(...s.deck.splice(0, s.board.length ? 1 : 3));
      if (ativos(s).length > 1) { s.ph = 'bet'; pokProx(s, s.btn); }
    } else if (s.ph === 'fim') {
      const viv = seq(s.n).filter(k => s.stack[k] > 0); let lugar = viv.length;
      seq(s.n).filter(k => !s.stack[k] && !s.place[k]).sort((a, b) => s.put[b] - s.put[a]).forEach(k => s.place[k] = ++lugar);
      if (viv.length === 1) { s.place[viv[0]] = 1; s.ph = 'over'; s.win = viv[0]; } else pokDar(s);
    }
  }
  function pokBot(s, k) {
    const op = Math.min(3, vivos(s).length - 1), vis = s.hands[k].concat(s.board), resto = seq(52).filter(c => !vis.includes(c)); let w = 0; const N = 140;
    for (let i = 0; i < N; i++) {
      for (let j = 0; j < 5 - s.board.length + op * 2; j++) { const r = j + rnd(resto.length - j); [resto[j], resto[r]] = [resto[r], resto[j]]; }
      let p = 5 - s.board.length; const bd = s.board.concat(resto.slice(0, p)), eu = avaliar(s.hands[k].concat(bd)); let ok = 1;
      for (let o = 0; o < op; o++, p += 2) { const v = avaliar([resto[p], resto[p + 1], ...bd]); if (v > eu) { ok = 0; break; } if (v === eu) ok = .5; }
      w += ok;
    }
    const eq = w / N, pot = s.put.reduce((a, b) => a + b, 0), falta = Math.min(s.cur - s.bet[k], s.stack[k]), odds = falta / (pot + falta), r = Math.random(), justo = 1 / (op + 1);
    const ap = f => ({ t: 'r', v: s.cur + Math.max(s.minr, Math.round(pot * f / 10) * 10) });
    const pode = s.stack[k] > falta;
    if (!falta) return pode && (eq > justo * 1.5 ? r < .65 : r < .09) ? ap(eq > .75 ? .75 : .5) : { t: 'c' };
    if (pode && eq > Math.max(.62, justo * 1.8) && r < .45) return ap(.7);
    const caro = falta / (s.stack[k] + 1);
    return eq > odds + (caro > .5 ? .1 : .02) || (falta <= s.bb && eq > justo * .75) ? { t: 'c' } : { t: 'f' };
  }

  /* ---------- FACHADA ---------- */
  const tipo = g => g.startsWith('truco') ? 't' : g === 'domino' ? 'd' : 'p';
  const pega = (s, t, d, p) => ({ t, d, p })[tipo(s.g)];
  const J = {
    novo(g, n, hum) {
      const s = { g, n, hum: hum.slice(), score: [0, 0], v: 1 };
      if (tipo(g) === 't') { s.m = g === 'truco-mineiro' ? 'm' : 'p'; s.dealer = rnd(n); trucoDar(s); }
      else if (g === 'domino') { s.start = -1; domDar(s); }
      else { s.stack = seq(n).map(() => 1500); s.place = seq(n).map(() => 0); s.hand = 0; s.btn = rnd(n); pokDar(s); }
      return s;
    },
    agir(s, k, a) {
      if (!a || typeof a !== 'object' || s.turn !== k || s.ph === 'over') return false;
      const ok = pega(s, trucoAgir, domAgir, pokAgir)(s, k, a); if (ok) s.v++; return ok;
    },
    passo(s) { if (s.turn !== -1 || s.ph === 'over') return; pega(s, trucoPasso, domPasso, pokPasso)(s); s.v++; },
    bot: (s, k) => pega(s, trucoBot, domBot, pokBot)(s, k),
    pub(s) { const { deck, yard, ...r } = s; if (yard) r.yn = yard.length; return r; },
    tipo, forca, podePedir, subir, domJogadas, PED, GRITO, PASSOS, avaliar, nomeMao
  };
  root.J = J; if (typeof module !== 'undefined') module.exports = J;
})(typeof window !== 'undefined' ? window : globalThis);
