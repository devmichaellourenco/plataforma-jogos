/**
 * Política de privacidade, aberta por `?privacidade`. Texto preliminar, a revisar antes de
 * abrir ao público. Vale para qualquer jogo: o nome chega por `title`, e o que cada jogo
 * guarda além das mesas chega por `extra` (de `PageKit.legal`).
 */
import type { PrivacyRow } from './game-ui';
import { LegalLinks } from './Legal';

const UPDATED = '18/12/2026';

const DATA: PrivacyRow[] = [
  { what: 'E-mail', why: 'Entrar sem senha (mandamos um código) e avisar de entrada por aparelho novo.', until: 'Enquanto a conta existir.' },
  { what: 'Apelido e avatar', why: 'Aparecer à mesa e no ranking. O e-mail nunca aparece para os outros.', until: 'Enquanto a conta existir.' },
  { what: 'Endereço de internet e navegador', why: 'Limitar pedidos de código, mostrar seus aparelhos conectados e achar contas combinadas nas mesas de fichas.', until: 'Pedidos de código: 24 horas. Entradas: 90 dias. Aparelho: até sair ou ficar 30 dias sem uso.' },
  { what: 'Partidas, extrato, pontos e temporadas', why: 'Jogar online, rever partidas, contar o saldo, o ranking e os desafios.', until: 'Enquanto a conta existir. O extrato fica depois, sem nada que identifique você, para a conta das mesas fechar.' },
  { what: 'Pausa e autoexclusão', why: 'Jogo responsável, definido por você.', until: 'Enquanto a conta existir.' },
  { what: 'Avisos no aparelho (se você ligar)', why: 'Avisar quando tem gente procurando mesa ou quando a roça fica pronta.', until: 'Até você desligar ou o aparelho deixar de aceitar.' },
];

export function PrivacyPolicy({ title, extra = [], onClose }: { title: string; extra?: PrivacyRow[]; onClose: () => void }) {
  return (
    <main className="privacy-page">
      <article className="ticket">
        <h2>Política de privacidade</h2>
        <p className="mode-note">Atualizada em {UPDATED}. Versão preliminar: revise com um advogado antes de abrir ao público.</p>

        <h3>Em poucas palavras</h3>
        <ul>
          <li>Guardamos só o que o {title} precisa para funcionar e ser justo.</li>
          <li>Não vendemos dados, não temos anúncios e não usamos cookies de rastreamento.</li>
          <li>No perfil, na aba Seus dados, você baixa tudo o que guardamos e exclui a conta quando quiser.</li>
        </ul>

        <h3>O que guardamos, para quê e por quanto tempo</h3>
        <div className="privacy-table" role="table" aria-label="Dados guardados">
          {[...DATA, ...extra].map((d) => (
            <div key={d.what} role="row">
              <b role="cell">{d.what}</b>
              <span role="cell">{d.why}</span>
              <small role="cell">{d.until}</small>
            </div>
          ))}
        </div>
        <p>Base na Lei Geral de Proteção de Dados (LGPD): cumprir o contrato de uso do jogo (art. 7º, V) e a segurança do jogo contra fraude (art. 7º, IX). Sem conta, você joga contra robôs e a mesa com amigos, e não guardamos nada seu no servidor além do necessário para a mesa funcionar.</p>

        <h3>O que fica no seu aparelho</h3>
        <p>Um cookie de sessão, que mantém você conectado e que o próprio navegador protege. Preferências como som desligado e o nome de visita ficam só no seu navegador. Nenhum cookie de publicidade ou de terceiros.</p>

        <h3>Com quem os dados passam</h3>
        <ul>
          <li><b>Google Cloud</b>, onde roda o servidor (Estados Unidos).</li>
          <li><b>Resend</b>, que entrega o e-mail com o código (Estados Unidos).</li>
          <li>O serviço de avisos do seu navegador (Google, Apple ou Mozilla), só se você ligar um aviso. Ele recebe o aviso, nunca seu e-mail.</li>
        </ul>
        <p>Por isso os dados saem do Brasil. A LGPD permite (art. 33) com fornecedores que se comprometem a protegê-los; só passa o necessário para cada serviço.</p>

        <h3>Seus direitos</h3>
        <p>Você pode ver e baixar seus dados, corrigir o apelido e o avatar, desligar avisos, desconectar aparelhos e excluir a conta, tudo no perfil. Excluir apaga e-mail, apelido, avatar, aparelhos, entradas, avisos, limites, pontos e o progresso nos jogos (como a roça e a vizinhança); nas partidas guardadas seu nome vira "Conta excluída". Não dá para excluir no meio de uma mesa. Você também pode reclamar à Autoridade Nacional de Proteção de Dados (ANPD).</p>

        <h3>Segurança</h3>
        <p>Conexão sempre cifrada (HTTPS). Sem senha guardada: código e sessão ficam só como impressão de mão única. O extrato não se edita nem se apaga, nem por nós.</p>

        <h3>Idade</h3>
        <p>O Pé de Mesa é para maiores de 18 anos. As fichas são virtuais e não viram dinheiro nem prêmio.</p>

        <h3>Mudanças</h3>
        <p>Quando esta política mudar, avisamos no jogo antes de valer.</p>

        <LegalLinks current="privacidade" />
        <button type="button" className="primary big" onClick={onClose}>Voltar</button>
      </article>
    </main>
  );
}
