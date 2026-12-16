/**
 * E-mails da conta: o código de entrada e o aviso de aparelho novo. Com RESEND_API_KEY e
 * MAIL_FROM, manda pelo Resend; sem eles, só escreve no log do servidor (desenvolvimento).
 */
import type { DeviceNotice } from '../src/platform/accounts/types';

export type SendCode = (email: string, code: string) => Promise<void>;
export type SendNotice = (email: string, notice: DeviceNotice) => Promise<void>;

interface Mail {
  subject: string;
  text: string;
  html: string;
}

const STYLE = 'font-family:Arial,sans-serif;font-size:16px;color:#1b1b1b';

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

function codeMail(code: string): Mail {
  return {
    subject: `${code} é o seu código do Pé de Mesa`,
    text: `Seu código para entrar no Pé de Mesa: ${code}\n\nEle vale por 10 minutos. Se não foi você que pediu, ignore este e-mail.`,
    html: `<div style="${STYLE}">
<p>Seu código para entrar no Pé de Mesa:</p>
<p style="font-size:32px;font-weight:bold;letter-spacing:6px">${code}</p>
<p>Ele vale por 10 minutos. Se não foi você que pediu, ignore este e-mail.</p></div>`,
  };
}

/** Data e hora de Brasília, como a pessoa lê. */
function when(at: number): string {
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long', timeStyle: 'short', timeZone: 'America/Sao_Paulo' }).format(at);
}

function noticeMail(notice: DeviceNotice): Mail {
  const lines = [
    `Sua conta do Pé de Mesa acabou de ser usada num aparelho novo: ${notice.device}, em ${when(notice.at)} (horário de Brasília).`,
    'Se foi você, está tudo certo.',
    'Se não foi você, abra o Pé de Mesa, toque no seu apelido e em "Desconectar" ao lado do aparelho que você não conhece, ou em "Sair de todos os aparelhos". Ninguém entra sem o código que chega neste e-mail, então confira também quem tem acesso a ele.',
  ];
  return {
    subject: 'Entrada nova na sua conta do Pé de Mesa',
    text: lines.join('\n\n'),
    html: `<div style="${STYLE}">${lines.map((l) => `<p>${escapeHtml(l)}</p>`).join('\n')}</div>`,
  };
}

export function createMailer(env: NodeJS.ProcessEnv): { send: SendCode; notice: SendNotice; real: boolean } {
  const key = env.RESEND_API_KEY;
  const from = env.MAIL_FROM;
  if (!key || !from) {
    return {
      real: false,
      send: async (email, code) => console.log(`[código de entrada] ${email}: ${code} (sem provedor de e-mail configurado)`),
      notice: async (email, notice) => console.log(`[aparelho novo] ${email}: ${notice.device} (sem provedor de e-mail configurado)`),
    };
  }
  const deliver = async (email: string, mail: Mail) => {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
      body: JSON.stringify({ from, to: [email], ...mail }),
    });
    if (!res.ok) throw new Error(`Falha ao mandar e-mail: ${res.status} ${await res.text()}`);
  };
  return {
    real: true,
    send: (email, code) => deliver(email, codeMail(code)),
    notice: (email, notice) => deliver(email, noticeMail(notice)),
  };
}
