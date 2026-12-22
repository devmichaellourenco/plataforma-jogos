/**
 * Tabelas do Sertão Fértil: o que se planta, o que atrapalha a roça e quanto custa cada pedaço de terra.
 * Os números são do jogo, pensados para a partida render tanto para quem passa rápido quanto para quem volta no dia seguinte.
 */

export type CropId = 'coentro' | 'feijao' | 'milho' | 'jerimum' | 'melancia' | 'mandioca' | 'algodao' | 'pimenta' | 'caju' | 'umbu';

export interface Crop {
  id: CropId;
  name: string;
  /** Nível em que a semente aparece na venda. */
  level: number;
  /** Tempo da semente até a colheita, em milissegundos. */
  growMs: number;
  /** Preço da semente, em tostões. */
  seed: number;
  /** Quanto o canteiro dá, sem nenhum problema. */
  yield: number;
  /** Quanto o atravessador paga por unidade. */
  price: number;
  /** Experiência ao colher. */
  xp: number;
  /** Pé que rebrota: colheitas ao todo e o tempo até a próxima depois de colher. */
  regrow?: { harvests: number; ms: number };
}

const MIN = 60_000;
const HOUR = 60 * MIN;

export const CROPS: readonly Crop[] = [
  // Coentro: rápido para quem está jogando agora, mas rende menos por hora que os outros (30 tostões e 15 XP por hora).
  { id: 'coentro', name: 'Coentro', level: 1, growMs: 4 * MIN, seed: 6, yield: 4, price: 2, xp: 1 },
  { id: 'feijao', name: 'Feijão-de-corda', level: 1, growMs: 10 * MIN, seed: 10, yield: 5, price: 4, xp: 4 },
  { id: 'milho', name: 'Milho', level: 2, growMs: 30 * MIN, seed: 20, yield: 6, price: 7, xp: 8 },
  { id: 'jerimum', name: 'Jerimum', level: 3, growMs: 1 * HOUR, seed: 35, yield: 6, price: 12, xp: 12 },
  { id: 'melancia', name: 'Melancia', level: 4, growMs: 2 * HOUR, seed: 60, yield: 5, price: 22, xp: 18 },
  { id: 'mandioca', name: 'Mandioca', level: 5, growMs: 4 * HOUR, seed: 80, yield: 8, price: 18, xp: 25 },
  { id: 'algodao', name: 'Algodão', level: 6, growMs: 6 * HOUR, seed: 110, yield: 8, price: 24, xp: 32 },
  { id: 'pimenta', name: 'Pimenta', level: 7, growMs: 8 * HOUR, seed: 130, yield: 10, price: 23, xp: 40 },
  { id: 'caju', name: 'Caju', level: 8, growMs: 12 * HOUR, seed: 170, yield: 8, price: 38, xp: 52, regrow: { harvests: 3, ms: 6 * HOUR } },
  { id: 'umbu', name: 'Umbu', level: 9, growMs: 24 * HOUR, seed: 220, yield: 10, price: 45, xp: 80, regrow: { harvests: 3, ms: 12 * HOUR } },
];

export const CROP: Readonly<Record<CropId, Crop>> = Object.fromEntries(CROPS.map((c) => [c.id, c])) as Record<CropId, Crop>;

export const isCrop = (id: unknown): id is CropId => typeof id === 'string' && Object.hasOwn(CROP, id);

/**
 * Terra de cada canteiro: começa comum e melhora (para sempre) com tostões ou joias.
 * Vale para os próximos plantios: cresce mais rápido e dá unidades a mais.
 */
export const SOILS: readonly { name: string; about: string; price: number; level: number; speed: number; extra: number; color: string }[] = [
  { name: 'Terra comum', about: 'A terra do sertão, do jeito que veio.', price: 0, level: 1, speed: 0, extra: 0, color: '#8d4720' },
  { name: 'Terra adubada', about: 'Esterco curtido e palha: 10% mais rápido e +1 em cada colheita.', price: 400, level: 4, speed: 0.1, extra: 1, color: '#6b3519' },
  { name: 'Terra de massapê', about: 'A terra escura e fértil: 20% mais rápido e +2 em cada colheita.', price: 1500, level: 9, speed: 0.2, extra: 2, color: '#47261a' },
];

/** O que aparece no canteiro enquanto a planta cresce. Cada um sem cuidar tira um quarto da colheita. */
export type ProblemKind = 'mato' | 'praga' | 'seca';

export const PROBLEMS: Readonly<Record<ProblemKind, { name: string; fix: string }>> = {
  mato: { name: 'Mato', fix: 'Capinar' },
  praga: { name: 'Lagarta', fix: 'Catar' },
  seca: { name: 'Terra seca', fix: 'Regar' },
};

export const PROBLEM_KINDS = Object.keys(PROBLEMS) as ProblemKind[];

export const isProblem = (id: unknown): id is ProblemKind => typeof id === 'string' && Object.hasOwn(PROBLEMS, id);

/** Quanto cada problema sem cuidar tira da colheita. */
export const PROBLEM_LOSS = 0.25;

/** Tostões e canteiros de quem chega. */
export const START_COINS = 200;
export const START_PLOTS = 6;

/** Canteiros à venda, na ordem: preço e nível mínimo. */
export const PLOT_PRICES: readonly { price: number; level: number }[] = [
  { price: 300, level: 2 }, { price: 400, level: 3 }, { price: 550, level: 4 }, { price: 700, level: 5 },
  { price: 900, level: 6 }, { price: 1100, level: 7 }, { price: 1400, level: 8 }, { price: 1700, level: 9 },
  { price: 2000, level: 10 }, { price: 2500, level: 11 }, { price: 3000, level: 12 }, { price: 3600, level: 13 },
];

export const MAX_PLOTS = START_PLOTS + PLOT_PRICES.length;

/**
 * Roçado: um segundo terreno, longe da casa, com canteiros próprios. Abre com a horta cheia,
 * a partir do nível pedido, de uma vez. Os canteiros dele vêm depois dos da horta na lista.
 */
export const ROCADO = { level: 14, price: 8000, plots: 12 };
export const ALL_PLOTS = MAX_PLOTS + ROCADO.plots;

/** Vizinhança: ajuda que rende por dia, beliscadas por dia e quanto de um canteiro os vizinhos podem levar. */
export const NEIGHBORS = {
  helpsPerDay: 20,
  helpXp: 2,
  helpCoins: 2,
  pinchesPerDay: 15,
  /** Parte da colheita que os vizinhos podem levar ao todo. */
  pinchShare: 0.3,
};

/**
 * Presentes entre vizinhos fixos: um pouco da colheita de quem manda, uma vez por dia para cada vizinho.
 * Sai do celeiro de quem manda, então não cria colheita do nada.
 */
export const NEIGHBOR_GIFTS = {
  /** Unidades de uma colheita em cada presente. */
  amount: 3,
  /** Presentes que uma roça manda por dia (um por vizinho). */
  perDay: 5,
  /** Presentes esperando para abrir, no máximo. */
  inbox: 20,
};

/**
 * Colheita caprichada: um pouco de sorte em cada colheita (sorteio da própria roça, nada pago).
 * - Farta: às vezes o canteiro dá o dobro.
 * - Rara: às vezes sai uma versão rara da colheita, que vira figurinha do álbum e dá unidades a mais.
 * - Sequência: colher um canteiro atrás do outro (até `comboMs` entre eles) soma experiência.
 */
export const LUCK = {
  bountyChance: 0.12,
  rareChance: 0.04,
  /** Unidades a mais de uma colheita rara. */
  rareExtra: 3,
  rareXp: 10,
  comboMs: 12_000,
  /** A cada `comboStep` canteiros seguidos, +1 de experiência por canteiro, até `comboMaxXp`. */
  comboStep: 3,
  comboMaxXp: 3,
};

/** Versão rara de cada colheita: as figurinhas do álbum. */
export const RARES: Record<CropId, string> = {
  coentro: 'Coentro cheiroso',
  feijao: 'Feijão rajado',
  milho: 'Milho dourado',
  jerimum: 'Jerimum gigante',
  melancia: 'Melancia coração',
  mandioca: 'Mandioca-rainha',
  algodao: 'Algodão colorido',
  pimenta: 'Pimenta arco-íris',
  caju: 'Caju dourado',
  umbu: 'Umbu gigante',
};

/** Prêmios do álbum: ao juntar `at` figurinhas diferentes. */
export const ALBUM_PRIZES: readonly { at: number; coins: number; adubo: number }[] = [
  { at: 2, coins: 150, adubo: 1 },
  { at: 4, coins: 400, adubo: 2 },
  { at: 7, coins: 1200, adubo: 3 },
  { at: 10, coins: 4000, adubo: 6 },
];

/** Experiência para chegar ao nível n: 25 × n × (n − 1). */
export const xpForLevel = (level: number) => 25 * level * (level - 1);

export function levelOf(xp: number): number {
  let level = 1;
  while (xpForLevel(level + 1) <= xp) level++;
  return level;
}

/**
 * Câmbio do armazém entre tostões e fichas da conta (as duas moedas são virtuais).
 * O tostão vale menos que a ficha, porque a roça rende cada vez mais. Ir e voltar sempre perde metade,
 * e há limite por dia nos dois sentidos: a roça não vira fábrica de fichas, nem as fichas pulam a roça.
 * Taxas e limites ficam só aqui: para ajustar a economia, mude esta tabela.
 */
export const EXCHANGE = {
  /**
   * Sentidos abertos. O câmbio está fechado nos dois sentidos por enquanto (decisão do Michael, 17/12/2026):
   * tostões → fichas levaria valor da roça às mesas. Com os dois fechados, a tela esconde o armazém de câmbio.
   * Para reabrir, mude só estas chaves.
   */
  coinsToChipsOpen: false,
  chipsToCoinsOpen: false,
  /** Tostões que viram 1 ficha. */
  coinsPerChip: 10,
  /** Tostões que 1 ficha rende. */
  coinsFromChip: 5,
  /** Tostões que podem virar fichas por dia. */
  coinsPerDay: 5000,
  /** Fichas que podem virar tostões por dia. */
  chipsPerDay: 1000,
};

/**
 * Casas, uma depois da outra: a roça começa na casa de taipa e pode chegar à sede da fazenda.
 * Cada casa dá experiência a mais na colheita (`xpBonus`) e mais ajudas que rendem por dia (`extraHelps`).
 * Vale só a casa atual (os bônus não somam entre casas).
 */
export const HOUSES: readonly { name: string; price: number; level: number; xpBonus: number; extraHelps: number }[] = [
  { name: 'Casa de taipa', price: 0, level: 1, xpBonus: 0, extraHelps: 0 },
  { name: 'Casa de tijolo', price: 600, level: 3, xpBonus: 0.05, extraHelps: 2 },
  { name: 'Casa com alpendre', price: 2500, level: 6, xpBonus: 0.1, extraHelps: 4 },
  { name: 'Casarão', price: 7000, level: 9, xpBonus: 0.15, extraHelps: 6 },
  { name: 'Sede da fazenda', price: 15000, level: 12, xpBonus: 0.2, extraHelps: 10 },
];

export type ImprovementId = 'cisterna' | 'jardim' | 'curral' | 'pomar' | 'catavento' | 'acude' | 'farinha';

/**
 * Melhorias da terra: cada uma se compra uma vez, aparece no cenário e ajuda a roça (`perk`, o texto da loja).
 * Os números das ajudas ficam em PERKS, logo abaixo.
 */
export const IMPROVEMENTS: readonly { id: ImprovementId; name: string; about: string; perk: string; price: number; level: number }[] = [
  { id: 'cisterna', name: 'Cisterna', about: 'Guarda a água da chuva ao lado da casa.', perk: 'Terra seca aparece metade das vezes.', price: 250, level: 2 },
  { id: 'jardim', name: 'Jardim de flores', about: 'Flores de cores fortes na frente da casa.', perk: 'Cuidar de um canteiro dá +1 XP a mais.', price: 400, level: 3 },
  { id: 'curral', name: 'Curral de bodes', about: 'Bodes e cabras soltos no cercado.', perk: 'O esterco aumenta a colheita em 10%.', price: 1200, level: 4 },
  { id: 'pomar', name: 'Pomar', about: 'Cajueiros e mangueiras dando sombra.', perk: 'Dá 2 cajus por dia para colher.', price: 2000, level: 6 },
  { id: 'catavento', name: 'Cata-vento', about: 'Puxa água do poço com o vento.', perk: 'As plantas crescem 10% mais rápido.', price: 3500, level: 7 },
  { id: 'acude', name: 'Açude', about: 'Água o ano todo, com patos e garças.', perk: 'Acaba com a terra seca.', price: 6000, level: 9 },
  { id: 'farinha', name: 'Casa de farinha', about: 'Onde a mandioca vira farinha.', perk: 'A mandioca vende 50% mais caro.', price: 10000, level: 11 },
];

/**
 * Números das ajudas das melhorias. Somadas, rendem uns 25% a mais de tostões no fim do jogo;
 * o câmbio e os limites dele não mudam. Para ajustar a economia, mude só aqui e em HOUSES.
 */
export const PERKS = {
  /** Cisterna: chance de a terra seca sorteada não aparecer. */
  cisternaSkipDry: 0.5,
  /** Jardim: XP a mais por cuidado. */
  jardimTendXp: 1,
  /** Curral: colheita a mais (arredonda para cima). */
  curralYield: 0.1,
  /** Pomar: o que dá por dia. */
  pomarCrop: 'caju' as CropId,
  pomarAmount: 2,
  /** Cata-vento: quanto encurta o crescimento. */
  cataventoGrowth: 0.1,
  /** Casa de farinha: quanto a mandioca vende a mais. */
  farinhaMandioca: 0.5,
};

export const isImprovement = (id: unknown): id is ImprovementId => typeof id === 'string' && IMPROVEMENTS.some((x) => x.id === id);

/**
 * Pedidos do dia, presente diário e itens que aceleram. Tudo se consegue com tostões (e tempo);
 * as joias só encurtam o caminho. Para ajustar a economia, mude só aqui.
 */
export const DAILY = {
  /** Pedidos por dia, e quanto pagam a mais que o celeiro (em tostões e em XP). */
  orders: 3,
  orderCoins: 1.4,
  orderXp: 1.5,
  /** Presente do dia: tostões = giftCoins × nível × dias seguidos (até giftMaxStreak). */
  giftCoins: 8,
  giftMaxStreak: 7,
  /** A cada 7 dias seguidos, o presente traz adubos a mais (joias só se compram). */
  giftBonusEvery: 7,
  giftBonusAdubo: 2,
};

export type ItemId = 'adubo' | 'ajudante';

/**
 * Itens. `coins` é o preço em tostões (cresce com o nível) e `perDay` o limite por dia pagando com tostões.
 * Com joias não há limite por dia. Nenhum item se vende: só se usa.
 */
export const ITEMS: Readonly<Record<ItemId, { name: string; about: string; coins: (level: number) => number; perDay: number; gems: number }>> = {
  adubo: { name: 'Adubo', about: 'Corta pela metade o tempo que falta para um canteiro.', coins: (level) => 20 + 10 * level, perDay: 5, gems: 1 },
  ajudante: { name: 'Ajudante por um dia', about: 'Cuida sozinho do mato, da lagarta e da terra seca por 24 horas.', coins: (level) => 150 * level, perDay: 1, gems: 3 },
};

export const isItem = (id: unknown): id is ItemId => typeof id === 'string' && Object.hasOwn(ITEMS, id);

/**
 * Joias: a única moeda que se compra com dinheiro (por enquanto a compra é simulada, sem cobrança).
 * Só valem na roça: não viram tostões nem fichas, não entram no câmbio, não passam para outra conta,
 * e nada pago com elas se revende. Tudo o que elas dão também se consegue sem elas, com mais tempo.
 * Preços e pacotes ficam só aqui.
 */
export const GEMS = {
  /** Canteiro, casa ou melhoria pagos em joias: 1 joia para cada tantos tostões do preço (arredonda para cima). */
  coinsPerGem: 100,
  /** "Pronto na hora": joias por hora que falta (arredonda para cima, no mínimo 1). */
  ripenPerHour: 1,
  /** Pacotes da loja. O preço em reais é só exemplo enquanto a compra é simulada. */
  packs: [
    { id: 'saquinho', name: 'Saquinho', gems: 50, price: 'R$ 4,90' },
    { id: 'bornal', name: 'Bornal', gems: 120, price: 'R$ 9,90' },
    { id: 'bau', name: 'Baú', gems: 300, price: 'R$ 19,90' },
    { id: 'tesouro', name: 'Arca do sertão', gems: 700, price: 'R$ 39,90' },
  ] as const,
  /** Compras simuladas por conta por dia. */
  mockPerDay: 5,
};

export type GemPackId = (typeof GEMS.packs)[number]['id'];
export const gemPack = (id: unknown) => GEMS.packs.find((p) => p.id === id) ?? null;
/** Preço em joias de algo que custa `coins` tostões. */
export const gemsFor = (coins: number) => Math.max(1, Math.ceil(coins / GEMS.coinsPerGem));
/** Joias para deixar pronto na hora um canteiro que ainda leva `ms`. */
export const ripenGems = (ms: number) => Math.max(1, Math.ceil(ms / 3_600_000) * GEMS.ripenPerHour);

export type ProductId = 'ovo' | 'leite' | 'farinha';

/**
 * Produção da fazenda. As galinhas (todo mundo tem) botam ovos e os bodes do curral dão leite sozinhos,
 * um de cada vez, até encher (`cap`): é só voltar e recolher. A casa de farinha transforma mandioca em farinha,
 * uma fornada por vez numa fila; as joias só adiantam a fila. Nada daqui se compra: tudo sai da roça.
 */
export const PRODUCTS: Readonly<Record<ProductId, { name: string; plural: string; price: number; xp: number }>> = {
  ovo: { name: 'Ovo', plural: 'Ovos', price: 6, xp: 1 },
  leite: { name: 'Leite de cabra', plural: 'Leite de cabra', price: 15, xp: 2 },
  farinha: { name: 'Saco de farinha', plural: 'Sacos de farinha', price: 100, xp: 10 },
};

export const PRODUCT_IDS = Object.keys(PRODUCTS) as ProductId[];
export const isProduct = (id: unknown): id is ProductId => typeof id === 'string' && Object.hasOwn(PRODUCTS, id);

/** Bichos: de quanto em quanto tempo dão um e quantos juntam antes de parar. `needs`: a melhoria que traz o bicho. */
export const ANIMALS: Readonly<Record<'ovo' | 'leite', { who: string; everyMs: number; cap: number; needs: ImprovementId | null }>> = {
  ovo: { who: 'Galinhas', everyMs: 1 * HOUR, cap: 6, needs: null },
  leite: { who: 'Cabras do curral', everyMs: 2 * HOUR, cap: 4, needs: 'curral' },
};

export type AnimalProduct = keyof typeof ANIMALS;
export const isAnimalProduct = (id: unknown): id is AnimalProduct => typeof id === 'string' && Object.hasOwn(ANIMALS, id);

/** Casa de farinha: quanta mandioca vira um saco, quanto leva cada fornada e quantas cabem na fila. */
export const MILL = { mandioca: 3, makeMs: 2 * HOUR, slots: 3 };

export type GoalId = 'colheita' | 'cuidado' | 'vendas' | 'pedidos' | 'vizinho' | 'producao';

/**
 * Metas e medalhas: cada meta tem três medalhas (bronze, prata, ouro). Ao chegar no número, a medalha
 * fica pronta para pegar e dá a recompensa daquele degrau. Os vizinhos veem as medalhas na visita.
 */
export const GOALS: readonly { id: GoalId; name: string; about: string; steps: readonly [number, number, number] }[] = [
  { id: 'colheita', name: 'Mão na terra', about: 'canteiros colhidos', steps: [10, 100, 500] },
  { id: 'cuidado', name: 'Cuidador', about: 'cuidados na sua roça', steps: [20, 150, 600] },
  { id: 'vendas', name: 'Bom de feira', about: 'tostões ganhos vendendo', steps: [500, 5000, 30000] },
  { id: 'pedidos', name: 'Freguesia fiel', about: 'pedidos entregues', steps: [3, 25, 100] },
  { id: 'vizinho', name: 'Bom vizinho', about: 'ajudas na vizinhança', steps: [10, 80, 300] },
  { id: 'producao', name: 'Produtor', about: 'ovos, leite e farinha recolhidos', steps: [10, 100, 500] },
];

/** Nome e recompensa de cada medalha, do bronze ao ouro. */
export const MEDALS: readonly { name: string; coins: number; adubo: number }[] = [
  { name: 'Bronze', coins: 60, adubo: 1 },
  { name: 'Prata', coins: 400, adubo: 2 },
  { name: 'Ouro', coins: 1500, adubo: 4 },
];

export const isGoal = (id: unknown): id is GoalId => typeof id === 'string' && GOALS.some((g) => g.id === id);

/**
 * Ranking da vizinhança: pontos somados na semana (vira na segunda-feira, hora de Brasília).
 * Colher um canteiro vale `harvest`; cuidar de um problema na roça de um vizinho vale `help`.
 * Não dá prêmio: é só para os vizinhos se compararem.
 */
export const WEEK_POINTS = { harvest: 1, help: 2 } as const;

/**
 * Enfeites da roça. O jogador compra (tostões, ou joias pelo câmbio de sempre) e escolhe em qual dos
 * `DECOR_SPOTS` lugares da cena cada um fica. Enfeite é só enfeite: não muda colheita, tempo nem preço.
 * `price: null` é prêmio de festa: não se compra. Cada roça tem no máximo um de cada.
 */
export type DecorId = 'banco' | 'vasos' | 'carrinho' | 'espantalho' | 'poste' | 'fogueira' | 'estrela';
export const DECOR: Record<DecorId, { name: string; about: string; price: number | null; level: number }> = {
  banco: { name: 'Banco de praça', about: 'Para sentar e ver a roça crescer.', price: 300, level: 2 },
  vasos: { name: 'Vasos de flor', about: 'Três vasos de barro com flores.', price: 500, level: 3 },
  carrinho: { name: 'Carrinho de flores', about: 'Carrinho de mão cheio de flores.', price: 1200, level: 5 },
  espantalho: { name: 'Espantalho', about: 'De chapéu de palha e camisa de chita.', price: 2000, level: 7 },
  poste: { name: 'Poste de lampião', about: 'Acende quando a noite chega.', price: 3500, level: 9 },
  fogueira: { name: 'Fogueira de São João', about: 'Prêmio da Festa de São João.', price: null, level: 1 },
  estrela: { name: 'Estrela de Reis', about: 'Prêmio da Festa de Reis.', price: null, level: 1 },
};
export const DECOR_IDS = Object.keys(DECOR) as DecorId[];
export const isDecor = (v: unknown): v is DecorId => typeof v === 'string' && Object.hasOwn(DECOR, v);
/** Lugares da cena onde cabe um enfeite. */
export const DECOR_SPOTS = 6;

/**
 * Festas do calendário. Cada uma vale de `from` a `to` ([mês, dia], os dois dias inclusive, hora de Brasília)
 * e pede três entregas do celeiro, uma depois da outra. Cada entrega paga tostões e experiência; a última
 * dá também o enfeite da festa. Sorteio nenhum, e nada aqui vira ficha.
 */
export type FestaId = 'saojoao' | 'reis';
export interface Festa {
  id: FestaId;
  name: string;
  about: string;
  from: readonly [number, number];
  to: readonly [number, number];
  steps: readonly { crop: CropId; amount: number; coins: number; xp: number }[];
  prize: DecorId;
}
export const FESTAS: readonly Festa[] = [
  {
    id: 'saojoao', name: 'Festa de São João', about: 'Milho, jerimum e mandioca para o arraial da vizinhança.', from: [6, 10], to: [6, 30],
    steps: [{ crop: 'milho', amount: 20, coins: 250, xp: 40 }, { crop: 'jerimum', amount: 16, coins: 450, xp: 70 }, { crop: 'mandioca', amount: 16, coins: 800, xp: 120 }],
    prize: 'fogueira',
  },
  {
    id: 'reis', name: 'Festa de Reis', about: 'A mesa do reisado: feijão, jerimum e melancia para os brincantes.', from: [12, 20], to: [1, 6],
    steps: [{ crop: 'feijao', amount: 20, coins: 200, xp: 30 }, { crop: 'jerimum', amount: 16, coins: 450, xp: 70 }, { crop: 'melancia', amount: 14, coins: 800, xp: 120 }],
    prize: 'estrela',
  },
];
