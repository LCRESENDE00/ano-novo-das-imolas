# Ano Novo das Imolas

Site da festa de Ano Novo: os convidados confirmam presença, dizem o que vão levar, montam a lista de bebidas, mandam fotos e sugestões. Site estático (HTML, CSS e JavaScript puro), sem etapa de build, pronto para publicar com GitHub Pages.

## Seções

- **Bebidas** — a pessoa escolhe a loja, vê as bebidas com preço, monta o carrinho e o site soma o total. Só o organizador vê os pedidos. Nada é comprado pelo site.
- **Presença e convidados** — nome, se vai ou não, e os convidados. O telefone do convidado é opcional e só é aceito com a caixa de autorização marcada.
- **Comidas** — o que cada um leva, em lista pública e em ordem alfabética, com aviso quando o prato já está na lista.
- **Fotos** — JPG, PNG ou WebP, com prévia e remoção antes do envio. A foto só entra na galeria depois que o organizador aprova.
- **Sugestões** — mensagem com nome opcional.
- **Pagamento por Pix** — aviso da taxa por pessoa, nome de quem recebe, código Pix copia e cola com botão de copiar e QR code. O site só mostra o código: não cobra nem confirma pagamento.
- **Premiação das 3 Pessoas do Ano** — texto e campeões vêm de `config.js`.
- **Área do organizador** (`admin.html`) — lista de compra somada por loja, total por pessoa, presenças, convidados, comidas, sugestões e fotos, com pesquisa, filtros e exportação em CSV.

## Arquivos

| Arquivo | Para que serve |
| --- | --- |
| `config.js` | Tudo o que o organizador preenche |
| `index.html`, `script.js` | Página dos convidados |
| `admin.html`, `admin.js` | Área do organizador |
| `dados.js` | Conversa com o banco (ou guarda no aparelho, no modo demonstração) |
| `styles.css` | Visual das duas páginas |
| `pix-qrcode.svg` | QR code do Pix configurado em `config.js` |
| `fotos/` | Fotos e vídeos da turma listados em `config.js` |
| `supabase/schema.sql` | Tabelas e regras de acesso do banco |

## Personalizar

Edite `config.js`:

1. **Festa** — `festa.data`, `festa.horario`, `festa.local` e `festa.recado`. Campo vazio aparece como "A confirmar".
2. **Lojas** — `lojas`, com `id`, nome e endereço de cada uma. O `id` liga a loja aos produtos do catálogo.
3. **Pagamento** — `pagamento.taxa` (valor por pessoa; 0 esconde o aviso), `pagamento.taxaPara` e `pagamento.pixCopiaECola` (código gerado no app do banco; vazio esconde a seção). O nome de quem recebe é lido do próprio código. Ao trocar o código, gere de novo o `pix-qrcode.svg`.
4. **Fotos e vídeos da turma** — `turma`, com o arquivo (pasta `fotos/`), uma descrição e onde aparece: `mural` (faixa abaixo do topo) ou o id de uma seção. Só coloque imagem de quem topou aparecer, porque o site é aberto. Cada vídeo `.mp4` precisa de uma capa com o mesmo nome em `.jpg`, que aparece quando o celular não toca o vídeo sozinho.
5. **Premiação** — `premiacao.comoFunciona` (como a escolha será feita) e `premiacao.vencedores` (três nomes; vazio aparece como "A revelar").
6. **Cores** — variáveis no início de `styles.css` (`--amarelo`, `--rosa` etc.).

Depois de mudar `config.js`, `script.js`, `dados.js` ou `styles.css`, aumente o número em `?v=` no `index.html`. Sem isso, um celular que abriu o site há pouco continua com o arquivo antigo por até 10 minutos.

## Banco de dados e acesso do organizador

O site é estático, então os envios precisam de um banco. A solução usada é o [Supabase](https://supabase.com) (Postgres, login e armazenamento de fotos), chamado direto do navegador com `fetch`, sem biblioteca extra.

Todas as tabelas, a função e a visão criadas por este site têm o prefixo `festa_`, para conviver com outras tabelas que já existam no mesmo projeto do Supabase sem alterar nenhuma.

1. Crie um projeto no Supabase.
2. No **SQL Editor**, cole e rode o arquivo `supabase/schema.sql` inteiro.
3. Em **Authentication > Users**, crie o usuário do organizador (e-mail e senha). Aproveite e desative o cadastro de novos usuários nas configurações de login.
4. De volta ao SQL Editor, libere o painel para esse usuário:
   ```sql
   insert into public.festa_admins (user_id)
   select id from auth.users where email = 'seu-email@exemplo.com';
   ```
5. Nas configurações de API do projeto, copie a **URL do projeto** e a **chave pública** (publishable, ou anon nas contas antigas) para `config.js`:
   ```js
   supabase: {
     url: "https://xxxxxxxx.supabase.co",
     chavePublica: "sb_publishable_...",
     bucketFotos: "fotos-ano-novo",
   },
   ```

A chave pública pode ficar no código: ela só identifica o projeto. Quem protege os dados são as regras do `schema.sql`. **Nunca** coloque no repositório a chave secreta (secret / service_role) nem a senha do organizador.

### Quem enxerga o quê

| Dado | Convidado (sem login) | Organizador (com login) |
| --- | --- | --- |
| Pedidos de bebida, presenças, convidados, telefones, sugestões | só envia | lê |
| Catálogo de bebidas (produtos e preços) | lê | lê |
| Comidas | envia e lê | lê |
| Fotos | envia; vê as aprovadas | lê, aprova e remove |

Os telefones nunca aparecem na página pública. O site não adiciona ninguém a grupos nem envia mensagens: o organizador usa a lista de convidados do painel e faz isso manualmente.

### Catálogo de bebidas

Os produtos ficam na tabela `festa_produtos`: loja, nome, preço, unidade de venda, categoria e link. Eles foram copiados das páginas públicas das duas lojas, só os que estavam disponíveis no dia. O site não busca preços ao vivo: o preço mostrado é o do dia da cópia, e essa data aparece embaixo da lista. Para atualizar, é preciso copiar de novo e regravar a tabela.

### Modo demonstração

Com `supabase.url` e `supabase.chavePublica` vazios, o site mostra um aviso, usa meia dúzia de produtos de exemplo com preços fictícios e guarda os envios só no navegador de quem preencheu, e o painel abre sem senha. Serve para ver o site funcionando antes de configurar o banco. Não publique para os convidados nesse modo.

## Rodar localmente

```bash
python3 -m http.server 8000
```

Abra `http://localhost:8000`.
