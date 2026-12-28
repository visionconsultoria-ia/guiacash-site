// Validação do cadastro. Cada função devolve a mensagem de erro, ou null quando está certo.

const DDDS = new Set('11 12 13 14 15 16 17 18 19 21 22 24 27 28 31 32 33 34 35 37 38 41 42 43 44 45 46 47 48 49 51 53 54 55 61 62 63 64 65 66 67 68 69 71 73 74 75 77 79 81 82 83 84 85 86 87 88 89 91 92 93 94 95 96 97 98 99'.split(' '));

// Erros de digitação comuns nos provedores mais usados.
const TROCAS = {
  'gmail.com': ['gmial.com', 'gmai.com', 'gmal.com', 'gamil.com', 'gmaill.com', 'gnail.com', 'gmail.con', 'gmail.co', 'gmail.cm', 'gmail.com.br', 'gemail.com'],
  'hotmail.com': ['hotmal.com', 'hotmai.com', 'hotmial.com', 'hotmil.com', 'hormail.com', 'hotmail.con', 'hotmail.co'],
  'outlook.com': ['outlok.com', 'outloo.com', 'outllok.com', 'outlook.con'],
  'yahoo.com.br': ['yaho.com.br', 'yahou.com.br', 'yahoo.com.b'],
  'icloud.com': ['iclou.com', 'icloud.con', 'iclod.com'],
};

export const soDigitos = (t) => {
  const d = t.replace(/\D/g, '');
  return d.length > 11 && d.startsWith('55') ? d.slice(2) : d;
};

export const erroNome = (nome) => (nome.length >= 2 && /\p{L}{2}/u.test(nome) ? null : 'Digite o seu nome.');

export function erroEmail(email) {
  if (!email) return 'Digite o seu e-mail.';
  const [usuario, dominio, ...resto] = email.toLowerCase().split('@');
  const formato = !resto.length && dominio
    && /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*$/.test(usuario) && usuario.length <= 64
    && /^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/.test(dominio);
  if (!formato) return 'Este e-mail não é válido. Exemplo: nome@gmail.com';
  const certo = Object.keys(TROCAS).find((d) => TROCAS[d].includes(dominio));
  return certo ? `Você quis dizer ${usuario}@${certo}?` : null;
}

// Opcional: vazio é válido.
export function erroWhats(texto) {
  if (!texto.trim()) return null;
  const d = soDigitos(texto);
  if (d.length < 10) return 'Número incompleto. Digite com DDD ou deixe em branco.';
  if (!DDDS.has(d.slice(0, 2))) return `O DDD ${d.slice(0, 2)} não existe.`;
  if (!/^\d{2}(9\d{8}|[2-5]\d{7})$/.test(d) || /(\d)\1{7}$/.test(d)) return 'Este número não é válido. Confira ou deixe em branco.';
  return null;
}

// Confere no DNS se o domínio recebe e-mail. Só o domínio é consultado, nunca o endereço.
// Se a consulta falhar, aceita: problema de rede não pode barrar um lead.
export async function dominioRecebeEmail(email) {
  try {
    const dominio = encodeURIComponent(email.split('@')[1]);
    const r = await fetch(`https://dns.google/resolve?name=${dominio}&type=MX`, { signal: AbortSignal.timeout(3000) });
    const { Status, Answer = [] } = await r.json();
    if (Status === 3) return false;
    if (Status !== 0) return true;
    return Answer.some((a) => a.type === 15 && !/^\d+ \.$/.test(a.data));
  } catch { return true; }
}
