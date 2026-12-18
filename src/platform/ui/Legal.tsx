/**
 * Termos de uso (`?termos`) e "Como funciona" (`?como-funciona`), ao lado da política de
 * privacidade. Texto preliminar, a revisar com um advogado antes de abrir ao público.
 * Os números (fichas, salas, desafios, temporadas) vêm das tabelas da plataforma, para o texto
 * não ficar para trás quando elas mudarem. O que é de um jogo só chega por `PageKit.legal`.
 */
import { CHALLENGES } from '../challenges/challenges';
import { PAUSES } from '../accounts/limits';
import { RATING } from '../rating/elo';
import { SEASON } from '../rating/seasons';
import { ROOMS, STARTER_BALANCE } from '../wallet';
import type { LegalNotes } from './game-ui';

export type LegalDoc = 'privacidade' | 'termos' | 'como-funciona';

export const LEGAL_DOCS: readonly LegalDoc[] = ['como-funciona', 'termos', 'privacidade'];

const DOC_TITLE: Record<LegalDoc, string> = { 'como-funciona': 'Como funciona', termos: 'Termos de uso', privacidade: 'Privacidade' };

/** Qual documento o endereço pede (`?termos`, `?privacidade`, `?como-funciona`). */
export function legalDocFromUrl(search: string): LegalDoc | null {
  const query = new URLSearchParams(search);
  return LEGAL_DOCS.find((d) => query.has(d)) ?? null;
}

const UPDATED = '18/12/2026';

const fichas = (n: number) => `${n.toLocaleString('pt-BR')} fichas`;
const days = (ms: number) => Math.round(ms / 86_400_000);
const PAUSE_TEXT = Object.values(PAUSES).map((ms) => (ms < 86_400_000 * 2 ? `${Math.round(ms / 3_600_000)} horas` : `${days(ms)} dias`)).join(', ');

/** Links entre os documentos, para o rodapé e o fim de cada um. */
export function LegalLinks({ current }: { current?: LegalDoc }) {
  return (
    <nav className="legal-links" aria-label="Sobre o Pé de Mesa">
      {LEGAL_DOCS.filter((d) => d !== current).map((d) => <a key={d} href={`?${d}`}>{DOC_TITLE[d]}</a>)}
    </nav>
  );
}

export function TermsOfUse({ title, games, onClose }: { title: string; games: { title: string; legal?: LegalNotes }[]; onClose: () => void }) {
  const own = games.filter((g) => g.legal?.terms?.length);
  return (
    <main className="privacy-page">
      <article className="ticket">
        <h2>Termos de uso</h2>
        <p className="mode-note">Atualizados em {UPDATED}. Versão preliminar: revise com um advogado antes de abrir ao público.</p>

        <h3>Em poucas palavras</h3>
        <ul>
          <li>O {title} é para diversão, entre maiores de 18 anos.</li>
          <li>As fichas são virtuais: não se compram, não se vendem e não viram dinheiro nem prêmio.</li>
          <li>Jogue limpo: uma conta por pessoa, sem combinar resultado e sem programa que jogue por você.</li>
        </ul>

        <h3>1. O serviço</h3>
        <p>O {title} reúne jogos de mesa e de roça no navegador. Dá para jogar contra robôs sem conta. Com conta, você joga online, junta fichas, entra no ranking e guarda o seu progresso. Ao criar a conta, você aceita estes termos e a <a href="?privacidade">política de privacidade</a>.</p>

        <h3>2. Sua conta</h3>
        <ul>
          <li>É preciso ter 18 anos ou mais.</li>
          <li>Uma conta por pessoa. Você entra com um código mandado ao seu e-mail; cuide do acesso a ele.</li>
          <li>O apelido e o avatar aparecem para os outros. Nada de ofensa, preconceito, palavrão ou nome de outra pessoa.</li>
          <li>Você pode excluir a conta quando quiser, no perfil.</li>
        </ul>

        <h3>3. Fichas</h3>
        <ul>
          <li>Toda conta nova ganha {fichas(STARTER_BALANCE)}. Elas também chegam pelos desafios da semana e pelos prêmios da temporada.</li>
          <li>Fichas não têm valor em dinheiro. Não se compram, não se vendem, não se trocam por prêmio e não passam de uma conta para outra.</li>
          <li>Se um erro do sistema ou uma trapaça mexer no saldo, podemos corrigir o extrato.</li>
        </ul>

        <h3>4. Mesas de fichas</h3>
        <ul>
          <li>Cada sala tem entrada fixa ({ROOMS.map((r) => `${r.title}: ${fichas(r.entryFee)}`).join('; ')}). A entrada só é cobrada quando a mesa forma.</li>
          <li>Quem vence leva a soma das entradas. A casa não fica com nada.</li>
          <li>Quem abandona a partida não volta: um robô joga no lugar até o fim, e a entrada não é devolvida.</li>
          <li>Se a mesa for interrompida por falha nossa, a entrada volta para todos.</li>
        </ul>

        <h3>5. Jogo limpo</h3>
        <p>Não vale: ter mais de uma conta, combinar jogadas ou resultados com outro jogador, entregar a partida para alguém, usar programa ou robô que jogue por você, nem aproveitar falha do sistema. Quando isso acontecer, podemos anular resultados, tirar as fichas ganhas desse jeito, tirar do ranking e suspender ou encerrar a conta.</p>

        {own.map((g) => (
          <section key={g.title}>
            <h3>{g.title}</h3>
            <ul>{g.legal!.terms!.map((t) => <li key={t}>{t}</li>)}</ul>
          </section>
        ))}

        <h3>Jogo responsável</h3>
        <p>No perfil você pode pausar as mesas de fichas por {PAUSE_TEXT}, ou se excluir delas de vez. A pausa não encurta depois de ligada, e a autoexclusão não se desfaz pelo jogo.</p>

        <h3>O que não garantimos</h3>
        <p>O {title} é um projeto pequeno, ainda em teste. Pode sair do ar, mudar ou perder alguma coisa apesar da cópia diária do banco. Não prometemos que vai funcionar sempre, e como nada aqui vale dinheiro, não há o que indenizar por fichas, tostões ou progresso perdidos.</p>

        <h3>Mudanças</h3>
        <p>Quando estes termos mudarem, avisamos no jogo antes de valer. Se não concordar, você pode excluir a conta. Valem as leis do Brasil.</p>

        <LegalLinks current="termos" />
        <button type="button" className="primary big" onClick={onClose}>Voltar</button>
      </article>
    </main>
  );
}

export function HowItWorks({ title, games, onClose }: { title: string; games: { id: string; title: string; tagline?: string }[]; onClose: () => void }) {
  return (
    <main className="privacy-page">
      <article className="ticket">
        <h2>Como funciona o {title}</h2>

        <h3>Os jogos</h3>
        <p>As regras de cada jogo ficam na página dele, embaixo do salão ou no botão de ajuda.</p>
        <ul>{games.map((g) => <li key={g.id}><a href={`?jogo=${encodeURIComponent(g.id)}`}><b>{g.title}</b></a>{g.tagline ? `: ${g.tagline}` : ''}</li>)}</ul>

        <h3>Conta</h3>
        <p>Não tem senha. Você digita o e-mail, recebe um código e entra. Sem conta, dá para jogar contra robôs. Com conta, você joga online, ganha fichas, aparece no ranking e guarda o seu progresso.</p>

        <h3>Três jeitos de jogar uma mesa</h3>
        <ul>
          <li><b>Contra robôs:</b> para treinar, na hora. Não vale fichas.</li>
          <li><b>Mesa com amigos:</b> você cria a mesa e manda o convite. Cadeira que ficar vazia vira robô quando a partida começa. Não vale fichas.</li>
          <li><b>Mesa de fichas:</b> você escolhe a sala e espera na fila até a mesa formar com outras pessoas. Cada sala tem entrada fixa: {ROOMS.map((r) => `${r.title}, ${fichas(r.entryFee)}`).join('; ')}. Quem vence leva todas as entradas.</li>
        </ul>

        <h3>Fichas</h3>
        <p>Toda conta começa com {fichas(STARTER_BALANCE)}. Elas são só do jogo: não se compram e não viram dinheiro. Para ganhar mais, vença mesas de fichas ou cumpra os desafios da semana, que recomeçam toda segunda:</p>
        <ul>{CHALLENGES.map((c) => <li key={c.id}>{c.title}: {fichas(c.reward)}.</li>)}</ul>
        <p>Ficou sem fichas? A mesa com amigos não pede entrada, e o desafio dela também paga fichas.</p>

        <h3>Ranking e temporadas</h3>
        <p>Todo mundo começa com {RATING.start.toLocaleString('pt-BR')} pontos. Eles sobem ou descem conforme a sua colocação nas mesas de fichas e contra quem você jogou. O ranking mostra os {RATING.top} primeiros.</p>
        <p>Cada mês é uma temporada. Na virada, quem jogou pelo menos {SEASON.minGames} mesas concorre: o 1º leva {fichas(SEASON.prizes[0])}, o 2º {fichas(SEASON.prizes[1])} e o 3º {fichas(SEASON.prizes[2])}. Depois os pontos de todos voltam metade do caminho até {RATING.start.toLocaleString('pt-BR')}, para a disputa recomeçar.</p>

        <h3>Sair no meio</h3>
        <p>Se você abandonar uma partida, um robô joga no seu lugar até o fim e você não volta. Na mesa de fichas, a entrada não é devolvida e conta como abandono no seu perfil.</p>

        <h3>Jogo responsável</h3>
        <p>No perfil você pode pausar as mesas de fichas por {PAUSE_TEXT}, ou se excluir delas de vez.</p>

        <LegalLinks current="como-funciona" />
        <button type="button" className="primary big" onClick={onClose}>Voltar</button>
      </article>
    </main>
  );
}
