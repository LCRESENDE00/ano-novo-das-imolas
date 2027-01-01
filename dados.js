/* =========================================================
   Ano Novo das Imolas — camada de dados
   Fala com o Supabase (REST, Auth e Storage) usando fetch puro.
   Sem configuração, cai no modo demonstração (localStorage).
   ========================================================= */

const Dados = (function () {
  "use strict";

  const sb = CONFIG.supabase;
  const modoDemo = !sb.url || !sb.chavePublica;
  const base = sb.url.replace(/\/+$/, "");
  const bucket = sb.bucketFotos;
  const bucketComprovantes = sb.bucketComprovantes || "comprovantes-ano-novo"; // privado: só o organizador abre
  const rest = (tabela) => "/rest/v1/festa_" + tabela; // tudo no banco tem o prefixo "festa_"
  const CHAVE_SESSAO = "imolas:sessao-admin";

  const SEM_CONEXAO = "Sem conexão. Confira a internet e tente de novo.";
  const FALHA_GERAL = "Não deu para concluir agora. Tente de novo em instantes.";
  const SESSAO_EXPIRADA = "Sua sessão expirou. Entre de novo.";

  // Identificador gerado no navegador: reenviar o mesmo registro não duplica nada.
  const novoId = () =>
    crypto.randomUUID
      ? crypto.randomUUID()
      : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) =>
          (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16)
        );

  // Palavras da busca: minúsculas, sem acento e só letras e números (a coluna "busca" segue o mesmo padrão).
  const palavras = (termo) =>
    termo.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).slice(0, 6);

  /* ---------- Sessão do administrador ---------- */
  const lerSessao = () => JSON.parse(sessionStorage.getItem(CHAVE_SESSAO) || "null");
  const gravarSessao = (resposta) =>
    sessionStorage.setItem(
      CHAVE_SESSAO,
      JSON.stringify({
        token: resposta.access_token,
        renovacao: resposta.refresh_token,
        expiraEm: Date.now() + resposta.expires_in * 1000,
      })
    );
  const limparSessao = () => sessionStorage.removeItem(CHAVE_SESSAO);

  async function chamar(caminho, opcoes) {
    try {
      return await fetch(base + caminho, opcoes);
    } catch (erro) {
      throw new Error(SEM_CONEXAO);
    }
  }

  async function autenticar(tipo, corpo) {
    const resposta = await chamar("/auth/v1/token?grant_type=" + tipo, {
      method: "POST",
      headers: { apikey: sb.chavePublica, "Content-Type": "application/json" },
      body: JSON.stringify(corpo),
    });
    if (!resposta.ok) return false;
    gravarSessao(await resposta.json());
    return true;
  }

  async function tokenAdmin() {
    const sessao = lerSessao();
    if (!sessao) throw new Error(SESSAO_EXPIRADA);
    if (sessao.expiraEm - Date.now() > 60000) return sessao.token;
    if (await autenticar("refresh_token", { refresh_token: sessao.renovacao })) return lerSessao().token;
    limparSessao();
    throw new Error(SESSAO_EXPIRADA);
  }

  // Convidado: a chave pública vai nos dois cabeçalhos. Admin: o token da sessão.
  async function pedir(caminho, { metodo = "GET", corpo, tipo, admin = false, extras = {} } = {}) {
    const token = admin ? await tokenAdmin() : sb.chavePublica;
    const cabecalhos = { apikey: sb.chavePublica, Authorization: "Bearer " + token, ...extras };
    if (tipo) cabecalhos["Content-Type"] = tipo;
    const resposta = await chamar(caminho, { method: metodo, headers: cabecalhos, body: corpo });
    if (admin && resposta.status === 401) {
      limparSessao();
      throw new Error(SESSAO_EXPIRADA);
    }
    return resposta;
  }

  const exigirOk = (resposta) => {
    if (resposta.ok) return resposta;
    throw new Error(
      resposta.status === 401 || resposta.status === 403
        ? "Sem permissão para isso. Avise o organizador."
        : FALHA_GERAL
    );
  };

  /* ---------- Telefones: um por pessoa na lista ---------- */
  // Só dígitos, sem o 55 do país nem o 0 da operadora. O banco faz a mesma conta.
  function normalizarTelefone(valor) {
    const d = String(valor || "").replace(/\D/g, "");
    if (/^55\d{10,11}$/.test(d)) return d.slice(2);
    if (/^0\d{10,11}$/.test(d)) return d.slice(1);
    return d;
  }
  const telefonesDaPresenca = (r) =>
    [r.telefone, ...(r.vai ? (r.convidados || []).map((c) => c.telefone) : [])].filter(Boolean).map(normalizarTelefone);

  function erroDeTelefone(tipo, telefone) {
    const erro = new Error(
      tipo === "repetido"
        ? "Esse telefone já está na lista. Cada pessoa entra uma vez só."
        : "Confira o telefone: use o número com DDD."
    );
    erro.telefone = normalizarTelefone(telefone);
    return erro;
  }

  /* ---------- Votação ---------- */
  const MOTIVOS_VOTO = {
    voto_sem_presenca: "Esse telefone não está na lista de presença. Use o mesmo número com que você confirmou.",
    voto_em_si: "Você não pode votar em você mesmo. Escolha outra pessoa.",
    voto_repetido: "Esse telefone já votou. Cada pessoa vota uma vez só.",
    voto_candidato_invalido: "Essa pessoa não está mais na lista. Recarregue a página e escolha de novo.",
  };
  function erroDeVoto(codigo) {
    const erro = new Error(MOTIVOS_VOTO[codigo]);
    erro.codigo = codigo;
    return erro;
  }

  /* ---------- Supabase ---------- */
  const supabase = {
    async inserir(tabela, linhas) {
      const resposta = await pedir(rest(tabela), {
        metodo: "POST",
        corpo: JSON.stringify(linhas),
        tipo: "application/json",
        extras: { Prefer: "return=minimal" },
      });
      if (resposta.status === 409) return; // mesmo id já recebido: reenvio acidental
      if (resposta.status === 400) {
        const corpo = await resposta.json().catch(() => ({}));
        const motivo = /^telefone_(repetido|invalido):(.*)$/.exec(corpo.message || "");
        if (motivo) throw erroDeTelefone(motivo[1], motivo[2]);
      }
      exigirOk(resposta);
    },

    // Só os nomes de quem vai e dos convidados; telefones ficam no banco.
    async listarConfirmados() {
      const resposta = await pedir("/rest/v1/rpc/festa_confirmados", { metodo: "POST", corpo: "{}", tipo: "application/json" });
      return exigirOk(resposta).json();
    },

    /* Votação anônima */
    async candidatos() {
      return exigirOk(await pedir("/rest/v1/rpc/festa_candidatos", { metodo: "POST", corpo: "{}", tipo: "application/json" })).json();
    },
    async votar(telefone, candidato) {
      const resposta = await pedir("/rest/v1/rpc/festa_votar", { metodo: "POST", corpo: JSON.stringify({ telefone, candidato }), tipo: "application/json" });
      if (resposta.status === 400) {
        const corpo = await resposta.json().catch(() => ({}));
        if (MOTIVOS_VOTO[corpo.message]) throw erroDeVoto(corpo.message);
      }
      exigirOk(resposta);
    },
    async podio() {
      const [lugares, total] = await Promise.all([
        pedir("/rest/v1/rpc/festa_podio", { metodo: "POST", corpo: "{}", tipo: "application/json" }).then((r) => exigirOk(r).json()),
        pedir("/rest/v1/rpc/festa_total_votos", { metodo: "POST", corpo: "{}", tipo: "application/json" }).then((r) => exigirOk(r).json()),
      ]);
      return { lugares, total: Number(total) };
    },

    async listar(tabela, { apenasAprovadas = false, admin = false } = {}) {
      const filtro = apenasAprovadas ? "&aprovada=eq.true" : "";
      const resposta = await pedir(rest(tabela) + "?select=*&order=criado_em.desc" + filtro, { admin });
      return exigirOk(resposta).json();
    },

    // Catálogo de uma loja, em páginas; pede um item a mais para saber se há próxima página.
    async listarProdutos({ loja, termo = "", categoria = "", deslocamento = 0, limite = 30 }) {
      const filtros = ["loja=eq." + loja];
      palavras(termo).forEach((palavra) => filtros.push("busca=ilike.*" + palavra + "*"));
      if (categoria) filtros.push("categoria=eq." + encodeURIComponent(categoria));
      const resposta = await pedir(
        rest("produtos") + "?select=id,loja,nome,preco,unidade,link&" + filtros.join("&") +
          "&order=nome.asc&limit=" + (limite + 1) + "&offset=" + deslocamento
      );
      const linhas = await exigirOk(resposta).json();
      return { itens: linhas.slice(0, limite), temMais: linhas.length > limite };
    },

    // Categorias de cada loja, com quantidade e data da última cópia de preços.
    async resumoCatalogo() {
      return exigirOk(await pedir(rest("catalogo_resumo") + "?select=*&order=categoria.asc")).json();
    },

    async atualizar(tabela, id, campos) {
      exigirOk(
        await pedir(rest(tabela) + "?id=eq." + id, {
          metodo: "PATCH",
          corpo: JSON.stringify(campos),
          tipo: "application/json",
          admin: true,
        })
      );
    },

    async remover(tabela, id) {
      exigirOk(await pedir(rest(tabela) + "?id=eq." + id, { metodo: "DELETE", admin: true }));
    },

    async guardarFoto(caminho, arquivo) {
      const resposta = await pedir("/storage/v1/object/" + bucket + "/" + caminho, {
        metodo: "POST",
        corpo: arquivo,
        tipo: arquivo.type,
      });
      if (resposta.ok) return;
      const corpo = await resposta.json().catch(() => ({}));
      // Arquivo já recebido numa tentativa anterior: segue para o registro da foto.
      if (resposta.status === 409 || String(corpo.statusCode) === "409") return;
      exigirOk(resposta);
    },

    urlFoto: (caminho) => base + "/storage/v1/object/public/" + bucket + "/" + caminho,

    // Comprovante de Pix: o convidado envia, mas só a sessão do organizador consegue abrir.
    async guardarComprovante(caminho, arquivo) {
      const resposta = await pedir("/storage/v1/object/" + bucketComprovantes + "/" + caminho, {
        metodo: "POST",
        corpo: arquivo,
        tipo: arquivo.type,
      });
      if (resposta.ok) return;
      const corpo = await resposta.json().catch(() => ({}));
      if (resposta.status === 409 || String(corpo.statusCode) === "409") return; // já recebido numa tentativa anterior
      exigirOk(resposta);
    },
    async abrirComprovante(caminho) {
      const resposta = await pedir("/storage/v1/object/authenticated/" + bucketComprovantes + "/" + caminho, { admin: true });
      return URL.createObjectURL(await exigirOk(resposta).blob());
    },
    async apagarComprovante(caminho) {
      exigirOk(await pedir("/storage/v1/object/" + bucketComprovantes + "/" + caminho, { metodo: "DELETE", admin: true }));
    },

    async apagarFoto(caminho) {
      exigirOk(await pedir("/storage/v1/object/" + bucket + "/" + caminho, { metodo: "DELETE", admin: true }));
    },

    async entrar(email, senha) {
      if (!(await autenticar("password", { email, password: senha }))) {
        throw new Error("E-mail ou senha incorretos.");
      }
      const resposta = await pedir("/rest/v1/rpc/festa_eh_admin", {
        metodo: "POST",
        corpo: "{}",
        tipo: "application/json",
        admin: true,
      });
      if (!resposta.ok || (await resposta.json()) !== true) {
        limparSessao();
        throw new Error("Esta conta não tem acesso de administrador.");
      }
    },

    async sair() {
      const sessao = lerSessao();
      limparSessao();
      if (!sessao) return;
      try {
        await fetch(base + "/auth/v1/logout", {
          method: "POST",
          headers: { apikey: sb.chavePublica, Authorization: "Bearer " + sessao.token },
        });
      } catch (erro) {
        /* sessão local já foi apagada */
      }
    },

    temSessao: () => lerSessao() !== null,
  };

  /* ---------- Modo demonstração (dados só neste aparelho) ---------- */
  const PREFIXO = "imolas-demo:";
  const ler = (nome, vazio) => JSON.parse(localStorage.getItem(PREFIXO + nome) || vazio);
  const gravar = (nome, valor) => localStorage.setItem(PREFIXO + nome, JSON.stringify(valor));

  function miniatura(arquivo) {
    return new Promise((resolver, rejeitar) => {
      const imagem = new Image();
      const endereco = URL.createObjectURL(arquivo);
      imagem.onload = () => {
        const escala = Math.min(1, 480 / Math.max(imagem.width, imagem.height));
        const tela = document.createElement("canvas");
        tela.width = Math.round(imagem.width * escala);
        tela.height = Math.round(imagem.height * escala);
        tela.getContext("2d").drawImage(imagem, 0, 0, tela.width, tela.height);
        URL.revokeObjectURL(endereco);
        resolver(tela.toDataURL("image/jpeg", 0.7));
      };
      imagem.onerror = () => rejeitar(new Error("Não deu para ler esta imagem."));
      imagem.src = endereco;
    });
  }

  // Sem banco configurado, o catálogo traz só alguns produtos de exemplo, com preços fictícios.
  function produtosDemo() {
    const guardados = ler("produtos", "null");
    if (guardados) return guardados;
    const exemplos = [
      ["verdemar", "Refrigerante de exemplo 2 l", 9.5, "Refrigerantes", "un"],
      ["verdemar", "Água mineral de exemplo 1,5 l", 3.2, "Águas", "un"],
      ["verdemar", "Vodka de exemplo 1 l", 39.9, "Destilados", "un"],
      ["verdemar", "Cerveja pilsen de exemplo 473 ml", 6.3, "Cervejas", "un"],
      ["verdemar", "Cerveja IPA de exemplo 600 ml", 23.9, "Cervejas", "un"],
      ["verdemar", "Espumante de exemplo 750 ml", 59.9, "Vinhos e espumantes", "un"],
    ];
    return exemplos.map(([loja, nome, preco, categoria, unidade], i) => ({
      id: loja + ":exemplo-" + i, loja, nome, preco, categoria, unidade, link: null,
      busca: palavras(nome).join(" "),
    }));
  }

  const demo = {
    async inserir(tabela, linhas) {
      const atuais = ler(tabela, "[]");
      const ids = new Set(atuais.map((linha) => linha.id));
      if (tabela === "presencas") {
        const usados = new Set();
        atuais.forEach((r) => telefonesDaPresenca(r).forEach((f) => usados.add(f)));
        linhas.filter((linha) => !ids.has(linha.id)).forEach((linha) => {
          telefonesDaPresenca(linha).forEach((f) => {
            if (usados.has(f)) throw erroDeTelefone("repetido", f);
            usados.add(f);
          });
        });
      }
      linhas
        .filter((linha) => !ids.has(linha.id))
        .forEach((linha) => atuais.unshift({ ...linha, criado_em: new Date().toISOString() }));
      gravar(tabela, atuais);
    },
    async candidatos() {
      return ler("presencas", "[]").filter((r) => r.vai).flatMap((r) => [
        { id: "p:" + r.id, nome: r.nome },
        ...(r.convidados || []).map((c, i) => ({ id: "c:" + r.id + ":" + i, nome: c.nome })).filter((c) => c.nome),
      ]);
    },
    async votar(telefone, candidato) {
      const fone = normalizarTelefone(telefone);
      let eu = null;
      ler("presencas", "[]").filter((r) => r.vai).forEach((r) => {
        if (normalizarTelefone(r.telefone) === fone) eu = "p:" + r.id;
        (r.convidados || []).forEach((c, i) => { if (normalizarTelefone(c.telefone) === fone) eu = "c:" + r.id + ":" + i; });
      });
      if (!eu) throw erroDeVoto("voto_sem_presenca");
      if (eu === candidato) throw erroDeVoto("voto_em_si");
      if (!(await this.candidatos()).some((k) => k.id === candidato)) throw erroDeVoto("voto_candidato_invalido");
      const votantes = ler("votantes", "[]");
      if (votantes.includes(fone)) throw erroDeVoto("voto_repetido");
      gravar("votantes", [...votantes, fone]);
      gravar("votos", [...ler("votos", "[]"), candidato]);
    },
    async podio() {
      const nomes = Object.fromEntries((await this.candidatos()).map((k) => [k.id, k.nome]));
      const contagem = {};
      ler("votos", "[]").forEach((id) => { if (nomes[id]) contagem[nomes[id]] = (contagem[nomes[id]] || 0) + 1; });
      const lugares = Object.entries(contagem)
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "pt-BR"))
        .slice(0, 3)
        .map(([nome, votos], i) => ({ lugar: i + 1, nome, votos }));
      return { lugares, total: ler("votos", "[]").length };
    },
    async listarConfirmados() {
      return ler("presencas", "[]").filter((r) => r.vai).flatMap((r) => [
        { nome: r.nome, convidado_de: null },
        ...(r.convidados || []).filter((c) => c.nome).map((c) => ({ nome: c.nome, convidado_de: r.nome })),
      ]);
    },
    async listar(tabela, { apenasAprovadas = false } = {}) {
      const linhas = ler(tabela, "[]");
      return apenasAprovadas ? linhas.filter((linha) => linha.aprovada === true) : linhas;
    },
    async listarProdutos({ loja, termo = "", categoria = "", deslocamento = 0, limite = 30 }) {
      const termos = palavras(termo);
      const linhas = produtosDemo()
        .filter((p) => p.loja === loja && (!categoria || p.categoria === categoria) && termos.every((t) => p.busca.includes(t)))
        .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
      return { itens: linhas.slice(deslocamento, deslocamento + limite), temMais: linhas.length > deslocamento + limite };
    },
    async resumoCatalogo() {
      const grupos = {};
      produtosDemo().forEach((p) => {
        const chave = p.loja + "|" + p.categoria;
        grupos[chave] = grupos[chave] || { loja: p.loja, categoria: p.categoria, quantidade: 0, atualizado_em: null };
        grupos[chave].quantidade++;
      });
      return Object.values(grupos);
    },
    async atualizar(tabela, id, campos) {
      gravar(tabela, ler(tabela, "[]").map((linha) => (linha.id === id ? { ...linha, ...campos } : linha)));
    },
    async remover(tabela, id) {
      gravar(tabela, ler(tabela, "[]").filter((linha) => linha.id !== id));
    },
    async guardarFoto(caminho, arquivo) {
      const arquivos = ler("arquivos", "{}");
      arquivos[caminho] = await miniatura(arquivo);
      gravar("arquivos", arquivos);
    },
    urlFoto: (caminho) => ler("arquivos", "{}")[caminho] || "",
    async guardarComprovante(caminho, arquivo) {
      const arquivos = ler("arquivos", "{}");
      arquivos[caminho] = arquivo.type === "application/pdf"
        ? await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(arquivo); })
        : await miniatura(arquivo);
      gravar("arquivos", arquivos);
    },
    async abrirComprovante(caminho) {
      return ler("arquivos", "{}")[caminho] || "";
    },
    async apagarComprovante(caminho) {
      const arquivos = ler("arquivos", "{}");
      delete arquivos[caminho];
      gravar("arquivos", arquivos);
    },
    async apagarFoto(caminho) {
      const arquivos = ler("arquivos", "{}");
      delete arquivos[caminho];
      gravar("arquivos", arquivos);
    },
    async entrar() {},
    async sair() {},
    temSessao: () => true,
  };

  return { modoDemo, novoId, normalizarTelefone, ...(modoDemo ? demo : supabase) };
})();
