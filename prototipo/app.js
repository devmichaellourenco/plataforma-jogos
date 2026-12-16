// Telas, fichas e mesas do Pé de Mesa. As regras ficam em jogos.js.
{
const $ = i => document.getElementById(i), seq = n => Array.from({ length: n }, (_, i) => i);
const esc = t => String(t).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'), fmt = n => Number(n).toLocaleString('pt-BR');
const FX = '<svg class="f" viewBox="0 0 24 24" aria-hidden="true"><use href="#fx"/></svg>';
const hoje = (d = new Date()) => d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
const le = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, grava = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch {} };

/* ---------- personagens ---------- */
const GENTE = [ // nome, fundo, pele, cabelo, cor do cabelo, camisa, extra
  ['Tonho', '#1f7fc4', '#c98a5b', 'bone', '#d5321f', '#fff6e0', 'bigode'], ['Neide', '#e2587a', '#8a5433', 'afro', '#2a1510', '#ffc233', 'brinco'],
  ['Betão', '#f2a900', '#f0bd92', 'careca', '#5b3a22', '#1f7fc4', 'barba'], ['Cidinha', '#0d8a80', '#e8ae80', 'coque', '#c9c3bd', '#d5321f', 'oculos'],
  ['Juarez', '#7a3fa0', '#70412a', 'curto', '#1d100c', '#f2a900', 'bigode'], ['Lurdes', '#d5321f', '#f3c8a4', 'longo', '#a8401c', '#0d8a80', 'brinco'],
  ['Dedé', '#3f8f3a', '#a9683f', 'palha', '#e8bf62', '#fff6e0', ''], ['Yara', '#e8752a', '#b87546', 'longo', '#1d100c', '#7a3fa0', '']];
function busto(i) {
  const [, , p, h, hc, c, x] = GENTE[i] || GENTE[0], L = 'stroke="#3a120d" stroke-width="1.6" stroke-linejoin="round"';
  const tras = { afro: `<circle cx="32" cy="24" r="19" fill="${hc}" ${L}/>`, longo: `<path d="M15 26C13 6 51 6 49 26l3 24H12z" fill="${hc}" ${L}/>`, coque: `<circle cx="32" cy="8" r="7" fill="${hc}" ${L}/>` }[h] || '';
  const topo = { afro: `<path d="M20 24c4-9 20-9 24 0 0-14-24-14-24 0z" fill="${hc}"/>`, longo: `<path d="M19 28c1-8 9-8 14-13 3 5 10 6 12 13C48 8 16 8 19 28z" fill="${hc}"/>`, coque: `<path d="M18 28C16 8 48 8 46 28c-3-10-25-10-28 0z" fill="${hc}" ${L}/>`, curto: `<path d="M18 27C15 7 49 7 46 27c-2-7-4-9-14-9s-12 2-14 9z" fill="${hc}" ${L}/>`, careca: '', bone: `<path d="M17 23C16 6 48 6 47 23z" fill="${hc}" ${L}/><path d="M16 23c10-4 30-4 40 1-3 4-30 1-40-1z" fill="#8f1d12" ${L}/>`, palha: `<path d="M20 20C21 5 43 5 44 20z" fill="${hc}" ${L}/><ellipse cx="32" cy="20.5" rx="23" ry="4.5" fill="${hc}" ${L}/><path d="M20 18c8 2 16 2 24 0" stroke="#d5321f" stroke-width="3" fill="none"/>` }[h];
  const ex = { bigode: '<path d="M23 39c4-5 7-3 9-1 2-2 5-4 9 1-5 2-7 1-9-1-2 2-4 3-9 1z" fill="#2a1510"/>', barba: `<path d="M18 31c0 20 28 20 28 0-2 6-7 5-14 5s-12 1-14-5z" fill="${hc}"/><path d="M27 40q5 3.500 10 0" stroke="#fff" stroke-width="2.200" fill="none" stroke-linecap="round"/>`, oculos: '<g fill="#fff8" stroke="#3a120d" stroke-width="1.800"><circle cx="25.500" cy="30" r="5"/><circle cx="38.500" cy="30" r="5"/><path d="M30.500 30h3"/></g>', brinco: '<circle cx="17.500" cy="38" r="2.600" fill="#ffc233" stroke="#3a120d"/><circle cx="46.500" cy="38" r="2.600" fill="#ffc233" stroke="#3a120d"/>' }[x] || '';
  return `${tras}<path d="M8 66c0-14 12-17 24-17s24 3 24 17z" fill="${c}" ${L}/><path d="M26 42h12v8q-6 6-12 0z" fill="${p}" ${L}/><circle cx="17.500" cy="31" r="3.500" fill="${p}" ${L}/><circle cx="46.500" cy="31" r="3.500" fill="${p}" ${L}/><path d="M18 26c0-18 28-18 28 0v5c0 18-28 18-28 0z" fill="${p}" ${L}/><path d="M32 30.500q3 4 0 4.500" stroke="#3a120d" stroke-width="1.500" fill="none"/><path d="M22 25.500q3-2 6 0M36 25.500q3-2 6 0" stroke="#3a120d" stroke-width="1.700" fill="none" stroke-linecap="round"/>${x === 'bigode' || x === 'barba' ? '' : '<path d="M26 38q6 6 12 0z" fill="#fff" stroke="#3a120d" stroke-width="1.500" stroke-linejoin="round"/>'}${ex}<circle cx="25.500" cy="30" r="1.900" fill="#21140f"/><circle cx="38.500" cy="30" r="1.900" fill="#21140f"/>${topo}`;
}
let cid = 0;
const cara = i => { i = GENTE[i] ? i : 0; const id = 'cl' + cid++; return `<svg viewBox="0 0 64 64" aria-hidden="true"><clipPath id="${id}"><circle cx="32" cy="32" r="32"/></clipPath><g clip-path="url(#${id})"><path fill="${GENTE[i][1]}" d="M0 0h64v64H0z"/><g transform="translate(3.200 5) scale(.9)">${busto(i)}</g></g></svg>`; };

/* ---------- cartas, pedras e cenas ---------- */
const VT = '4567QJKA23', VP = '23456789TJQKA';
const carta = (c, o = {}) => {
  const tag = o.bt != null ? 'button' : 'div', at = (o.bt != null ? ` data-i="${o.bt}" data-do="carta"${o.off ? ' disabled' : ''}` : '') + (o.st || '');
  if (c == null) return `<${tag} class="c k ${o.k || ''}"${at} aria-label="Carta virada"></${tag}>`;
  const u = c & 3, r = (o.p ? VP : VT)[c >> 2].replace('T', '10');
  return `<${tag} class="c ${u % 2 ? '' : 'v'} ${o.k || ''}"${at} aria-label="${r} de ${['ouros', 'espadas', 'copas', 'paus'][u]}"><b>${r}</b><svg><use href="#s${u}"/></svg></${tag}>`;
};
const PIP = [[], [4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]], PCOR = ['', '#1f7fc4', '#2f8f3a', '#d5321f', '#7a3fa0', '#e8752a', '#21140f'];
const meia = (n, x, y, dt) => PIP[n].map(p => { let a = p % 3, b = p / 3 | 0; if (dt) [a, b] = [b, a]; return `<circle cx="${x + 5 + a * 5}" cy="${y + 5 + b * 5}" r="2" fill="${PCOR[n]}"/>`; }).join('');
const pedraG = (a, b, dt) => `<rect x=".700" y=".700" width="${dt ? 38.6 : 18.6}" height="${dt ? 18.6 : 38.6}" rx="3" fill="#fffaf0" stroke="#3a120d" stroke-width="1.200"/><path d="${dt ? 'M20 3v14' : 'M3 20h14'}" stroke="#3a120d"/>${meia(a, 0, 0, dt)}${meia(b, dt ? 20 : 0, dt ? 0 : 20, dt)}`;
const pedra = (a, b, dt, w, st = '') => `<svg viewBox="0 0 ${dt ? '40 20' : '20 40'}" width="${dt ? 2 * w : w}" height="${dt ? w : 2 * w}" style="${st}" role="img" aria-label="Pedra ${a} e ${b}">${pedraG(a, b, dt)}</svg>`;
const cG = (r, u, x, y, g, e = 1) => `<g transform="translate(${x} ${y}) rotate(${g}) scale(${e})"><rect x="-25" y="-35" width="50" height="70" rx="6" fill="#fffaf0" stroke="#3a120d" stroke-width="2"/><g fill="${u % 2 ? '#21140f' : '#d5321f'}"><text x="-20" y="-11" font-family="Lilita One" font-size="23">${r}</text><use href="#s${u}" x="-9" y="-4" width="31" height="31"/></g></g>`;
const ficha = (x, y, c, q = 1) => seq(q).map(i => `<g transform="translate(${x} ${y - i * 7})"><path d="M-19 0v7a19 8 0 0 0 38 0v-7z" fill="#3a120d"/><ellipse rx="19" ry="8" fill="${c}" stroke="#3a120d" stroke-width="2"/><ellipse rx="11" ry="4.400" fill="none" stroke="#fff6e0" stroke-width="2.500" stroke-dasharray="6 4"/></g>`).join('');
const pG = (a, b, x, y, g, e) => `<g transform="translate(${x} ${y}) rotate(${g}) scale(${e}) translate(-10 -20)">${pedraG(a, b)}</g>`;
$('cena').innerHTML = `<g fill="none" stroke="#3a120d" stroke-width="3"><path d="M0 34Q180 92 350 44T700 34"/></g>${seq(13).map(i => { const x = 28 + i * 53, t = x / 350, y = x < 350 ? 34 + 4 * (t * (1 - t)) * 24 + t * 10 + 6 : 48 - (x - 350) / 35 - 12 * Math.sin((x - 350) / 350 * 3.14) + 2; return `<path d="M${x - 15} ${y}h30l-15 30z" fill="${['#d5321f', '#0d8a80', '#fff6e0', '#1f7fc4'][i % 4]}" stroke="#3a120d" stroke-width="2" stroke-linejoin="round"/>`; }).join('')}
<g transform="translate(18 118) scale(3)">${busto(0)}</g><g transform="translate(490 118) scale(3)">${busto(5)}</g><g transform="translate(176 86) scale(2.900)">${busto(1)}</g><g transform="translate(334 92) scale(2.900)">${busto(6)}</g>
<path d="M60 340v100h24v-90zM640 340v100h-24v-90z" fill="#a32012" stroke="#3a120d" stroke-width="4"/><path d="M22 318v22q0 24 60 30 268 24 536 0 60-6 60-30v-22z" fill="#a32012" stroke="#3a120d" stroke-width="4"/><ellipse cx="350" cy="316" rx="328" ry="54" fill="#d5321f" stroke="#3a120d" stroke-width="4"/><ellipse cx="350" cy="313" rx="296" ry="42" fill="#e5493a"/>
<g transform="translate(0 296) scale(1 .620)">${cG('4', 3, 292, 18, -16, 1.15)}${cG('7', 2, 348, 10, 3, 1.15)}${cG('A', 1, 404, 22, 18, 1.15)}</g>
<g transform="translate(0 300) scale(1 .620)">${pG(6, 6, 150, 24, 62, 1.5)}${pG(6, 3, 200, 38, 84, 1.5)}</g>${ficha(500, 322, '#f2a900', 4)}${ficha(546, 332, '#1f7fc4', 2)}${ficha(462, 340, '#fff6e0', 1)}`;

const JOGOS = {
  'truco-paulista': { nome: 'Truco Paulista', cor: '#c42a18', tx: 'Manilha na vira, até 12 pontos', tam: [2, 4], arte: cG('3', 1, 88, 130, -22, 1.5) + cG('3', 2, 138, 112, 0, 1.5) + cG('3', 3, 188, 130, 22, 1.5),
    regras: ['São três cartas para cada um. Quem vence duas das três vazas leva a mão.', 'A ordem da mais fraca para a mais forte é 4, 5, 6, 7, Q, J, K, A, 2, 3. A carta virada define a manilha: é a seguinte na ordem. Entre manilhas vale paus, copas, espadas e ouros.', 'A mão começa valendo 1. Os pedidos sobem para 3, 6, 9 e 12. Quem corre entrega o valor que estava em jogo.', 'Com 11 pontos, seu lado decide se joga valendo 3 ou corre e entrega 1. Se os dois lados têm 11, todo mundo joga no escuro.', 'Se a primeira vaza empata, quem vence a segunda leva. A partir da segunda vaza você pode jogar uma carta virada.'] },
  'truco-mineiro': { nome: 'Truco Mineiro', cor: '#1a5fa8', tx: 'Manilhas fixas: zap, copas, espadilha, ouros', tam: [2, 4], arte: cG('7', 2, 92, 132, -18, 1.5) + cG('4', 3, 162, 116, 10, 1.75),
    regras: ['São três cartas para cada um. Quem vence duas das três vazas leva a mão.', 'As manilhas são sempre as mesmas, da mais forte para a mais fraca: 4 de paus (zap), 7 de copas, ás de espadas (espadilha) e 7 de ouros. Depois vêm 3, 2, A, K, J, Q, 7, 6, 5, 4.', 'A mão começa valendo 2. Os pedidos sobem para 4, 8, 10 e 12.', 'Com 10 pontos, seu lado decide se joga valendo 4 ou corre e entrega 2. Nessa mão ninguém pede truco.'] },
  domino: { nome: 'Dominó', cor: '#0d7f7a', tx: 'Batida, carroça, lá e lô e cruzada', tam: [2, 4], arte: pG(6, 6, 92, 120, -20, 3.4) + pG(5, 3, 172, 118, 14, 3.4),
    regras: ['São sete pedras para cada um. Na primeira rodada sai a maior carroça; depois começa quem bateu.', 'No mano a mano, quem não tem jogada compra do monte até ter. Em duplas não há monte: quem não tem jogada passa.', 'Batida simples vale 1. Bater com carroça vale 2. Lá e lô, a pedra que serve nas duas pontas, vale 3. Cruzada, a carroça que serve nas duas pontas, vale 4.', 'Jogo fechado: ganha 1 ponto quem tiver menos pontos na mão. Empate não pontua.', 'A partida vai até 6 pontos.'] },
  poker: { nome: 'Poker', cor: '#7d1c50', tx: "Texas Hold'em, mesa de quatro", tam: [4], arte: ficha(80, 178, '#f2a900', 5) + cG('A', 3, 124, 108, -12, 1.5) + cG('A', 0, 176, 116, 14, 1.5) + ficha(200, 196, '#1f7fc4', 3),
    regras: ['Cada um recebe duas cartas e usa as cinco da mesa para montar a melhor mão de cinco.', 'Todos começam com 1.500 pontos de mesa. As apostas obrigatórias sobem a cada cinco mãos.', 'A partida segue até sobrar um jogador. O primeiro leva três entradas e o segundo recebe a entrada de volta.', 'Da mais forte para a mais fraca: straight flush, quadra, full house, flush, sequência, trinca, dois pares, par, carta alta.'] }
};
const SALAS = [['Balcão', 100], ['Mesa do canto', 1000], ['Salão do fundo', 5000]];
$('jogos').innerHTML = Object.entries(JOGOS).map(([g, j]) => `<a class="jg" href="#${g}" style="background:${j.cor}"><div><h3>${j.nome}</h3><p>${j.tx}</p><span class="bt y">Ver mesas</span></div><svg viewBox="0 0 250 220" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${j.arte}</svg></a>`).join('');

/* ---------- perfil e fichas ---------- */
const MIS = [['Jogue 3 partidas', 3, 500], ['Vença 2 partidas', 2, 800], ['Peça truco 3 vezes', 3, 600]];
let P = Object.assign({ n: 'Visitante', av: 7, c: 10000, st: {}, bn: { d: '', k: 0 }, ms: { d: '', p: [0, 0, 0], r: [0, 0, 0] }, t: 0, som: 1 }, le('pdm-perfil'));
let nuvem = null, euId = null, rankDb = null;
const wins = () => Object.values(P.st).reduce((a, s) => a + s[1], 0);
function diaNovo() { if (P.ms.d !== hoje()) P.ms = { d: hoje(), p: [0, 0, 0], r: [0, 0, 0] }; }
let filaT;
function salvar() {
  P.t = Date.now(); grava('pdm-perfil', P); pinta();
  clearTimeout(filaT); filaT = setTimeout(() => {
    nuvem?.set({ json: JSON.stringify(P), t: P.t }).catch(() => {});
    if (rankDb && wins()) rankDb.doc('ranking/' + euId).set({ n: P.n, av: P.av, w: wins() }).catch(() => {});
  }, 900);
}
const missao = (i, q = 1) => { diaNovo(); P.ms.p[i] = Math.min(MIS[i][1], P.ms.p[i] + q); };
function pinta() {
  diaNovo();
  $('eu').innerHTML = cara(P.av) + FX + fmt(P.c);
  const ja = P.bn.d === hoje(), ont = new Date(); ont.setDate(ont.getDate() - 1);
  const k = ja ? P.bn.k : P.bn.d === hoje(ont) ? Math.min(5, P.bn.k + 1) : 1;
  $('bonus').innerHTML = `<h2>${ja ? 'Bônus de hoje no bolso' : 'Bônus do dia'}</h2><span class="n lil">${fmt(k * 1000)} fichas</span><div class="dias" role="img" aria-label="Dia ${k} de 5">${seq(5).map(i => `<i class="${i < k ? 'k' : ''}">${i + 1}</i>`).join('')}</div><p>Volte todo dia: o bônus cresce até 5.000 no quinto dia seguido.</p>${ja ? '' : '<button class="bt" data-do="bonus">Pegar o bônus</button>'}${P.c < 100 ? '<button class="bt y" data-do="fiado">Pegar 1.000 no fiado</button>' : ''}`;
  $('ms').innerHTML = MIS.map(([t, m, v], i) => `<div class="mi"><b>${t}</b><button class="bt y" data-do="missao" data-i="${i}" ${P.ms.p[i] < m || P.ms.r[i] ? 'disabled' : ''}>${P.ms.r[i] ? 'Recebido' : '+' + v}</button><div style="display:flex;gap:10px;align-items:center"><div class="tr" style="flex:1"><b style="width:${P.ms.p[i] / m * 100}%"></b></div>${P.ms.p[i]}/${m}</div></div>`).join('');
  $('avs').innerHTML = GENTE.map((g, i) => `<button data-do="av" data-i="${i}" aria-pressed="${P.av === i}" aria-label="${g[0]}">${cara(i)}</button>`).join('');
  $('bars').innerHTML = Object.entries(JOGOS).map(([g, j]) => { const [a, b] = P.st[g] || [0, 0]; return `<div><span>${j.nome}</span><u><b style="width:${a ? b / a * 100 : 0}%"></b></u><span>${b} de ${a} vitórias</span></div>`; }).join('');
  if (document.activeElement !== $('nome')) $('nome').value = P.n;
  $('volta').hidden = !le('pdm-mesa') || !!M;
  pintaRank();
}
let placar = null;
function pintaRank() {
  let l = placar ? placar.filter(x => x.id !== euId) : [];
  if (wins() || !l.length) l.push({ n: P.n, av: P.av, w: wins(), id: euId, eu: 1 });
  l = l.sort((a, b) => b.w - a.w).slice(0, 20);
  $('rkt').textContent = placar ? 'Todo mundo que já venceu uma partida aqui, do maior para o menor.' : 'Por enquanto só aparece você. O ranking geral entra quando a página está conectada.';
  $('rk').innerHTML = l.map((x, i) => `<li class="${x.eu ? 'eu2' : ''}"><span class="p lil">${i + 1}</span>${cara(x.av | 0)}<span>${esc(x.n)}${x.eu ? ' (você)' : ''}</span><span class="g">${fmt(x.w)} ${x.w === 1 ? 'vitória' : 'vitórias'}</span></li>`).join('');
}
let avT; const av = $('aviso'), aviso = t => { av.textContent = t; av.hidden = false; ($('dlg').open ? $('dlg') : document.body).append(av); clearTimeout(avT); avT = setTimeout(() => av.hidden = true, 3200); };
$('dlg').addEventListener('close', () => document.body.append(av));

/* ---------- som ---------- */
let ac; const bip = (f, d = .07, t = 'triangle', v = .12, q = 0) => { if (!P.som) return; try { ac ||= new AudioContext(); const o = ac.createOscillator(), g = ac.createGain(), n = ac.currentTime + q; o.type = t; o.frequency.setValueAtTime(f, n); o.frequency.exponentialRampToValueAtTime(f * .6, n + d); g.gain.setValueAtTime(v, n); g.gain.exponentialRampToValueAtTime(.001, n + d); o.connect(g).connect(ac.destination); o.start(n); o.stop(n + d); } catch {} };
const festa = ok => (ok ? [523, 659, 784, 1046] : [330, 262]).forEach((f, i) => bip(f, .22, 'triangle', .14, i * .13));

/* ---------- navegação ---------- */
let tam = 2;
function rota() {
  const h = location.hash.slice(1), j = JOGOS[h], pf = h === 'perfil' || h === 'ranking';
  $('inicio-v').hidden = !!j || pf; $('salas-v').hidden = !j; $('perfil-v').hidden = !pf;
  document.querySelectorAll('.bar nav a').forEach(a => a.hash === '#' + h ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  if (j) salas(h);
  scrollTo(0, 0); if (h === 'ranking') $('rank').scrollIntoView();
}
function salas(g) {
  const j = JOGOS[g], pk = g === 'poker', n = j.tam.includes(tam) ? tam : j.tam[0];
  $('salas').innerHTML = `<div class="topo"><div><h1>${j.nome}</h1><p>${j.tx}.</p></div>${pk ? '' : `<div class="seg" role="group" aria-label="Formato">${[[2, 'Mano a mano'], [4, 'Duplas']].map(([v, t]) => `<button data-do="tam" data-n="${v}" data-g="${g}" aria-pressed="${v === n}">${t}</button>`).join('')}</div>`}</div>
  <div class="sls">${SALAS.map(([t, f]) => `<div class="sl" style="background:${j.cor}"><h3>${t}</h3><dl><div><dt>Entrada</dt><dd class="lil">${fmt(f)}</dd></div><div><dt>Prêmio</dt><dd class="lil">${fmt(f * (pk ? 3 : 2))}</dd></div></dl><button class="bt y" data-do="jogar" data-g="${g}" data-n="${n}" data-f="${f}">Jogar</button></div>`).join('')}</div>
  <div class="amg"><div><h3>Mesa com amigos</h3><p>Abra a mesa, mande o código e comece quando quiser. Cadeira vazia vira robô.</p></div><button class="bt" data-do="abrir" data-g="${g}" data-n="${n}">Abrir mesa</button><button class="bt b" data-do="codigo">Tenho um código</button></div>
  <div class="rg"><h2>Como se joga</h2><ul>${j.regras.map(r => `<li>${r}</li>`).join('')}</ul></div>`;
}

/* ---------- partida ---------- */
// M: { s, eu (minha cadeira), cad: [{n, av, bot, peer}], f (entrada), host, sala, id }
let M = null, tmr = null, ui = {};
const premio = (g, f, lugar) => g === 'poker' ? (lugar === 1 ? f * 3 : lugar === 2 ? f : 0) : lugar === 1 ? f * 2 : 0;
const robos = fora => { const l = seq(8).filter(i => !fora.includes(i)).sort(() => Math.random() - .5); return () => { const i = l.pop() ?? 0; return { n: GENTE[i][0], av: i, bot: true }; }; };
function cobrar(f) { if (P.c < f) { aviso('Faltam fichas para essa mesa. Pegue o bônus do dia ou escolha uma entrada menor.'); return false; } P.c -= f; salvar(); return true; }
function comecar(g, n, f) {
  if (!cobrar(f)) return;
  const r = robos([P.av]), cad = [{ n: P.n, av: P.av }, ...seq(n - 1).map(r)];
  M = { s: J.novo(g, n, cad.map(c => !c.bot)), eu: 0, cad, f, host: true }; abre();
}
const naMesa = v => { try { v ? sessionStorage.setItem('pdm-aberta', 1) : sessionStorage.removeItem('pdm-aberta'); } catch {} };
function abre() { ui = {}; naMesa(!M.sala); $('mesa').hidden = false; document.body.style.overflow = 'hidden'; $('dlg').close(); toca(); }
function fecha() { clearTimeout(tmr); M = null; $('mesa').hidden = true; $('mesa').innerHTML = ''; document.body.style.overflow = ''; grava('pdm-mesa', null); naMesa(0); pinta(); }
function toca() { // roda após cada mudança de estado
  const { s } = M; clearTimeout(tmr);
  if (M.host && !M.sala) grava('pdm-mesa', M);
  if (M.host && M.sala) M.sala.presence({ m: { id: M.id, f: M.f, cad: M.cad, s: J.pub(s) } }).catch(() => {});
  mesa();
  if (s.ph === 'over' || (s.place?.[M.eu] && !M.sala)) return fim();
  if (!M.host) return;
  const vez = s.turn, v = s.v, vai = (ms, fn) => { tmr = setTimeout(() => { if (M && M.s === s && s.v === v) { fn(); toca(); } }, ms); };
  const robo = () => { if (!J.agir(s, vez, J.bot(s, vez))) J.agir(s, vez, { t: s.g === 'poker' ? 'f' : 'no' }); };
  if (vez < 0) return vai({ vaza: 1300, mao: 2300, rodada: 3400, rua: 900, fim: s.show ? 3800 : 1700 }[s.ph] || 1000, () => J.passo(s));
  if (M.cad[vez].bot) return vai(700 + Math.random() * 800, robo);
  if (M.sala) vai(vez === M.eu ? 60000 : 50000, robo); // ninguém segura a mesa
}
function jogar(a) {
  const { s, eu } = M; if (s.turn !== eu) return;
  if (a.t === 'ask' || a.t === 'up') missao(2);
  ui = { bub: ui.bub, sid: ui.sid };
  if (M.host) { if (J.agir(s, eu, a)) { bip(420); toca(); } }
  else if (ui.env !== s.v) { ui.env = s.v; bip(420); M.sala.presence({ a: { id: M.id, v: s.v, a } }).catch(() => {}); mesa(); }
}
function fim() {
  const { s, eu, f } = M; if (M.pago) return; M.pago = true;
  const lugar = s.g === 'poker' ? s.place[eu] : s.win === eu % 2 ? 1 : 2, ok = lugar === 1, g = premio(s.g, f, lugar), online = !!M.sala;
  P.c += g; const st = P.st[s.g] || [0, 0]; P.st[s.g] = [st[0] + 1, st[1] + (ok ? 1 : 0)]; missao(0); if (ok) missao(1);
  grava('pdm-mesa', null); salvar(); festa(ok); const n = s.n;
  setTimeout(() => dlg(`<div><h2>${ok ? 'Você levou a mesa!' : s.g === 'poker' ? `Você ficou em ${lugar}º lugar` : 'Não foi dessa vez'}</h2><p>${s.g === 'poker' ? '' : `Placar final: ${s.score[eu % 2]} a ${s.score[1 - eu % 2]}. `}${g ? `Entraram ${fmt(g)} fichas na sua conta.` : `A entrada de ${fmt(f)} ficou na mesa.`}</p><div class="ac" style="justify-content:start">${online ? (M?.host ? '<button class="bt" data-do="denovo">Outra com a mesma turma</button>' : '') : `<button class="bt" data-do="jogar" data-g="${s.g}" data-n="${n}" data-f="${f}">Jogar de novo</button>`}<button class="bt b" data-do="sair">Voltar ao salão</button></div></div>`), 900);
}

/* ---------- desenho da mesa ---------- */
const lado = (k, n, eu) => n === 2 ? ['b', 't'][(k - eu + 2) % 2] : ['b', 'l', 't', 'r'][(k - eu + 4) % 4];
function assento(k) {
  const { s, eu, cad } = M, l = lado(k, s.n, eu), c = cad[k], pk = s.g === 'poker'; let mh = '', sub = '';
  if (k !== eu) {
    const h = s.hands[k] || [], par = s.n === 4 && k % 2 === eu % 2 && s.ph === 'onze';
    if (s.g === 'domino') mh = s.ph === 'rodada' ? h.map(i => `<span class="pd">${pedra(...J.PED[i], false, 13)}</span>`).join('') : ''; else if (!pk) mh = h.map(x => carta(par ? x : null, { k: par ? 'f' : '' })).join('');
    else if (!s.fold[k]) mh = h.map(x => carta(s.show && s.ph === 'fim' ? x : null, { p: 1, k: s.show && s.ph === 'fim' ? 'f' : '' })).join('');
    if (s.g === 'domino') sub = h.length + (h.length === 1 ? ' pedra' : ' pedras');
  }
  if (pk) sub = s.place[k] ? s.place[k] + 'º lugar' : fmt(s.stack[k]) + (s.btn === k ? ', dá as cartas' : '');
  const b = ui.bub?.k === k && ui.bub.ate > Date.now() ? `<span class="bub">${esc(ui.bub.tx)}</span>` : '';
  return `<div class="st ${l} ${s.turn === k ? 'on' : ''} ${pk && s.fold[k] && s.ph !== 'fim' ? 'off' : ''}"><span class="a">${cara(c.av | 0)}</span><span class="nm">${k === eu ? 'Você' : esc(c.n)}</span>${sub ? `<span class="sub">${sub}</span>` : ''}${pk && s.bet[k] ? `<span class="ap">${FX}${fmt(s.bet[k])}</span>` : ''}<span class="mh">${mh}</span>${b}</div>`;
}
const bt = (t, a, k = '') => `<button class="bt ${k}" data-do="acao" data-a='${JSON.stringify(a)}'>${t}</button>`;
function telaTruco() {
  const { s, eu } = M, me = eu % 2, meu = s.turn === eu, forte = s.table.length ? Math.max(...s.table.map(x => J.forca(s, x.c, x.h))) : 0;
  const pos = { b: 'pb', t: 'pt', l: 'pl_', r: 'pr' };
  const ct = `<div class="ct"><div class="vz">${s.table.map((x, i) => carta(x.h ? null : x.c, { k: pos[lado(x.k, s.n, eu)] + (i === s.table.length - 1 && ui.tl !== s.table.length ? ' new' : '') + (J.forca(s, x.c, x.h) >= 100 ? ' mn' : '') + (s.ph === 'vaza' && s.best !== x.k ? ' ap' : '') })).join('')}</div></div>${s.vira != null ? `<div class="vira">${carta(s.vira)}Manilha: ${VT[((s.vira >> 2) + 1) % 10]}</div>` : ''}`;
  let msg = '';
  if (s.ph === 'mao') msg = s.res.team < 0 ? 'Tudo empatado, ninguém pontua' : `${s.res.team === me ? (s.n > 2 ? 'Sua dupla fez' : 'Você fez') : (s.n > 2 ? 'Eles fizeram' : 'O adversário fez')} ${s.res.pts} ${s.res.pts === 1 ? 'ponto' : 'pontos'}`;
  else if (s.ph === 'vaza') msg = s.best < 0 ? 'Empachou' : '';
  let ac = '', joga = false;
  if (meu && s.ph === 'ask') ac = `<span>${esc(J.GRITO[J.PASSOS[s.m].indexOf(s.ask.to)])} Vale ${s.ask.to}.</span>` + bt('Aceitar', { t: 'yes' }, 'y') + (s.ask.to < 12 ? bt('Pedir ' + J.GRITO[J.PASSOS[s.m].indexOf(J.subir(s, s.ask.to))].slice(0, -1).toLowerCase(), { t: 'up' }) : '') + bt('Correr', { t: 'no' }, 'b');
  else if (meu && s.ph === 'onze') ac = `<span>Mão de ${s.m === 'm' ? 'dez' : 'onze'}: joga valendo ${s.m === 'm' ? 4 : 3}?</span>` + bt('Jogar', { t: 'yes' }, 'y') + bt('Correr', { t: 'no' }, 'b');
  else if (meu && s.ph === 'play') { joga = true; ac = (J.podePedir(s, eu) ? bt(J.GRITO[J.PASSOS[s.m].indexOf(J.subir(s, s.val))], { t: 'ask' }) : '') + (s.tricks.length ? `<button class="bt b" data-do="virar" aria-pressed="${!!ui.vira}">${ui.vira ? 'Desvirar carta' : 'Jogar virada'}</button>` : '') || 'Sua vez: escolha uma carta'; }
  const hd = s.hands[eu].map((c, i) => carta(s.blind || ui.vira ? null : c, { bt: i, off: !joga, k: !s.blind && !ui.vira && J.forca(s, c) >= 100 ? 'mn' : '' })).join('');
  const pts = seq(3).map(i => s.tricks[i] === undefined ? '○' : s.tricks[i] < 0 ? '＝' : s.tricks[i] === me ? '✓' : '✗').join(' '); ui.tl = s.table.length;
  return { hud: `<span>${s.n > 2 ? 'Nós' : 'Você'}<br><b>${s.score[me]}</b></span><em>Vale ${s.val}<br><span aria-label="Vazas">${pts}</span></em><span>${s.n > 2 ? 'Eles' : 'Rival'}<br><b>${s.score[1 - me]}</b></span>`, ct, msg, hd, ac };
}
function corrente(s, W, H) { // distribui as pedras em serpentina a partir da primeira
  let melhor = null;
  for (let lim = 5; lim <= 15; lim++) {
    const it = [], anda = (ps, sg) => {
      let x = 1, y = 0, d = 1, i = 0; const p0 = s.board[s.o]; x = p0[0] === p0[1] ? .5 : 1;
      while (i < ps.length) {
        const [a, b] = ps[i], db = a === b, w = db ? 1 : 2;
        if (Math.abs(x + d * w) <= lim || x * d < 0) {
          const cx = x + d * w / 2; it.push({ cx: cx * sg, cy: y * sg, dt: !db, p: d * sg > 0 ? [a, b] : [b, a], i: ps[i].i }); x += d * w; i++;
        } else { // vira a esquina com duas pedras em pé
          const cx = x + d * .5;
          for (let q = 0; q < 2 && i < ps.length; q++, i++) it.push({ cx: cx * sg, cy: (y + .5 + q * 2) * sg, dt: false, p: sg > 0 ? ps[i] : [ps[i][1], ps[i][0]], i: ps[i].i });
          y += 3; d = -d; x = cx + d * .5;
        }
      }
    };
    const f = s.board[s.o]; it.push({ cx: 0, cy: 0, dt: f[0] !== f[1], p: f, i: s.o });
    anda(s.board.slice(s.o + 1).map((p, i) => Object.assign([p[0], p[1]], { i: s.o + 1 + i })), 1);
    anda(s.board.slice(0, s.o).map((p, i) => Object.assign([p[1], p[0]], { i })).reverse(), -1);
    let a = 9e9, b = -9e9, c = 9e9, d = -9e9; it.forEach(t => { const w = t.dt ? 1 : .5, h = t.dt ? .5 : 1; a = Math.min(a, t.cx - w); b = Math.max(b, t.cx + w); c = Math.min(c, t.cy - h); d = Math.max(d, t.cy + h); });
    const u = Math.min(30, W / (b - a), H / (d - c)); if (!melhor || u > melhor.u + .5) melhor = { u, it, mx: (a + b) / 2, my: (c + d) / 2 };
  }
  return melhor;
}
function telaDomino() {
  const { s, eu } = M, me = eu % 2, meu = s.turn === eu && s.ph === 'play', mv = meu ? J.domJogadas(s, eu) : [], yn = s.yard ? s.yard.length : s.yn;
  let ct = '';
  if (s.board.length) {
    const r = $('mesa').querySelector('.felt')?.getBoundingClientRect() || { width: innerWidth - 40, height: innerHeight - 280 }, cel = s.n === 4 && innerWidth <= 600, gx = cel ? 20 : s.n === 4 ? 200 : 40, H = r.height;
    const { u, it, mx, my } = corrente(s, r.width - Math.min(gx, r.width * .46), cel ? 2 * Math.min(H * .6 - 165, H * .4 - 85) : H - (s.n === 4 ? 190 : 170)), ult = s.lastp === 'L' ? 0 : s.board.length - 1;
    ct = `<div class="chain">${it.map(t => { const w = t.dt ? 2 * u : u, h = t.dt ? u : 2 * u; return `<span class="${t.i === ult && ui.bl !== s.board.length ? 'new' : ''}" style="position:absolute;left:${(t.cx - mx) * u - w / 2}px;top:${(t.cy - my) * u - h / 2}px">${pedra(t.p[0], t.p[1], t.dt, u - 1)}</span>`; }).join('')}</div>`;
  }
  ui.bl = s.board.length; let msg = '', ac = 'Sua vez: escolha uma pedra';
  if (s.ph === 'rodada') { const r = s.res; msg = r.team < 0 ? 'Jogo fechado e empatado' : `${r.how === 'fechado' ? 'Jogo fechado. ' : ''}${r.k === eu ? 'Você bateu' : M.cad[r.k].n + (r.how === 'fechado' ? ' tinha menos pontos' : ' bateu')}${r.how === 'batida' || r.how === 'fechado' ? '' : ' de ' + r.how}: ${r.pts} ${r.pts === 1 ? 'ponto' : 'pontos'}`; if (r.k === eu && r.how === 'fechado') msg = `Jogo fechado. Você tinha menos pontos: ${r.pts} ponto`; }
  const jg = new Set(mv.map(m => m.i));
  if (!meu) ac = ''; else if (!mv.length) ac = yn ? bt(`Comprar pedra (${yn} no monte)`, { t: 'd' }, 'y') : bt('Passar a vez', { t: 'x' }, 'y');
  else if (ui.sel != null) ac = '<span>Em qual ponta?</span>' + ['L', 'R'].map(e => bt(e === 'L' ? 'Na ponta ' + s.board[0][0] : 'Na ponta ' + s.board[s.board.length - 1][1], { t: 'p', i: ui.sel, e }, 'y')).join('');
  const w = Math.min(42, Math.max(26, innerWidth / 13));
  return { hud: `<span>${s.n > 2 ? 'Nós' : 'Você'}<br><b>${s.score[me]}</b></span><em>Até 6${s.n === 2 ? `<br>Monte: ${yn}` : ''}</em><span>${s.n > 2 ? 'Eles' : 'Rival'}<br><b>${s.score[1 - me]}</b></span>`, ct, msg, ac,
    hd: s.hands[eu].map((id, i) => `<button class="pd ${meu && !jg.has(i) ? 'no' : ''}" data-do="pedra" data-i="${i}" ${jg.has(i) ? '' : 'disabled'} style="${ui.sel === i ? 'transform:translateY(-12px)' : ''}">${pedra(...J.PED[id], false, w)}</button>`).join('') };
}
function telaPoker() {
  const { s, eu } = M, meu = s.turn === eu && s.ph === 'bet', pot = s.put.reduce((a, b) => a + b, 0), novas = ui.bd !== s.board.length; ui.bd = s.board.length;
  const ct = `<div class="ct"><div><div class="pot">Pote ${fmt(pot)}</div><div class="mesa5">${s.board.map((c, i) => carta(c, { p: 1, k: novas && i >= s.board.length - (s.board.length === 3 ? 3 : 1) ? 'new' : '' })).join('')}</div></div></div>`;
  let msg = '', ac = '';
  if (s.ph === 'fim') msg = s.res.w.map((k, i) => `${k === eu ? 'Você levou' : esc(M.cad[k].n) + ' levou'} ${fmt(s.res.amt[i])}`).join('<br>') + (s.res.nm ? `<br><span style="font-size:17px">${s.res.nm}</span>` : '');
  if (meu) {
    const falta = Math.min(s.cur - s.bet[eu], s.stack[eu]), max = s.bet[eu] + s.stack[eu], min = Math.min(max, s.cur + s.minr); ui.r = Math.min(max, Math.max(min, ui.r || min));
    ac = (falta ? bt('Desistir', { t: 'f' }, 'b') : '') + bt(falta ? `Pagar ${fmt(falta)}` : 'Mesa', { t: 'c' }, 'y') + (max > s.cur ? `<button class="bt" id="apb" data-do="aposta">${ui.r === max ? 'All-in' : (s.cur ? 'Aumentar para ' : 'Apostar ') + fmt(ui.r)}</button><input type="range" id="ap" aria-label="Valor da aposta" min="${min}" max="${max}" step="10" value="${ui.r}"><button class="bt b" data-do="ponha" data-v="${s.cur + Math.round((pot + falta) / 20) * 10}">½ pote</button><button class="bt b" data-do="ponha" data-v="${max}">Tudo</button>` : '');
  } else if (s.place[eu]) ac = `Você ficou em ${s.place[eu]}º lugar. Assistindo até o fim.`;
  else if (s.fold[eu]) ac = 'Você desistiu desta mão';
  const mn = !s.fold[eu] && s.board.length >= 3 ? J.nomeMao(J.avaliar(s.hands[eu].concat(s.board))) : '';
  return { hud: `<em>Mão ${s.hand}<br>Cegas ${s.bb / 2}/${s.bb}</em>${mn ? `<span>Você tem<br>${mn}</span>` : ''}`, ct, msg, ac, hd: s.hands[eu].map(c => carta(c, { p: 1, k: s.fold[eu] ? 'ap' : '' })).join('') };
}
function mesa() {
  const { s, eu } = M, m = $('mesa');
  if (s.say && s.say.id !== ui.sid) { ui.sid = s.say.id; ui.bub = { ...s.say, ate: Date.now() + 1900 }; bip(/!$/.test(s.say.tx) ? 180 : 300, .16, 'square', .06); setTimeout(() => M && mesa(), 1950); }
  if (!m.firstChild) m.innerHTML = '<div class="hud"></div><div class="felt"></div><div class="mao"></div>';
  const foco = document.activeElement?.closest?.('#mesa') ? document.activeElement.dataset.do + (document.activeElement.dataset.i ?? '') : null;
  const t = { t: telaTruco, d: telaDomino, p: telaPoker }[J.tipo(s.g)](), env = ui.env === s.v;
  m.className = `g-${s.g} n${s.n}`; const [hud, felt, mao] = m.children;
  hud.innerHTML = `<button class="ic" data-do="levantar" aria-label="Sair da mesa"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg></button><div class="pl">${t.hud}</div><button class="ic" data-do="som" aria-label="${P.som ? 'Desligar' : 'Ligar'} o som"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.500" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path d="${P.som ? 'M17 9q2.500 3 0 6' : 'M17 9.500l5 5M22 9.500l-5 5'}"/></svg></button>`;
  felt.innerHTML = t.ct + seq(s.n).map(assento).join('') + (t.msg ? `<div class="msg" role="status">${t.msg}</div>` : '');
  const vez = s.turn >= 0 && s.turn !== eu ? `Vez de ${esc(M.cad[s.turn].n)}` : '';
  mao.innerHTML = `<div class="ac">${env ? 'Enviando sua jogada' : t.ac || vez}</div><div class="hd">${t.hd}</div>`;
  if (foco) [...m.querySelectorAll('[data-do]')].find(e => !e.disabled && e.dataset.do + (e.dataset.i ?? '') === foco)?.focus();
}
addEventListener('resize', () => M && mesa());

/* ---------- mesa com amigos ---------- */
// Quem abre a mesa roda o jogo e publica o estado na sala; os outros publicam só a própria jogada.
let room = null, sala = null, roomOk = null;
const limpa = x => { try { return JSON.parse(JSON.stringify(x), (k, v) => typeof v === 'string' ? v.replace(/[<>&"'`]/g, '').slice(0, 60) : v); } catch { return null; } };
const dlg = h => { if ($('dlg').contains(av)) document.body.append(av); $('dlg').innerHTML = h; if (!$('dlg').open) $('dlg').showModal(); };
const semSala = () => dlg(`<div><h2>${roomOk === null ? 'Conectando' : 'Mesa com amigos indisponível'}</h2><p>${roomOk === null ? 'A ligação com a sala ainda está abrindo. Tente de novo em alguns segundos.' : 'Para jogar em rede, abra esta página com sua conta do Claude, como convidado do dono. Contra os robôs funciona sem conta.'}</p><button class="bt" data-do="fechar">Entendi</button></div>`);
const gente = () => sala ? sala.r.peers().filter(p => p.kind !== 'agent' && p.presence.p).sort((a, b) => (a.presence.p.t - b.presence.p.t) || (a.peer < b.peer ? -1 : 1)) : [];
async function entrar(cod, g, n) {
  if (!room) return semSala();
  let r; try { r = await room.join('mesa-' + cod.toLowerCase()); } catch { return aviso('Não deu para entrar nessa mesa. Confira o código.'); }
  sala = { r, cod, host: !!g, g, n, t: Date.now() };
  await r.presence({ p: { n: P.n, av: P.av, t: sala.t }, h: g ? { g, n } : null, m: null, a: null }).catch(() => {});
  const cai = () => { if (sala?.r === r) { aviso('A conexão com a mesa caiu.'); sala = null; if (M?.pago) return; $('dlg').close(); if (M?.sala) devolve(); } };
  r.onPeers(c => rede(c), cai); espera();
}
function devolve() { if (M && !M.pago) { P.c += M.f; salvar(); aviso('A mesa acabou antes do fim. Sua entrada voltou.'); } fecha(); }
function rede(c) {
  if (!sala) return;
  const dono = sala.host ? null : sala.r.peers().find(p => p.presence.h && !p.sameTab);
  if (sala.host && M?.sala) {
    c.left.forEach(p => { const k = M.cad.findIndex(x => x.peer === p.peer); if (k >= 0 && !M.cad[k].bot) { aviso(M.cad[k].n + ' saiu. Um robô assumiu o lugar.'); M.cad[k].bot = true; M.s.hum[k] = false; toca(); } });
    const k = M.s.turn, p = k >= 0 && M.cad[k].peer && sala.r.peers().find(x => x.peer === M.cad[k].peer), a = p && p.presence.a;
    if (a && a.id === M.id && a.v === M.s.v && J.agir(M.s, k, limpa(a.a))) { bip(380); toca(); }
    return;
  }
  if (!sala.host) {
    if (dono) sala.viu = true;
    if (!dono && sala.viu) { largar(); if (M?.pago) return aviso('Quem abriu a mesa saiu.'); $('dlg').close(); if (M) devolve(); else aviso('Quem abriu a mesa saiu.'); return; }
    const m = dono && limpa(dono.presence.m), me = sala.r.peers().find(p => p.sameTab);
    if (m && m.s && JOGOS[m.s.g] && Array.isArray(m.cad)) {
      const eu = m.cad.findIndex(x => x.peer === me?.peer);
      if (eu >= 0 && (!M || M.id !== m.id) && sala.jafoi !== m.id) {
        sala.jafoi = m.id; const f = Math.min(5000, Math.max(0, m.f | 0)); P.c = Math.max(0, P.c - f); salvar();
        M = { s: m.s, eu, cad: m.cad, f, host: false, sala: sala.r, id: m.id }; return abre();
      }
      if (M && M.id === m.id && m.s.v !== M.s.v) { M.cad = m.cad; M.s = m.s; return toca(); }
      if (M) return;
    }
  }
  if (!M && $('dlg').open) espera();
}
function espera() {
  const l = gente(), dono = sala.host ? sala : limpa(sala.r.peers().find(p => p.presence.h)?.presence.h), n = dono?.n === 4 ? 4 : 2, j = JOGOS[dono?.g];
  dlg(`<div><h2>${sala.host ? 'Chame a turma' : 'Você está na mesa'}</h2><p>${sala.host ? `Mande este código. Quem recebe abre a página e toca em "Entrar com código".` : j ? `${j.nome}. A partida começa quando o dono da mesa der as cartas.` : 'Procurando o dono da mesa. Se demorar, confira o código.'}</p><div class="cod lil">${esc(sala.cod)}</div>
  <ul class="lug">${seq(n).map(i => l[i] ? `<li>${cara(l[i].presence.p.av | 0)}${esc(String(l[i].presence.p.n).slice(0, 14))}${l[i].sameTab ? ' (você)' : ''}</li>` : `<li style="opacity:.7">${cara((i * 2 + 2) % 8)}Cadeira vazia, joga um robô</li>`).join('')}</ul>
  <div class="ac" style="justify-content:start">${sala.host ? '<button class="bt" data-do="dar">Dar as cartas</button><button class="bt b" data-do="copiar">Copiar código</button>' : ''}<button class="bt b" data-do="largar">Sair da mesa</button></div></div>`);
}
function dar() {
  const l = gente().slice(0, sala.n), me = l.findIndex(p => p.sameTab); if (me > 0) l.unshift(l.splice(me, 1)[0]); if (me < 0) return aviso('A sala ainda está conectando.');
  if (!cobrar(100)) return;
  const c = limpa(l.map(p => ({ n: String(p.presence.p.n).slice(0, 14), av: p.presence.p.av | 0, peer: p.peer }))), r = robos(c.map(x => x.av));
  while (c.length < sala.n) c.push(r());
  M = { s: J.novo(sala.g, sala.n, c.map(x => !x.bot)), eu: 0, cad: c, f: 100, host: true, sala: sala.r, id: Math.random().toString(36).slice(2, 9) }; abre();
}
const largar = () => { sala?.r.leave().catch?.(() => {}); sala = null; };

/* ---------- cliques ---------- */
const FAZ = {
  jogar: d => { $('dlg').close(); if (M) fecha(); comecar(d.g, +d.n, +d.f); },
  voltar: () => { const m = le('pdm-mesa'); if (m?.s) { M = m; abre(); } },
  tam: d => { tam = +d.n; salas(d.g); },
  bonus: () => { const o = new Date(); o.setDate(o.getDate() - 1); if (P.bn.d === hoje()) return; const k = P.bn.d === hoje(o) ? Math.min(5, P.bn.k + 1) : 1; P.bn = { d: hoje(), k }; P.c += k * 1000; festa(1); salvar(); aviso(`Bônus recebido: ${fmt(k * 1000)} fichas.`); },
  fiado: () => { if (P.c < 100) { P.c += 1000; salvar(); } },
  missao: d => { const i = +d.i; if (P.ms.r[i] || P.ms.p[i] < MIS[i][1]) return; P.ms.r[i] = 1; P.c += MIS[i][2]; festa(1); salvar(); },
  av: d => { P.av = +d.i; salvar(); $('avs').children[P.av].focus(); },
  acao: d => jogar(JSON.parse(d.a)), carta: d => jogar({ t: 'c', i: +d.i, h: !!ui.vira }), virar: () => { ui.vira = !ui.vira; mesa(); },
  pedra: d => { const { s, eu } = M, o = J.domJogadas(s, eu).filter(m => m.i === +d.i); if (!o.length) return; const L = s.board[0]?.[0], R = s.board[s.board.length - 1]?.[1]; if (o.length > 1 && L !== R) { ui.sel = ui.sel === +d.i ? null : +d.i; mesa(); } else jogar(o[0]); },
  aposta: () => jogar({ t: 'r', v: ui.r }), ponha: d => { ui.r = +d.v; mesa(); },
  som: () => { P.som = P.som ? 0 : 1; salvar(); mesa(); },
  levantar: () => M.pago ? FAZ.sair() : dlg(`<div><h2>Sair da mesa?</h2><p>${M.sala ? 'Um robô termina por você, ou a mesa acaba se foi você quem abriu.' : 'A partida acaba aqui.'} A entrada de ${fmt(M.f)} fichas não volta.</p><div class="ac" style="justify-content:start"><button class="bt b" data-do="fechar">Continuar jogando</button><button class="bt" data-do="sair">Sair</button></div></div>`),
  fechar: () => $('dlg').close(), sair: () => { $('dlg').close(); largar(); if (M) fecha(); },
  abrir: d => { if (!room) return semSala(); const A = 'ABCDEFGHJKMNPQRSTUVWXYZ'; entrar(seq(4).map(() => A[Math.random() * A.length | 0]).join(''), d.g, +d.n); },
  codigo: () => room ? dlg('<form id="fcod"><h2>Entrar com código</h2><label>Código da mesa<input type="text" id="cod" maxlength="4" autocomplete="off" autocapitalize="characters" style="text-transform:uppercase" required></label><div class="ac" style="justify-content:start"><button class="bt">Entrar</button><button type="button" class="bt b" data-do="fechar">Cancelar</button></div></form>') : semSala(),
  copiar: () => navigator.clipboard.writeText(sala.cod).then(() => aviso('Código copiado.'), () => aviso('Não deu para copiar. Anote: ' + sala.cod)),
  dar, denovo: () => { if (P.c < 100) return aviso('Faltam fichas para outra partida.'); $('dlg').close(); M = null; dar(); }, largar: () => { largar(); $('dlg').close(); }
};
document.addEventListener('click', e => { const b = e.target.closest('[data-do]'); if (b && !b.disabled) FAZ[b.dataset.do]?.(b.dataset); });
document.addEventListener('submit', e => { e.preventDefault(); if (e.target.id === 'fcod') { const c = $('cod').value.trim().toUpperCase(); /^[A-Z]{4}$/.test(c) ? entrar(c) : aviso('O código tem quatro letras.'); } });
document.addEventListener('input', e => {
  if (e.target.id === 'ap') { const r = e.target; ui.r = +r.max - r.value < 10 ? +r.max : +r.value; $('apb').textContent = ui.r === +r.max ? 'All-in' : (M.s.cur ? 'Aumentar para ' : 'Apostar ') + fmt(ui.r); }
  if (e.target.id === 'nome') { P.n = e.target.value.trim().slice(0, 14) || 'Visitante'; salvar(); }
});
$('eu').onclick = () => { location.hash = 'perfil'; };
$('dlg').addEventListener('cancel', e => { if (sala && !M) largar(); if (M?.pago) e.preventDefault(); });
addEventListener('hashchange', rota); pinta(); rota();
try { if (sessionStorage.getItem('pdm-aberta')) FAZ.voltar(); } catch {} // a página recarregou no meio da partida

/* ---------- ligações da plataforma (a página funciona sem elas) ---------- */
(async () => {
  const usa = async n => { try { return await window.claude?.use(n) ?? null; } catch { return null; } };
  usa('room').then(r => { room = r; roomOk = !!r; });
  const [db, user] = await Promise.all([usa('db'), usa('user')]); if (!db || !user) return;
  try { euId = await user.id(); } catch {} if (!euId) return;
  try {
    const d = db.doc('data/users/' + euId + '/perfil'), s = await d.get(), v = s.exists && s.data();
    if (v && v.t > P.t) { const n = JSON.parse(v.json); if (n && Number.isFinite(n.c) && !M) { P = Object.assign(P, n); grava('pdm-perfil', P); } }
    nuvem = d;
  } catch {}
  rankDb = db;
  db.collection('ranking').orderBy('w', 'desc').limit(20).onSnapshot(q => { placar = q.docs.map(x => { const v = x.data(); return { id: x.id, n: String(v.n || 'Jogador').slice(0, 14), av: v.av | 0, w: Number(v.w) || 0 }; }); pintaRank(); }, () => {});
  pinta();
})();
}
