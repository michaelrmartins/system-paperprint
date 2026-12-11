# Migração Lyceum → Perseus: guia para outros sistemas

Guia para migrar sistemas legados que ainda consomem a **API do Lyceum** (middleware FMC, `/api/v1`) para a **API do Perseus** (mesmo middleware, `/api/v2`).

Foi escrito a partir da migração do **Paperprint**, concluída em dez/2026, e pensado para ser executado por um agente de IA (por exemplo, Claude Code) em **outro repositório**. Por isso é autossuficiente: não pressupõe acesso ao código do Paperprint.

> **Para o agente de IA:** leia este documento inteiro antes de alterar qualquer arquivo. A seção 9 traz um prompt de partida. As decisões da seção 7 são de negócio: **pergunte ao responsável, não presuma.**

---

## 1. Resumo

- **Origem:** API do Lyceum via middleware FMC, `http://<host-middleware>:4000/api/v1`.
- **Destino:** API do Perseus via o mesmo middleware, `http://<host-middleware>:4000/api/v2`.
- **Documentação do destino:** `http://<host-middleware>:4000/docs/v2/openapi.json` (OpenAPI 3). Leia sempre a versão ao vivo: ela é a fonte da verdade, e este guia pode desatualizar.
- **Autenticação:** hoje o middleware **não exige token**, porque ele próprio autentica no Perseus. Deixe o cliente preparado para enviar uma chave por header, configurável via variável de ambiente, desligada quando vazia.
- **Cache:** o middleware já faz cache em Redis: 6h para dados de pessoa e aluno, 1h para listas de matrículas e 48h para fotos. **Não implemente outra camada de cache.**
- **Health:** o middleware tem `GET /api/v2/health` (processo no ar) e `GET /api/v2/health/dependencies` (Redis, API do Perseus e página de status). Veja a seção 3.1.
- **Matrícula:** convivem o formato antigo e o novo `AAAASSS`. Veja a seção 4, que é onde a maioria dos sistemas quebra.

---

## 2. Mapeamento de endpoints

### 2.1 Lyceum (antigo)

| Uso | Chamada |
|---|---|
| Dados do aluno | `GET /api/v1/alunos/{matricula}` |
| Situação acadêmica | `GET /api/v1/alunos/{matricula}/status` → campo `situacaoDetalhe` (ex.: `"Matriculado"`) |
| Foto | `POST /api/v1/pessoas/foto`, body `{ "codPessoa": <pessoa> }`, resposta em base64 ou **hex** |

Campos usados do Lyceum: `aluno` (matrícula), `nome_compl`, `nome_social`, `nome_curso`, `nome_serie` (período), `pessoa` (código para a foto).

### 2.2 Perseus (novo)

No Perseus os dados do aluno vêm de **duas chamadas em sequência**, e a foto de uma terceira:

| Passo | Chamada | O que se obtém |
|---|---|---|
| 1 | `GET /api/v2/pessoas/alunos/obter-por-codigo?codigo={matricula}` | `data.codigo` (matrícula), `data.codigoPessoa`, `data.nome` |
| 2 | `GET /api/v2/pessoas/obter-por-codigo?codigo={codigoPessoa}&perfil=A` | `data.nome`, `data.nomeCivil`, `data.matriculas[]` (status, curso, período) |
| 3 | `GET /api/v2/pessoas/foto?codigo={codigoPessoa}` | imagem **binária** (`image/jpeg` ou `image/png`) |

> `pessoas/obter-por-codigo` aceita código de pessoa, CPF ou e-mail. **Não aceita a matrícula:** com ela, responde 404. Por isso o passo 1 é obrigatório.

### 2.3 Mapeamento de campos

| Lyceum | Perseus | Observações |
|---|---|---|
| `aluno` | passo 1: `data.codigo` | Pode ter 7 a 11 dígitos. Trate sempre como **texto**. |
| `pessoa` | passo 1: `data.codigoPessoa` (inteiro) | Converta para string se o sistema guardava como texto. |
| `nome_social` / `nome_compl` | passo 2: `data.nome`, com `data.nomeCivil` como reserva | Faça **trim e normalize espaços**: há nomes com espaço no início (ex.: `" CHRISTIANE ..."`). |
| `nome_curso` | passo 2: `matriculas[i].curso.nome` | Da matrícula escolhida (ver 2.4). |
| `nome_serie` | passo 2: `matriculas[i].periodo.nome` | **Mudou de significado.** Agora é o período letivo da matrícula (ex.: `"1º Semestre de 2027"`), não a série ou semestre do curso. Os campos `serie` e `turma` vêm vazios ou `null` no ensino superior. |
| `situacaoDetalhe` | passo 2: `matriculas[i].status.codigo` e `.nome` | **Compare pelo código**, não pelo texto (ver seção 5). |
| foto em base64/hex | passo 3: bytes binários | Converta os bytes para base64 no backend, se o frontend espera data URL. |

### 2.4 Qual matrícula usar

Uma pessoa pode ter **várias matrículas**: cursos anteriores, pós, histórico. A listagem do middleware às vezes **repete** a mesma matrícula (mesmo `codigo`). A regra adotada no Paperprint:

1. Filtrar `matriculas[]` por `codigoAluno === <matrícula consultada>`.
2. Dentre essas, preferir uma cujo `status.codigo` libere o uso (no Paperprint, `MAT` ou `PMA`).
3. Se nenhuma liberar, usar a mais recente por `dataInicial`; em empate, o maior `codigo`.
4. Se não houver nenhuma, tratar como **"Sem Matrícula"**, com um status sintético (ex.: `{ code: 'NONE', name: 'Sem Matrícula' }`).

---

## 3. Respostas e erros

Envelope de sucesso: `{ "success": true, "message": "...", "data": ... }`.

| Situação | Resposta | Classifique como |
|---|---|---|
| Encontrado | 200, `success: true` | sucesso |
| Não encontrado | **404** _ou_ **200 com `success: false`** | **não encontrado** |
| Parâmetro inválido | 400 | indisponível/erro (logar) |
| Erro no Perseus ou falha de autenticação do middleware | 502 | **indisponível** |
| Perseus fora do ar | 503 | **indisponível** |
| Timeout no Perseus | 504 | **indisponível** |
| Falha de rede ou timeout do próprio cliente | — | **indisponível** |
| Foto inexistente | 404 (JSON `ErroPerseus`) | sem foto (não é erro) |

**Regra crítica:** nunca trate "indisponível" como "não encontrado". Se o sistema tem modo de contingência ou offline, o "indisponível" deve acioná-lo. Já o "não encontrado" é uma resposta legítima do Perseus.

### 3.1 Health do middleware

O middleware expõe dois endpoints, ambos sem autenticação hoje e exclusivos dele (não existem no Perseus):

| Endpoint | Para que serve | Resposta |
|---|---|---|
| `GET /api/v2/health` | Healthcheck de container: só diz se o processo está no ar, sem consultar nada externo | 200 `{ "status": "ok", "uptimeSeconds": 600, "timestamp": "..." }` |
| `GET /api/v2/health/dependencies` | Estado real do acesso ao Perseus: **use este para indicadores de status na interface** | 200 com `status: "ok"` ou `"degraded"`; **503** com `status: "down"` |

Exemplo de `GET /api/v2/health/dependencies`:

```json
{
  "status": "ok",
  "checkedAt": "2026-12-11T18:11:17.884Z",
  "checks": {
    "redis":       { "status": "ok", "latencyMs": 6 },
    "perseusApi":  { "status": "ok", "latencyMs": 202 },
    "perseusStatusPage": {
      "status": "ok", "latencyMs": 194, "url": "https://perseus.instatus.com",
      "components": [
        { "name": "Autenticação", "status": "OPERATIONAL" },
        { "name": "API Pública",  "status": "OPERATIONAL" }
      ]
    }
  }
}
```

Significado do `status` geral:

| `status` | Situação | Sugestão de comportamento |
|---|---|---|
| `ok` | Tudo funcionando | Normal |
| `degraded` | Redis fora: o middleware responde **sem cache** (mais lento) | Continua funcionando; avisar lentidão |
| `down` (HTTP 503) | Middleware no ar, mas sem acesso ao Perseus (API fora ou credenciais do middleware inválidas) | Modo de contingência |
| _(sem resposta)_ | O próprio middleware está inacessível | Modo de contingência |

Cuidados:
- **Leia o corpo também quando vier 503.** Ele traz o `status: "down"` e os `checks`; não trate o 503 como erro genérico.
- O middleware verifica cada dependência com timeout de 5s, em paralelo, e **reaproveita o resultado por 30 segundos**. Use no cliente um timeout um pouco maior (~7s) e não faça polling mais frequente que 30s.
- `perseusStatusPage` vem da página pública do fornecedor (Instatus) e cobre a plataforma Perseus inteira. É **apenas informativo e não altera o `status` geral.** Os componentes usam os estados do Instatus: `OPERATIONAL`, `DEGRADEDPERFORMANCE`, `PARTIALOUTAGE`, `MAJOROUTAGE`, `UNDERMAINTENANCE`.
- **Retrocompatibilidade:** se um ambiente ainda rodar uma versão antiga do middleware, sem esses endpoints (404), caia para uma consulta barata, cujo 404 significa "online", por exemplo `GET /api/v2/pessoas/alunos/obter-por-codigo?codigo=0`. Não marque o sistema como fora do ar só porque o endpoint de health não existe.
- Os endpoints de health servem para **indicadores e monitoramento**. A decisão de entrar em contingência numa operação real deve continuar vindo do erro da própria chamada (seção 3), não de um health consultado segundos antes.

---

## 4. Formatos de matrícula e retrocompatibilidade

Levantamento feito na base real (≈5.600 alunos) em dez/2026:

| Formato | Exemplo | Quantidade aprox. | Observação |
|---|---|---|---|
| 10 dígitos (Lyceum) | `2025202067` | ~5.100 | Veteranos: a maioria |
| 7 dígitos, novo `AAAASSS` | `2027106` | ingressantes de 2027 | Ano com 4 dígitos + sequencial com 3 |
| 7 dígitos legados | `0003902` | ~240 | **Começam com zero**, alunos antigos |
| 8, 9 e 11 dígitos legados | — | ~240 | Raros, antigos |

Fatos confirmados:
- **Cada pessoa tem um único perfil de aluno.** Nenhum aluno tem matrícula antiga e nova ao mesmo tempo, e não haverá renumeração dos veteranos. Por isso **não é preciso** tabela de equivalência entre matrícula antiga e nova.
- O passo 1 (`alunos/obter-por-codigo`) resolve **todos** os formatos. A retrocompatibilidade do lado do Perseus vem de graça.

O que costuma quebrar nos sistemas legados; procure **tudo isto**:
- **Validações por tamanho ou regex:** `length === 10`, `\d{10}`, `minLength`/`maxLength` em inputs, máscaras de campo.
- **Detecção de tipo de pessoa pelo tamanho do código.** No Paperprint, "até 8 dígitos = funcionário" fazia a matrícula `2027106` ir para o sistema de RH (ver seção 6).
- **Conversão para número:** `parseInt`, colunas `INTEGER`/`BIGINT`, `Number(...)`. Isso destrói o zero à esquerda de `0003902`. Matrícula é **texto**.
- **Ordenação numérica:** misturar 7 e 10 dígitos numa ordenação de texto dá resultados estranhos. Se a ordem importa, defina explicitamente.
- **Tamanho de colunas** (`VARCHAR(10)` e similares) e índices.
- Lógica que **extrai o ano** da matrícula pelos 4 primeiros dígitos. Isso funciona nos dois formatos novos, mas **não** nos legados que começam com `000`.
- Dados de teste, fixtures e seeds que usam apenas o formato antigo.

---

## 5. Situação acadêmica (status)

Códigos encontrados na base (`status.codigo` → `status.nome`):

| Código | Nome | Frequência na base |
|---|---|---|
| `MAT` | Matriculado | ~2.000 |
| `PMA` | Pré-Matrícula | poucas, ingressantes |
| `FOR` | Formado | ~4.200 |
| `FIN` | Contrato Finalizado | ~3.300 |
| `CAN` | Cancelado | ~1.800 |
| `TRF` | Transferido | dezenas |
| `EVD` | Evadido | dezenas |
| `JUB` | Jubilado | poucos |

- No Lyceum se comparava o **texto** `situacaoDetalhe === 'Matriculado'`. No Perseus, compare o **`status.codigo`**: o texto pode mudar de grafia ou acentuação.
- Quais códigos liberam o uso é **decisão de negócio de cada sistema** (no Paperprint: `MAT` e `PMA`). Pergunte.
- Se o sistema registrava tentativas bloqueadas com o texto da situação, continue gravando `status.nome`, para os relatórios seguirem legíveis.

---

## 6. Colisão entre matrícula nova e códigos de outros sistemas

A matrícula nova de 7 dígitos **pode coincidir** com códigos de colaborador (Nasajon/RH) ou outros identificadores curtos. Se o sistema decide "aluno ou colaborador" pelo formato, ele precisa de outra estratégia. A adotada no Paperprint:

1. Código com **9 dígitos ou mais**: sempre aluno.
2. Código com **até 8 dígitos**: ambíguo. Consulte o **Perseus primeiro** (passo 1):
   - existe → aluno;
   - não existe → colaborador (ou o outro tipo do sistema).
3. Perseus **indisponível**: use o que o sistema já conhece localmente (cadastro de aluno ou de colaborador com aquele código). Em último caso, use o formato: 7 dígitos começando com `20` é aluno.
4. Faça essa resolução no **backend** e exponha-a ao frontend (ex.: `GET /identify/user-type?document=...`). No frontend, enquanto o usuário digita, não dá para saber o tipo: use rótulos neutros, como "Matrícula / Código".

---

## 7. Decisões para confirmar com o responsável antes de codar

O agente **deve perguntar** e não presumir:

1. **Quais status liberam o uso** do sistema (ver seção 5)?
2. **O sistema distingue aluno de outro tipo de pessoa pelo formato do código?** Se sim, os códigos do outro tipo podem colidir com `AAAASSS`?
3. **O que exibir como "período/série"**, já que o Perseus só fornece o período letivo da matrícula?
4. **Indicador de status da API na interface:** o sistema tem ou deve ter um? Se sim, quais estados mostrar (ver seção 3.1: `ok`, `degraded`, `down`, inacessível) e quem deve vê-lo.
5. **Endereço do middleware em cada ambiente** e se haverá chave de API (qual header).
6. Se o sistema tinha uma regra para **"Sem Matrícula"**, como ela deve se comportar agora (aluno sem nenhuma matrícula no Perseus)?

---

## 8. Passo a passo

### Fase 0: preparação
- [ ] Criar uma branch dedicada (ex.: `feat/perseus-migration`). Não commitar direto na principal.
- [ ] Baixar e ler `openapi.json` da v2. Conferir se os endpoints da seção 2.2 continuam iguais.
- [ ] Confirmar que o middleware está acessível a partir do ambiente de desenvolvimento.

### Fase 1: inventário do legado
- [ ] Buscar todos os pontos de contato com o Lyceum:
  ```bash
  grep -rniE "lyceum|/api/v1|alunos/|pessoas/foto|codPessoa|situacaoDetalhe|nome_compl|nome_social|nome_curso|nome_serie" \
    --exclude-dir=node_modules --exclude-dir=dist --exclude-dir=.git .
  ```
- [ ] Buscar suposições sobre o formato da matrícula (seção 4):
  ```bash
  grep -rnE "length\s*[<>=!]=*\s*[0-9]+|\\\\d\{[0-9]+\}|maxLength|minLength|parseInt|Number\(|INTEGER|BIGINT|VARCHAR\(" \
    --exclude-dir=node_modules --exclude-dir=dist --exclude-dir=.git .
  ```
- [ ] Listar variáveis de ambiente, arquivos `docker-compose*` e `.env.example` com `LYCEUM_*`. **Conferir se os nomes batem com o que o código lê.** No Paperprint, o compose de produção passava `LYCEUM_API_URL`, mas o código lia `LYCEUM_BASE_URL`, e a chave nunca era enviada.
- [ ] Listar códigos de erro e textos de UI que citam "Lyceum".
- [ ] Fazer as perguntas da seção 7.

### Fase 2: cliente isolado do Perseus
- [ ] Criar um **cliente único e isolado** (ex.: `perseusClient`) com timeout, distinção entre "não encontrado" e "indisponível" (seção 3) e autenticação opcional por header.
- [ ] Normalizar o retorno para o formato interno do sistema (o resto do código não deve conhecer o JSON do Perseus).
- [ ] Configuração via ambiente, sem nada fixo no código:
  ```
  PERSEUS_BASE_URL=http://<host-middleware>:4000/api/v2
  PERSEUS_API_KEY=                 # vazio = não envia
  PERSEUS_API_KEY_HEADER=x-api-key
  PERSEUS_TIMEOUT_MS=8000
  ```
  Em Docker, `localhost` aponta para o próprio container. Use o IP ou host do middleware.

### Fase 3: trocar os consumidores
- [ ] Substituir cada uso do cliente Lyceum pelo novo cliente, aplicando o mapeamento da seção 2.3.
- [ ] Trocar a checagem de situação para comparar **códigos** (seção 5).
- [ ] Foto: adaptar para bytes binários. **Recomendado: carregar a foto de forma assíncrona, fora da resposta principal.** No Paperprint, a identificação esperava a foto, e separá-la deixou a tela instantânea.
- [ ] Indicador de status ou monitoramento: usar `GET /api/v2/health/dependencies` (seção 3.1), com o fallback para middlewares antigos.
- [ ] Healthcheck de container (Docker/Kubernetes) que dependa do middleware: usar `GET /api/v2/health`.
- [ ] Remover o cliente Lyceum e os tipos dele. Renomear códigos de erro (ex.: `LYCEUM_UNAVAILABLE` → `PERSEUS_UNAVAILABLE`) **no backend e no frontend juntos**.

### Fase 4: matrícula e colisões
- [ ] Corrigir cada suposição de formato encontrada na fase 1.
- [ ] Se houver detecção de tipo de pessoa pelo formato, implementar o resolvedor da seção 6.
- [ ] Garantir que a matrícula é texto de ponta a ponta: banco, API e UI.

### Fase 5: sincronização, contingência, configuração, documentação
- [ ] Workers de sincronização e jobs que reconsultam alunos: apontar para o novo cliente.
- [ ] Atualizar `.env.example`, `docker-compose*`, README e documento de requisitos. Trocar as referências ao Lyceum e registrar os formatos de matrícula.
- [ ] Textos de interface: trocar "Lyceum" por "Perseus" e revisar rótulos como "Matrícula".

### Fase 6: verificação (obrigatória)
Testar **contra o middleware real** antes de concluir. Não confie só no type-check.

| Caso | Como obter | Esperado |
|---|---|---|
| Veterano, 10 dígitos, `MAT` | `GET /api/v2/pessoas?perfil=A&codigoStatus=MAT&registrosPorPagina=5` | dados completos, uso liberado |
| Ingressante `AAAASSS` | mesma listagem, perfis com código `2027…` | dados completos |
| `PMA` (Pré-Matrícula) | perfil com matrícula `PMA` | conforme a decisão da seção 7 |
| Cancelado ou formado | `codigoStatus=CAN` ou `FOR` | bloqueado, com o texto da situação |
| Legado com zero à esquerda | perfil `000xxxx` | encontrado, **zero preservado** |
| Inexistente | ex.: `9999999` | "não encontrado" (não "indisponível") |
| Middleware fora do ar | apontar `PERSEUS_BASE_URL` para uma porta fechada | "indisponível", contingência acionada |
| Foto | `codigoPessoa` de alguém com `urlFoto` | bytes válidos (JPEG começa com `FF D8 FF`) |
| Health | `GET /api/v2/health/dependencies` | `ok` com latências; com o middleware parado, o indicador mostra "inacessível" |
| Colisão (se aplicável) | código de colaborador com 7 dígitos | resolvido como colaborador |

- [ ] Não use a listagem `GET /pessoas` para varrer a base em produção. Ela é paginada (máx. 50 por página) e cara. Use-a só para obter amostras de teste.
- [ ] **Não grave dados reais de alunos** (nomes, CPF, matrículas) em fixtures, logs de commit ou documentação.

---

## 9. Prompt de partida para o agente

Cole no agente, no repositório do sistema a migrar, junto com este arquivo:

```text
Vamos migrar este sistema da API do Lyceum (middleware FMC /api/v1) para a API do
Perseus (mesmo middleware, /api/v2). Leia por inteiro o guia MIGRATION_STEPS.md
anexo antes de qualquer alteração. A especificação OpenAPI ao vivo está em
http://<host-middleware>:4000/docs/v2/openapi.json.

1. Faça o inventário da Fase 1 e me apresente: pontos de contato com o Lyceum,
   suposições sobre o formato da matrícula e problemas de configuração.
2. Faça as perguntas da seção 7 que se aplicam a este sistema. Não presuma.
3. Só depois de eu responder, implemente as fases 2 a 5 numa branch dedicada.
4. Execute a verificação da Fase 6 contra o middleware real e me mostre os resultados.
```

---

## 10. Referência: implementação no Paperprint (TypeScript)

Trecho essencial, para adaptar à linguagem do sistema de destino:

```ts
const BASE_URL = (process.env.PERSEUS_BASE_URL ?? '').replace(/\/+$/, '');
const API_KEY = process.env.PERSEUS_API_KEY || '';
const API_KEY_HEADER = process.env.PERSEUS_API_KEY_HEADER || 'x-api-key';
const TIMEOUT_MS = Number(process.env.PERSEUS_TIMEOUT_MS) || 8000;

async function request(path: string): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      headers: API_KEY ? { [API_KEY_HEADER]: API_KEY } : {},
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new Error('PERSEUS_UNAVAILABLE');          // rede/timeout
  }
  if (res.status === 404) throw new Error('STUDENT_NOT_FOUND');
  if (!res.ok) throw new Error('PERSEUS_UNAVAILABLE'); // 400/502/503/504
  return res;
}

async function fetchData<T>(path: string): Promise<T> {
  const body = await (await request(path)).json();
  // "Sem resultados" também chega como HTTP 200 + success:false
  if (body.success === false || body.data == null) throw new Error('STUDENT_NOT_FOUND');
  return body.data as T;
}

export async function getStudent(registration: string) {
  const profile = await fetchData<{ codigo: string; codigoPessoa: number; nome?: string }>(
    `/pessoas/alunos/obter-por-codigo?codigo=${encodeURIComponent(registration)}`);
  const person = await fetchData<{ nome?: string; nomeCivil?: string; matriculas?: any[] }>(
    `/pessoas/obter-por-codigo?codigo=${profile.codigoPessoa}&perfil=A`);

  const enrollments = (person.matriculas ?? []).filter((m) => m.codigoAluno === profile.codigo);
  const byRecency = [...enrollments].sort((a, b) =>
    Date.parse(b.dataInicial ?? '') - Date.parse(a.dataInicial ?? '') || b.codigo - a.codigo);
  const current = byRecency.find((m) => ALLOWED.has(m.status?.codigo)) ?? byRecency[0] ?? null;

  const clean = (s?: string) => (s ?? '').replace(/\s+/g, ' ').trim();
  return {
    registration: profile.codigo,
    personCode: String(profile.codigoPessoa),
    name: clean(person.nome) || clean(person.nomeCivil) || clean(profile.nome),
    course: clean(current?.curso?.nome),
    period: clean(current?.periodo?.nome),
    status: current
      ? { code: current.status?.codigo ?? '', name: clean(current.status?.nome) }
      : { code: 'NONE', name: 'Sem Matrícula' },
  };
}

export async function getPhotoBase64(personCode: string) {
  const res = await request(`/pessoas/foto?codigo=${encodeURIComponent(personCode)}`);
  return Buffer.from(await res.arrayBuffer()).toString('base64');
}

// Status para indicadores: 'ok' | 'degraded' | 'down' | 'offline'
export async function getHealth() {
  let res: Response;
  try {
    res = await fetch(`${BASE_URL}/health/dependencies`, {
      headers: API_KEY ? { [API_KEY_HEADER]: API_KEY } : {},
      signal: AbortSignal.timeout(Math.max(TIMEOUT_MS, 7000)),
    });
  } catch {
    return { status: 'offline' as const };                 // middleware inacessível
  }
  if (res.status === 404) {                                // middleware antigo, sem health
    try { await request('/pessoas/alunos/obter-por-codigo?codigo=0'); } catch (e) {
      return { status: (e as Error).message === 'STUDENT_NOT_FOUND' ? 'ok' as const : 'offline' as const };
    }
    return { status: 'ok' as const };
  }
  const body = await res.json().catch(() => null);         // 200 (ok/degraded) ou 503 (down)
  if (!body) return { status: 'offline' as const };
  return { status: body.status as 'ok' | 'degraded' | 'down', checks: body.checks };
}
```

`ALLOWED` é o conjunto de códigos de status decidido na seção 7 (no Paperprint: `new Set(['MAT', 'PMA'])`).
