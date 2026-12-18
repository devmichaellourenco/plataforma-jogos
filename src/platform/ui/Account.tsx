import { useEffect, useState, type FormEvent } from 'react';
import { BADGES } from '../accounts/badges';
import { seasonName } from '../rating/seasons';
import { PlayerAvatar, useAvatars } from './Avatar';
import { BadgeIcon } from './Pieces';
import { ApiError, type AccountLimits, type DeviceInfo, type MatchSummary, type PauseKind } from '../accounts/client';
import { ERASE_CONFIRM } from '../accounts/privacy';
import { findRoom } from '../wallet';
import { LOGIN, NICKNAME_MAX } from '../accounts/rules';
import { useAccount } from './account-context';
import { play } from './sound';

const message = (err: unknown) => (err instanceof Error ? err.message : 'Algo deu errado. Tente de novo.');

/**
 * Entrar na conta: e-mail, depois o código de 6 números que chegou por e-mail.
 * Entrar e criar conta são o mesmo passo.
 */
export function LoginModal({ onClose, reason }: { onClose: () => void; reason?: string }) {
  const { api, signedIn } = useAccount();
  const [email, setEmail] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** Quando dá para pedir outro código. */
  const [resendAt, setResendAt] = useState(0);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (step !== 'code') return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [step]);

  async function sendCode(e?: FormEvent) {
    e?.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.requestCode(email);
      play('tap');
      setStep('code');
      setCode('');
      setNow(Date.now());
      setResendAt(Date.now() + LOGIN.resendGapMs);
    } catch (err) {
      setError(message(err));
      if (err instanceof ApiError && err.retryInMs) setResendAt(Date.now() + err.retryInMs);
    } finally {
      setBusy(false);
    }
  }

  async function verify(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      signedIn(await api.verify(email, code));
      play('chip');
      onClose();
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }

  const wait = Math.max(0, Math.ceil((resendAt - now) / 1000));

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="login-title">
      <div className="modal login-modal">
        <h2 id="login-title">{step === 'email' ? 'Entrar no Pé de Mesa' : 'Confira seu e-mail'}</h2>
        {step === 'email' ? (
          <form onSubmit={sendCode}>
            <p className="login-lead">
              {reason ?? 'Sem senha: mandamos um código para o seu e-mail.'} Conta nova ganha 10.000 fichas.
            </p>
            <label>
              Seu e-mail
              <input type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)}
                placeholder="voce@exemplo.com" required autoFocus />
            </label>
            {error && <p className="message">{error}</p>}
            <button type="submit" className="primary big" disabled={busy || !email.includes('@')}>
              {busy ? 'Mandando...' : 'Mandar código'}
            </button>
            <p className="login-privacy">
              Ao entrar, você aceita os <a href="?termos" target="_blank" rel="noopener">termos de uso</a> e a <a href="?privacidade" target="_blank" rel="noopener">política de privacidade</a>.
            </p>
          </form>
        ) : (
          <form onSubmit={verify}>
            <p className="login-lead">
              Mandamos um código de {LOGIN.codeDigits} números para <b>{email}</b>. Ele vale por {LOGIN.codeTtlMs / 60_000} minutos.
            </p>
            <label>
              Código
              <input className="code-input" inputMode="numeric" autoComplete="one-time-code" value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, LOGIN.codeDigits))}
                placeholder={'0'.repeat(LOGIN.codeDigits)} aria-label="Código do e-mail" autoFocus />
            </label>
            {error && <p className="message">{error}</p>}
            <button type="submit" className="primary big" disabled={busy || code.length !== LOGIN.codeDigits}>
              {busy ? 'Entrando...' : 'Entrar'}
            </button>
            <div className="login-links">
              <button type="button" className="link" disabled={wait > 0 || busy} onClick={() => sendCode()}>
                {wait > 0 ? `Mandar outro código em ${wait} s` : 'Mandar outro código'}
              </button>
              <button type="button" className="link" onClick={() => { setStep('email'); setError(null); }}>
                Trocar e-mail
              </button>
            </div>
          </form>
        )}
        <button type="button" className="link" onClick={onClose}>
          Agora não
        </button>
      </div>
    </div>
  );
}

type ProfileTab = 'perfil' | 'partidas' | 'aparelhos' | 'limites' | 'dados';

const TABS: { id: ProfileTab; label: string }[] = [
  { id: 'perfil', label: 'Perfil' },
  { id: 'partidas', label: 'Partidas' },
  { id: 'aparelhos', label: 'Aparelhos' },
  { id: 'limites', label: 'Jogo responsável' },
  { id: 'dados', label: 'Seus dados' },
];

const dateTime = (at: number | string) =>
  new Date(at).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

/** Perfil: apelido, estatísticas, pontos, partidas para rever, aparelhos e limites. */
export function ProfilePanel({ onClose, onWallet, onReplay, onPrivacy, onTerms, gameTitle = () => '' }: {
  onClose: () => void;
  /** Nome do jogo pelo id, para a lista de partidas. */
  gameTitle?: (gameId: string) => string;
  onWallet: () => void;
  onReplay: (matchId: string) => void;
  onPrivacy: () => void;
  onTerms: () => void;
}) {
  const { me } = useAccount();
  const [tab, setTab] = useState<ProfileTab>('perfil');
  if (!me) return null;
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="profile-title">
      <div className="modal profile-panel">
        <h2 id="profile-title" className="profile-title"><PlayerAvatar id={me.account.avatar} size={44} /> {me.account.nickname}</h2>
        <div className="profile-tabs" role="tablist">
          {TABS.map((t) => (
            <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={tab === t.id ? 'on' : ''} onClick={() => { play('tap'); setTab(t.id); }}>
              {t.label}
            </button>
          ))}
        </div>
        {tab === 'perfil' && <ProfileTabMain onClose={onClose} onWallet={onWallet} />}
        {tab === 'partidas' && <MatchesTab onReplay={onReplay} gameTitle={gameTitle} />}
        {tab === 'aparelhos' && <DevicesTab onClose={onClose} />}
        {tab === 'limites' && <LimitsTab />}
        {tab === 'dados' && <DataTab onClose={onClose} onPrivacy={onPrivacy} onTerms={onTerms} />}
        <button type="button" className="link" onClick={onClose}>
          Fechar
        </button>
      </div>
    </div>
  );
}

function ProfileTabMain({ onClose, onWallet }: { onClose: () => void; onWallet: () => void }) {
  const { api, me, signedIn, logout } = useAccount();
  const [nickname, setNickname] = useState(me?.account.nickname ?? '');
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const avatars = useAvatars();
  if (!me) return null;
  const { stats, rating } = me;
  const earned = BADGES.filter((b) => me.badges.includes(b.id));
  const missing = BADGES.filter((b) => !me.badges.includes(b.id));

  async function pick(avatar: string) {
    play('tap');
    try {
      signedIn(await api.setAvatar(avatar));
    } catch (err) {
      setNote({ ok: false, text: message(err) });
    }
  }
  const rate = stats.played ? Math.round((stats.won / stats.played) * 100) : 0;

  async function rename(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const next = await api.rename(nickname);
      signedIn(next);
      setNickname(next.account.nickname);
      setNote({ ok: true, text: 'Apelido salvo.' });
    } catch (err) {
      setNote({ ok: false, text: message(err) });
    } finally {
      setBusy(false);
    }
  }

  async function leave(everywhere: boolean) {
    play('tap');
    await logout(everywhere);
    onClose();
  }

  return (
    <>
      <p className="profile-email">{me.account.email} · desde {new Date(me.account.createdAt).toLocaleDateString('pt-BR')}</p>
      <dl className="profile-stats">
        <div><dt>Partidas</dt><dd data-testid="stat-played">{stats.played}</dd></div>
        <div><dt>Vitórias</dt><dd data-testid="stat-won">{stats.won}</dd></div>
        <div><dt>Aproveitamento</dt><dd>{rate}%</dd></div>
        <div><dt>Abandonos</dt><dd>{stats.abandoned}</dd></div>
        <div><dt>Pontos</dt><dd>{rating.rating.toLocaleString('pt-BR')}</dd></div>
        <div><dt>Ranking</dt><dd>{rating.position ? `${rating.position}º` : '—'}</dd></div>
      </dl>
      <p className="profile-hint">Contam as partidas online: com amigos e nas mesas de fichas. Pontos e ranking, só as mesas de fichas.</p>
      <form className="profile-name" onSubmit={rename}>
        <label>
          Apelido à mesa
          <input value={nickname} onChange={(e) => { setNickname(e.target.value); setNote(null); }} maxLength={NICKNAME_MAX} />
        </label>
        <button type="submit" disabled={busy || nickname.trim() === me.account.nickname}>Salvar</button>
      </form>
      {note && <p className={note.ok ? 'message ok' : 'message'}>{note.text}</p>}
      {avatars.length > 0 && (
        <fieldset className="avatar-picker">
          <legend>Seu avatar à mesa</legend>
          <div role="radiogroup" aria-label="Avatar">
            {avatars.map((id) => (
              <button key={id} type="button" role="radio" aria-checked={me.account.avatar === id} aria-label={id}
                className={me.account.avatar === id ? 'on' : ''} data-testid={`avatar-${id}`} onClick={() => pick(id)}>
                <PlayerAvatar id={id} size={46} />
              </button>
            ))}
          </div>
        </fieldset>
      )}
      <section className="badge-case" aria-label="Insígnias">
        <h3>Insígnias <small>{earned.length} de {BADGES.length}</small></h3>
        <ul>
          {earned.map((b) => (
            <li key={b.id} data-testid={`badge-${b.id}`}><BadgeIcon id={b.id} size={30} /><div><b>{b.title}</b><small>{b.text}</small></div></li>
          ))}
          {missing.map((b) => (
            <li key={b.id} className="locked"><BadgeIcon id={b.id} size={30} /><div><b>{b.title}</b><small>{b.text}</small></div></li>
          ))}
        </ul>
      </section>
      {me.seasons.length > 0 && (
        <section className="season-history" aria-label="Temporadas">
          <h3>Temporadas</h3>
          <ul>
            {me.seasons.map((s) => (
              <li key={s.season}>
                <b>{seasonName(s.season)}</b>
                <small>{s.games} {s.games === 1 ? 'mesa' : 'mesas'} · {s.rating.toLocaleString('pt-BR')} pontos</small>
                <span>{s.place ? `${s.place}º` : 'sem colocação'}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="row">
        <button type="button" onClick={onWallet}>Fichas e extrato</button>
        <button type="button" onClick={() => leave(false)}>Sair</button>
      </div>
      {me.admin && (
        <a className="link" href="?painel">Painel de suspeitas</a>
      )}
    </>
  );
}

const RESULT_TEXT = { won: 'Venceu', lost: 'Perdeu', abandoned: 'Abandonou' } as const;

/** Últimas partidas online, com "Rever". */
function MatchesTab({ onReplay, gameTitle }: { onReplay: (matchId: string) => void; gameTitle: (gameId: string) => string }) {
  const { api } = useAccount();
  const [matches, setMatches] = useState<MatchSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api.matches().then(setMatches).catch((err) => setError(message(err)));
  }, [api]);
  if (error) return <p className="message">{error}</p>;
  if (!matches) return <p className="profile-hint">Carregando...</p>;
  if (!matches.length) return <p className="profile-hint">Nenhuma partida online ainda. Elas aparecem aqui para você rever turno a turno.</p>;
  return (
    <ul className="match-list">
      {matches.map((m) => {
        const mine = m.seats.find((s) => s.mine);
        const room = m.roomId ? findRoom(m.roomId) : null;
        return (
          <li key={m.id}>
            <div>
              <b>{m.mode === 'ranked' ? room?.title ?? 'Mesa de fichas' : 'Com amigos'}</b>
              <small>{gameTitle(m.gameId) && `${gameTitle(m.gameId)} · `}{dateTime(m.endedAt)} · {m.seats.map((s) => s.name).join(', ')}</small>
            </div>
            {mine && <span className={`result ${mine.result}`}>{RESULT_TEXT[mine.result]}{mine.result !== 'abandoned' ? ` · ${mine.place}º` : ''}</span>}
            <button type="button" onClick={() => { play('tap'); onReplay(m.id); }}>Rever</button>
          </li>
        );
      })}
    </ul>
  );
}

/** Aparelhos conectados, com "Desconectar". */
function DevicesTab({ onClose }: { onClose: () => void }) {
  const { api, logout } = useAccount();
  const [devices, setDevices] = useState<DeviceInfo[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api.devices().then(setDevices).catch((err) => setError(message(err)));
  }, [api]);

  async function revoke(id: string) {
    play('tap');
    try {
      setDevices(await api.revokeDevice(id));
    } catch (err) {
      setError(message(err));
    }
  }

  return (
    <>
      <p className="profile-hint">Quando a conta entra de um navegador novo, mandamos um e-mail. Não reconhece algum? Desconecte.</p>
      {error && <p className="message">{error}</p>}
      {!devices && !error && <p className="profile-hint">Carregando...</p>}
      <ul className="device-list">
        {devices?.map((d) => (
          <li key={d.id}>
            <div>
              <b>{d.device}</b>
              <small>{d.current ? 'Este aparelho' : `Último uso ${dateTime(d.lastSeenAt)}`} · entrou {dateTime(d.createdAt)}</small>
            </div>
            {!d.current && <button type="button" onClick={() => revoke(d.id)}>Desconectar</button>}
          </li>
        ))}
      </ul>
      <button type="button" className="link danger-link" onClick={async () => { play('tap'); await logout(true); onClose(); }}>
        Sair de todos os aparelhos
      </button>
    </>
  );
}

const PAUSE_TEXT: Record<PauseKind, string> = { '24h': '24 horas', '7d': '7 dias', '30d': '30 dias', forever: 'Autoexclusão' };

/** Pausa e autoexclusão. */
function LimitsTab() {
  const { api } = useAccount();
  const [limits, setLimits] = useState<AccountLimits | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<PauseKind | null>(null);

  useEffect(() => {
    api.limits().then(setLimits).catch((err) => setError(message(err)));
  }, [api]);

  async function pause(kind: PauseKind) {
    play('tap');
    try {
      setLimits(await api.pause(kind));
      setConfirm(null);
    } catch (err) {
      setError(message(err));
    }
  }

  if (!limits) return error ? <p className="message">{error}</p> : <p className="profile-hint">Carregando...</p>;

  return (
    <div className="limits-tab">
      <h3>Pausa</h3>
      {limits.excluded ? (
        <p className="message" data-testid="pause-status">Autoexclusão ativa: as mesas de fichas estão fechadas. Para voltar, fale com o suporte.</p>
      ) : limits.pausedUntil ? (
        <p className="message" data-testid="pause-status">Em pausa até {dateTime(limits.pausedUntil)}. As mesas de fichas voltam depois disso.</p>
      ) : (
        <p className="profile-hint">Fica sem as mesas de fichas pelo tempo escolhido. Não dá para encurtar depois. Amistosos continuam abertos.</p>
      )}
      {!limits.excluded && (
        <div className="pause-options">
          {(['24h', '7d', '30d', 'forever'] as PauseKind[]).map((k) => (
            <button key={k} type="button" className={k === 'forever' ? 'danger' : ''} onClick={() => setConfirm(k)}>{PAUSE_TEXT[k]}</button>
          ))}
        </div>
      )}
      {confirm && (
        <div className="pause-confirm">
          <p>
            {confirm === 'forever'
              ? 'Autoexclusão fecha as mesas de fichas desta conta sem prazo. Só o suporte desfaz. Confirma?'
              : `Pausa de ${PAUSE_TEXT[confirm]}: não dá para desfazer pelo jogo. Confirma?`}
          </p>
          <div className="row">
            <button type="button" onClick={() => setConfirm(null)}>Cancelar</button>
            <button type="button" className="danger" onClick={() => pause(confirm)}>Confirmar</button>
          </div>
        </div>
      )}
      {error && <p className="message">{error}</p>}
    </div>
  );
}

/** Baixar os dados e excluir a conta. */
function DataTab({ onClose, onPrivacy, onTerms }: { onClose: () => void; onPrivacy: () => void; onTerms: () => void }) {
  const { api, logout } = useAccount();
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState('');
  const [eraseError, setEraseError] = useState<string | null>(null);

  async function download() {
    play('tap');
    try {
      const url = URL.createObjectURL(await api.exportData());
      const a = document.createElement('a');
      a.href = url;
      a.download = `meus-dados-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setError(message(err));
    }
  }

  async function erase(e: FormEvent) {
    e.preventDefault();
    setEraseError(null);
    try {
      await api.deleteAccount(confirm);
      await logout();
      onClose();
    } catch (err) {
      setEraseError(message(err));
    }
  }

  return (
    <div className="data-tab">
      {error && <p className="message">{error}</p>}

      <h3>Seus dados</h3>
      <p className="profile-hint">Veja o que guardamos e por quanto tempo, ou baixe tudo num arquivo.</p>
      <div className="row">
        <button type="button" onClick={() => { play('tap'); onPrivacy(); }}>Política de privacidade</button>
        <button type="button" onClick={() => { play('tap'); onTerms(); }}>Termos de uso</button>
        <button type="button" onClick={download} data-testid="export-data">Baixar meus dados</button>
      </div>

      <h3>Excluir a conta</h3>
      <p className="profile-hint">Apaga e-mail, apelido, avatar, aparelhos e pontos, e as fichas se perdem. O extrato fica, sem nada que identifique você. Não dá para desfazer.</p>
      <form className="erase-form" onSubmit={erase}>
        <label>
          Digite {ERASE_CONFIRM} para confirmar
          <input autoComplete="off" value={confirm} onChange={(e) => { setConfirm(e.target.value); setEraseError(null); }} />
        </label>
        <button type="submit" className="danger" disabled={confirm.trim().toUpperCase() !== ERASE_CONFIRM}>Excluir minha conta</button>
      </form>
      {eraseError && <p className="message">{eraseError}</p>}
    </div>
  );
}

