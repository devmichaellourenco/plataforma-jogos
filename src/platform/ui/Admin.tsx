import { useEffect, useState } from 'react';
import type { SuspicionReport } from '../accounts/client';
import type { AccountRef } from '../admin/suspicions';
import { useAccount } from './account-context';

const who = (a: AccountRef) => `${a.nickname} (${a.email})`;

/**
 * Painel de suspeitas, só para administradores. Só aponta: nenhuma conta é bloqueada daqui.
 */
export function AdminPanel({ onClose }: { onClose: () => void }) {
  const { api, me } = useAccount();
  const admin = !!me?.admin;
  const [report, setReport] = useState<SuspicionReport | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const error = admin ? failed : 'Caminho desconhecido.';
  useEffect(() => {
    if (!admin) return;
    api.suspicions().then(setReport).catch((err) => setFailed(err instanceof Error ? err.message : 'Erro.'));
  }, [api, admin]);

  return (
    <main className="admin-panel">
      <section className="ticket">
        <h2>Painel de suspeitas</h2>
        {error && <p className="message">{error === 'Caminho desconhecido.' ? 'Este painel é só para administradores.' : error}</p>}
        {!report && !error && <p className="ticket-hint">Carregando...</p>}
        {report && (
          <>
            <p className="mode-note">Desde {new Date(report.since).toLocaleDateString('pt-BR')}. Só aponta; confira as partidas antes de agir.</p>
            <h3>Pares que se encontram demais nas mesas de fichas</h3>
            {report.pairs.length === 0 ? <p className="ticket-hint">Nada.</p> : (
              <ul className="admin-list">{report.pairs.map((p, i) => <li key={i}>{who(p.a)} e {who(p.b)}: <b>{p.tables} mesas</b></li>)}</ul>
            )}
            <h3>Abandono que favorece o mesmo adversário</h3>
            {report.abandons.length === 0 ? <p className="ticket-hint">Nada.</p> : (
              <ul className="admin-list">{report.abandons.map((p, i) => <li key={i}>{who(p.quit)} abandonou e {who(p.won)} venceu: <b>{p.times} vezes</b></li>)}</ul>
            )}
            <h3>Contas do mesmo endereço e navegador</h3>
            {report.devices.length === 0 ? <p className="ticket-hint">Nada.</p> : (
              <ul className="admin-list">{report.devices.map((d, i) => <li key={i}><code>{d.ip}</code>: {d.accounts.map(who).join(', ')}</li>)}</ul>
            )}
          </>
        )}
        <button type="button" className="primary big" onClick={onClose}>Voltar ao salão</button>
      </section>
    </main>
  );
}
