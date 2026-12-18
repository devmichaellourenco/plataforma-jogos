import type { PageKit } from '../../platform/ui/game-ui';
import { GEMS } from './engine';
import { SertaoCover } from './ui/art';
import { FarmPage } from './ui/FarmPage';

/** O Sertão Fértil para a plataforma: não é mesa, é uma página com a roça de cada conta. */
export const sertaoKit: PageKit = {
  id: 'sertao',
  title: 'Sertão Fértil',
  tagline: 'Sua roça no sertão: plante, cuide do mato e da lagarta, colha e venda. Visite a vizinhança para ajudar e beliscar.',
  note: 'Jogo de roça · uma por conta · com vizinhos',
  Cover: SertaoCover,
  accent: '#c4612f',
  fullscreen: true,
  ownsTopbar: true,
  legal: {
    privacy: [
      { what: 'Roça do Sertão Fértil', why: 'Guardar a sua roça: canteiros, celeiro, tostões, joias, bichos, metas e quando você mexeu nela.', until: 'Enquanto a conta existir.' },
      { what: 'Vizinhança', why: 'Mostrar a sua roça a outros jogadores (apelido, avatar, nível e canteiros; nunca tostões nem joias) e guardar quem é seu vizinho fixo. O link de convite leva o número da sua conta.', until: 'Enquanto a conta existir. Desfazer a vizinhança apaga na hora.' },
      { what: 'Compras de joias', why: 'Hoje são de teste: não pedimos cartão, CPF nem nenhum dado de pagamento. Guardamos só o pacote e a hora, para o limite do dia.', until: 'Enquanto a conta existir.' },
    ],
    terms: [
      'Os tostões são a moeda da roça. Não se compram, não se vendem e não viram fichas nem dinheiro.',
      `As joias só valem na roça: não viram fichas, tostões nem dinheiro, não passam para outra conta e o que se paga com elas não se revende. Tudo o que elas adiantam também se consegue sem elas, com mais tempo. Hoje a compra é de teste: nada é cobrado e vale até ${GEMS.mockPerDay} compras por dia.`,
      'Antes de qualquer compra de joias com dinheiro de verdade, estes termos mudam e passam a trazer preço, forma de pagamento, reembolso e o direito de desistir em 7 dias.',
      'Na vizinhança, ajudar e beliscar seguem as regras da roça. Não vale usar outras contas para encher a sua roça.',
    ],
  },
  Page: FarmPage,
};
