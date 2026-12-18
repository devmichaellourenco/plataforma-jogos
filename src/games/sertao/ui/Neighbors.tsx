/**
 * Painel da vizinhança: o convite para um amigo, a vizinhança fixa (quem entrou pelo convite)
 * e, embaixo, quem mexeu na roça há pouco.
 */
import { useState } from 'react';
import { PlayerAvatar } from '../../../platform/ui/Avatar';
import { play } from '../../../platform/ui/sound';
import { shareText } from '../../../platform/ui/share';
import { farmApi } from '../client';
import type { Neighbor } from '../service';
import { inviteText } from './invite';

export function Neighbors({ accountId, neighbors, onVisit, onChange, onError }: {
  accountId: string;
  neighbors: Neighbor[] | null;
  onVisit: (n: Neighbor) => void;
  onChange: (list: Neighbor[]) => void;
  onError: (text: string) => void;
}) {
  const [copied, setCopied] = useState(false);
  /** Vizinho em que tocaram "Desfazer" uma vez: o segundo toque confirma. */
  const [undoing, setUndoing] = useState<string | null>(null);

  async function invite() {
    play('tap');
    if ((await shareText(inviteText(accountId))) === 'copied') setCopied(true);
  }

  async function unfriend(n: Neighbor) {
    if (undoing !== n.accountId) { play('tap'); setUndoing(n.accountId); return; }
    setUndoing(null);
    try {
      onChange(await farmApi.unfriend(n.accountId));
    } catch (err) {
      onError((err as Error).message);
    }
  }

  const friends = neighbors?.filter((n) => n.friend) ?? [];
  const others = neighbors?.filter((n) => !n.friend) ?? [];
  const row = (n: Neighbor) => (
    <li key={n.accountId} className={n.friend ? 'friend' : ''}>
      <button type="button" onClick={() => onVisit(n)}>
        <PlayerAvatar id={n.avatar} size={44} />
        <span className="who"><b>{n.nickname}</b><small>nível {n.level}</small></span>
        <span className="tags">
          {n.chores > 0 && <em className="need">{n.chores} para ajudar</em>}
          {n.ripe > 0 && <em className="ripe">{n.ripe} para beliscar</em>}
        </span>
        <span className="go">Visitar</span>
      </button>
      {n.friend && (
        <button type="button" className="unfriend" onClick={() => void unfriend(n)} onBlur={() => setUndoing(null)}>
          {undoing === n.accountId ? 'Toque de novo para desfazer' : 'Desfazer vizinhança'}
        </button>
      )}
    </li>
  );

  return (
    <section className="neighbors">
      <div className="invite">
        <p><b>Chame um amigo.</b> Quem entrar pelo seu link vira seu vizinho fixo: um aparece sempre na lista do outro, para ajudar, beliscar e mandar presente.</p>
        <button type="button" className="primary" onClick={() => void invite()}>{copied ? 'Convite copiado' : 'Mandar convite'}</button>
      </div>
      {neighbors === null ? <p>Chamando a vizinhança...</p> : (
        <>
          <h3>Seus vizinhos</h3>
          {friends.length === 0 ? <p className="sertao-note">Ninguém ainda. Mande o convite para quem você quer ver por aqui.</p> : <ul>{friends.map(row)}</ul>}
          <h3>Passaram por aqui</h3>
          <p className="sertao-note">Quem mexeu na roça por último. Ajudar rende experiência e tostões; beliscar leva um pouquinho do que está maduro, sem deixar o dono com menos de 70%.</p>
          {others.length === 0 ? <p className="sertao-note">Ninguém por perto agora.</p> : <ul>{others.map(row)}</ul>}
        </>
      )}
    </section>
  );
}
