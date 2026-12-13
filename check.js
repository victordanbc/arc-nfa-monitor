// Monitor de estoque NFA de ARC Raiders na COLLAPSE.PRO
// Checa a API publica de estoque e avisa num webhook do Discord
// quando uma das contas vigiadas sai do zero.

const fs = require('fs');

const API = 'https://collapse.pro/api/v1/nfa/public/multigames-stock';
const STATE_FILE = 'state.json';
const WEBHOOK = process.env.DISCORD_WEBHOOK;
// Opcional: quem marcar no aviso. Exemplos de valor:
//   @everyone              -> marca todo mundo do servidor
//   @here                  -> marca so quem esta online
//   <@&123456789>          -> marca um cargo (role) especifico
//   <@111> <@222>          -> marca pessoas especificas, separadas por espaco
const MENTION = (process.env.DISCORD_MENTION || '').trim();

const WATCH = {
  arc_100_200_hours: 'ARC 100-200h',
  arc_200_plus_hours: 'ARC 200h+',
  arc_inactive_15d_100_200_hours: 'ARC inativa 15d 100-200h',
  arc_inactive_15d_200_plus_hours: 'ARC inativa 15d 200h+',
arc_0_99_hours: 'TESTE webhook novo',
};

const PAGINA = 'https://collapse.pro/nfa';

function lerEstado() {
  try {
    return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
  } catch (e) {
    return {};
  }
}

async function buscarEstoque() {
  const r = await fetch(API, {
    headers: {
      'accept': 'application/json',
      'accept-language': 'pt-BR,pt;q=0.9',
      'user-agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      'referer': PAGINA,
    },
  });

if (!r.ok) {
  throw new Error(
    `API respondeu ${r.status} ${r.statusText}. ` +
    `Se for 403 ou 503, o site provavelmente bloqueou o IP do GitHub Actions ` +
    `e o script precisa rodar no seu PC ou numa VPS residencial.`
    );
}

const j = await r.json();
  if (!j || !j.data || !j.data.stock) {
    throw new Error('Resposta da API veio num formato inesperado: ' + JSON.stringify(j).slice(0, 300));
  }
  return j.data.stock;
}

async function avisarDiscord(novos, atual) {
  if (!WEBHOOK) throw new Error('Falta a variavel DISCORD_WEBHOOK.');

const linhas = novos.map((n) => `**${WATCH[n.key]}** - ${n.qtd} em estoque`).join('\n');
  const resumo = Object.keys(WATCH)
  .map((k) => `${WATCH[k]}: ${atual[k]}`)
  .join('\n');

const body = {
  content: (MENTION ? MENTION + ' ' : '') + 'Entrou conta NFA de ARC Raiders!',
  allowed_mentions: { parse: ['everyone', 'roles', 'users'] },
  embeds: [
    {
      title: 'COLLAPSE.PRO - estoque NFA',
      url: PAGINA,
      description: linhas,
      color: 0x7c3aed,
      fields: [{ name: 'Estoque completo das vigiadas', value: resumo }],
      footer: { text: 'Monitor ARC' },
      timestamp: new Date().toISOString(),
    },
    ],
};

const r = await fetch(WEBHOOK, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
});

if (!r.ok) {
  throw new Error(`Discord recusou o webhook: ${r.status} ${await r.text()}`);
}
}

(async () => {
  const stock = await buscarEstoque();

 const atual = {};
  for (const k of Object.keys(WATCH)) atual[k] = Number(stock[k] || 0);

 const anterior = lerEstado();
  const temAnterior = Object.keys(anterior).length > 0;

 const novos = Object.keys(WATCH)
  .filter((k) => atual[k] > 0 && (!temAnterior || Number(anterior[k] || 0) === 0))
  .map((k) => ({ key: k, qtd: atual[k] }));

 console.log('Agora:', JSON.stringify(atual));
  console.log('Antes:', JSON.stringify(anterior));

 if (novos.length) {
   console.log('Entrou estoque, avisando no Discord:', novos.map((n) => n.key).join(', '));
   await avisarDiscord(novos, atual);
 } else {
   console.log('Nada novo.');
 }

 fs.writeFileSync(STATE_FILE, JSON.stringify(atual, null, 2) + '\n');
})().catch((e) => {
  console.error('ERRO:', e.message);
  process.exit(1);
});
