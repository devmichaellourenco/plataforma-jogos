import { describe, expect, it } from 'vitest';
import { formatsOf, runBots, type AnyGameModule, type SeatSetup } from '../../../src/platform/core/game';

/**
 * Testes que todo jogo precisa passar para rodar na plataforma.
 * Um jogo novo chama `contractTests(meuJogo)` no próprio arquivo de teste.
 */
export function contractTests(game: AnyGameModule) {
  const seats = (n: number): SeatSetup[] => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `Jogador ${i}` }));
  const allBots = (n: number) => Object.fromEntries(seats(n).map((s) => [s.id, game.bot]));
  const play = (n: number, seed: string) => runBots(game, game.create(seats(n), seed), allBots(n));

  describe(`contrato da plataforma: ${game.id}`, () => {
    it('tem identificador, nome e limites de jogadores coerentes', () => {
      expect(game.id).toMatch(/^[a-z][a-z0-9-]*$/);
      expect(game.title.length).toBeGreaterThan(0);
      expect(game.minPlayers).toBeGreaterThanOrEqual(1);
      expect(game.maxPlayers).toBeGreaterThanOrEqual(game.minPlayers);
      for (const f of formatsOf(game)) {
        expect(f.players).toBeGreaterThanOrEqual(game.minPlayers);
        expect(f.players).toBeLessThanOrEqual(game.maxPlayers);
        expect(f.winners).toBeGreaterThanOrEqual(1);
      }
    });

    for (const { players: n } of formatsOf(game)) {
      it(`só com bots, uma partida de ${n} jogadores termina`, () => {
        for (let k = 0; k < 5; k++) {
          const end = play(n, `contrato-${n}-${k}`);
          expect(game.turn(end)).toBeNull();
          expect(game.outcome(end).over).toBe(true);
        }
      });
    }

    it('é determinístico: mesma semente, mesma partida', () => {
      const n = game.maxPlayers;
      expect(play(n, 'mesma')).toEqual(play(n, 'mesma'));
    });

    it('estado e visão sobrevivem a JSON (vão pela rede e para o banco)', () => {
      const s = game.create(seats(game.minPlayers), 'json');
      expect(JSON.parse(JSON.stringify(s))).toEqual(s);
      const v = game.view(s, 'p0');
      expect(JSON.parse(JSON.stringify(v))).toEqual(v);
    });

    it('só tempo esgotado também leva a partida ao fim (ninguém fica preso)', () => {
      let s = game.create(seats(game.minPlayers), 'so-tempo');
      for (let guard = 0; guard < 10_000 && game.turn(s); guard++) {
        for (const id of game.turn(s)!.playerIds) {
          const r = game.apply(s, game.timeout(id));
          if (r.ok) s = r.state;
        }
      }
      expect(game.outcome(s).over).toBe(true);
    });

    it('ação de quem não está na vez é recusada sem mudar o estado', () => {
      const s = game.create(seats(game.minPlayers), 'fora-da-vez');
      const turn = game.turn(s)!;
      const outsider = seats(game.minPlayers).find((p) => !turn.playerIds.includes(p.id));
      if (!outsider) return;
      const before = JSON.stringify(s);
      const r = game.apply(s, game.timeout(outsider.id));
      expect(r.ok).toBe(false);
      expect(JSON.stringify(s)).toBe(before);
    });
  });
}
