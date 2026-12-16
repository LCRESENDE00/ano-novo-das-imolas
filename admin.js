/* =========================================================
   Ano Novo das Imolas — área do administrador
   Consulta, pesquisa, filtro e exportação do que os convidados enviaram.
   ========================================================= */

(function () {
  "use strict";

  const $ = (sel, ctx = document) => ctx.querySelector(sel);
  const $$ = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));

  function el(tag, props = {}, filhos = []) {
    const no = document.createElement(tag);
    Object.entries(props).forEach(([chave, valor]) => {
      if (chave === "class") no.className = valor;
      else if (chave === "text") no.textContent = valor;
      else if (chave in no) no[chave] = valor;
      else no.setAttribute(chave, valor);
    });
    filhos.forEach((filho) => filho && no.appendChild(filho));
    return no;
  }

  const normalizar = (texto) =>
    String(texto).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
  const dataHora = (iso) => new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
  const ehLink = (texto) => /^https?:\/\/\S+$/.test(texto);
  const plural = (n, um, varios) => n + " " + (n === 1 ? um : varios);
  const moeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
  const nomeDaLoja = (id) => (CONFIG.lojas.find((loja) => loja.id === id) || { nome: id }).nome;

  /* ---------- O que cada aba mostra ----------
     montar(registros, filtro) devolve { colunas, linhas, resumo? };
     cada linha é uma lista de textos, na ordem das colunas.
     comRemocao(linha, rotulo, acao) liga um botão "Remover" à linha (não vai para o CSV). */
  function comRemocao(linha, rotulo, acao) {
    linha.remocao = { rotulo, acao };
    return linha;
  }
  const ABAS = {
    bebidas: {
      titulo: "Bebidas",
      tabela: "bebidas",
      cor: "cor-amarelo",
      filtros: [["compra", "Lista de compra"], ["pessoas", "Total por pessoa"], ["itens", "Item por item"]],
      montar(registros, filtro) {
        const subtotal = (r) => r.quantidade * Number(r.preco_unitario);
        const total = registros.reduce((soma, r) => soma + subtotal(r), 0);
        const porLoja = CONFIG.lojas
          .map((loja) => [loja.nome, registros.filter((r) => r.loja === loja.id).reduce((soma, r) => soma + subtotal(r), 0)])
          .filter(([, valor]) => valor > 0)
          .map(([nome, valor]) => nome + " " + moeda.format(valor));
        const resumo = "Total " + moeda.format(total) + (porLoja.length > 1 ? " (" + porLoja.join(" + ") + ")" : "");

        if (filtro === "itens") {
          return {
            colunas: ["Loja", "Produto", "Quantidade", "Preço unitário", "Subtotal", "Quem pediu", "Observação", "Enviado em"],
            linhas: registros.map((r) => comRemocao([
              nomeDaLoja(r.loja), r.produto, r.quantidade, moeda.format(r.preco_unitario), moeda.format(subtotal(r)),
              r.nome_pessoa, r.observacao, dataHora(r.criado_em),
            ], "Remover item", () => Dados.remover("bebidas", r.id))),
            resumo,
          };
        }

        if (filtro === "pessoas") {
          const pessoas = new Map();
          registros.forEach((r) => {
            const chave = normalizar(r.nome_pessoa);
            if (!pessoas.has(chave)) pessoas.set(chave, { nome: r.nome_pessoa, unidades: 0, total: 0, ids: [] });
            pessoas.get(chave).ids.push(r.id);
            pessoas.get(chave).unidades += r.quantidade;
            pessoas.get(chave).total += subtotal(r);
          });
          return {
            colunas: ["Pessoa", "Bebidas", "Total"],
            linhas: Array.from(pessoas.values())
              .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))
              .map((p) => comRemocao([p.nome, p.unidades, moeda.format(p.total)], "Remover pedido inteiro", async () => {
                for (const id of p.ids) await Dados.remover("bebidas", id);
              })),
            resumo,
          };
        }

        // Lista de compra: um produto por linha, somando os pedidos de todo mundo.
        const grupos = new Map();
        registros.forEach((r) => {
          const chave = r.loja + "|" + (r.produto_id || normalizar(r.produto));
          if (!grupos.has(chave)) grupos.set(chave, { loja: r.loja, produto: r.produto, preco: r.preco_unitario, link: r.link, quantidade: 0, subtotal: 0, pedidos: [], ids: [] });
          const grupo = grupos.get(chave);
          grupo.quantidade += r.quantidade;
          grupo.subtotal += subtotal(r);
          grupo.pedidos.push(r.nome_pessoa + " (" + r.quantidade + ")");
          grupo.ids.push(r.id);
        });
        const lista = Array.from(grupos.values()).sort(
          (a, b) => nomeDaLoja(a.loja).localeCompare(nomeDaLoja(b.loja), "pt-BR") || a.produto.localeCompare(b.produto, "pt-BR")
        );
        return {
          colunas: ["Loja", "Produto", "Quantidade", "Preço unitário", "Subtotal", "Quem pediu", "Link"],
          linhas: lista.map((g) => comRemocao(
            [nomeDaLoja(g.loja), g.produto, g.quantidade, moeda.format(g.preco), moeda.format(g.subtotal), g.pedidos.join(", "), g.link],
            "Remover dos pedidos",
            async () => { for (const id of g.ids) await Dados.remover("bebidas", id); }
          )),
          resumo: plural(lista.reduce((soma, g) => soma + g.quantidade, 0), "unidade", "unidades") + ". " + resumo,
        };
      },
    },

    presencas: {
      titulo: "Presenças",
      tabela: "presencas",
      cor: "cor-rosa",
      filtros: [["todas", "Todas as respostas"], ["sim", "Só quem vai"], ["nao", "Só quem não vai"]],
      montar(registros, filtro) {
        const vao = registros.filter((r) => r.vai);
        const acompanhantes = vao.reduce((soma, r) => soma + r.convidados.length, 0);
        return {
          colunas: ["Nome", "Telefone", "Vai?", "Topa o grupo de WhatsApp", "Convidados", "Respondido em"],
          linhas: registros
            .filter((r) => filtro === "todas" || r.vai === (filtro === "sim"))
            .map((r) => comRemocao(
              [r.nome, r.telefone || "", r.vai ? "Sim" : "Não", r.grupo ? "Sim" : "Não", r.vai ? r.convidados.map((c) => c.nome).join(", ") : "", dataHora(r.criado_em)],
              r.vai && r.convidados.length ? "Remover pessoa e convidados" : "Remover pessoa",
              () => Dados.remover("presencas", r.id)
            )),
          resumo:
            plural(vao.length + acompanhantes, "pessoa confirmada", "pessoas confirmadas") +
            " (" + plural(vao.length, "resposta", "respostas") + " + " + plural(acompanhantes, "convidado", "convidados") + ")",
        };
      },
    },

    convidados: {
      titulo: "Convidados",
      tabela: "presencas",
      cor: "cor-rosa",
      filtros: [["todos", "Todos os convidados"], ["com", "Topa o grupo"], ["sem", "Não topa o grupo"]],
      montar(registros, filtro) {
        const linhas = [];
        registros.filter((r) => r.vai).forEach((r) =>
          r.convidados.forEach((c, posicao) => {
            if (filtro === "com" && !c.consentimento) return;
            if (filtro === "sem" && c.consentimento) return;
            linhas.push(comRemocao([c.nome, c.telefone || "", c.consentimento ? "Sim" : "Não", r.nome], "Remover convidado", () =>
              Dados.atualizar("presencas", r.id, { convidados: r.convidados.filter((_, i) => i !== posicao) })
            ));
          })
        );
        return { colunas: ["Convidado", "Telefone", "Topa o grupo de WhatsApp", "Convidado por"], linhas };
      },
    },

    comidas: {
      titulo: "Comidas",
      tabela: "comidas",
      cor: "cor-verde",
      filtros: [["todas", "Todas as comidas"]],
      montar: (registros) => ({
        colunas: ["Comida", "Quantidade ou observação", "Quem leva", "Enviado em"],
        linhas: registros.map((r) =>
          comRemocao([r.comida, r.detalhe, r.nome_pessoa, dataHora(r.criado_em)], "Remover comida", () => Dados.remover("comidas", r.id))
        ),
      }),
    },

    sugestoes: {
      titulo: "Sugestões",
      tabela: "sugestoes",
      cor: "cor-laranja",
      filtros: [["todas", "Todas as sugestões"], ["com-nome", "Com nome"], ["anonimas", "Sem nome"]],
      montar: (registros, filtro) => ({
        colunas: ["Sugestão", "Nome", "Enviado em"],
        linhas: registros
          .filter((r) => filtro === "todas" || Boolean(r.nome) === (filtro === "com-nome"))
          .map((r) => comRemocao([r.mensagem, r.nome, dataHora(r.criado_em)], "Remover sugestão", () => Dados.remover("sugestoes", r.id))),
      }),
    },

    fotos: {
      titulo: "Fotos",
      tabela: "fotos",
      cor: "cor-azul",
      filtros: [["pendentes", "Aguardando aprovação"], ["aprovadas", "Aprovadas (na galeria)"], ["todas", "Todas as fotos"]],
    },

    comprovantes: {
      titulo: "Comprovantes do Pix",
      tabela: "comprovantes",
      cor: "cor-verde",
      filtros: [["todos", "Todos os comprovantes"]],
    },
  };

  let abaAtual = "bebidas";
  let registros = [];
  let exibido = { colunas: [], linhas: [] };

  const busca = $("#busca");
  const filtro = $("#filtro");
  const resultado = $("#resultado");

  function avisar(mensagem) {
    $("#erro-admin").textContent = mensagem;
    $("#erro-admin").hidden = !mensagem;
  }

  /* ---------- Tabelas ---------- */
  function celula(valor, rotulo) {
    const texto = valor === null || valor === undefined ? "" : String(valor);
    const td = el("td", { "data-label": rotulo });
    const partes = texto.split(/\s+/).filter(Boolean);
    if (partes.length && partes.every(ehLink)) {
      partes.forEach((link) => td.append(el("a", { href: link, target: "_blank", rel: "noopener", text: link }), " "));
    } else {
      td.textContent = texto;
    }
    return td;
  }

  function desenharTabela() {
    const aba = ABAS[abaAtual];
    const montado = aba.montar(registros, filtro.value);
    const termo = normalizar(busca.value);
    const linhas = montado.linhas.filter((linha) => !termo || normalizar(linha.join(" ")).includes(termo));
    exibido = { colunas: montado.colunas, linhas };

    resultado.textContent = "";
    $("#contagem").textContent =
      linhas.length + " de " + plural(montado.linhas.length, "registro", "registros") + (montado.resumo ? ". " + montado.resumo + "." : "");
    if (!linhas.length) {
      resultado.appendChild(
        el("p", { class: "empty", text: montado.linhas.length ? "Nada encontrado com essa pesquisa." : "Ninguém enviou nada aqui ainda." })
      );
      return;
    }
    const temRemocao = linhas.some((linha) => linha.remocao);
    resultado.appendChild(
      el("table", { class: "data" }, [
        el("thead", {}, [el("tr", {}, [
          ...montado.colunas.map((coluna) => el("th", { scope: "col", text: coluna })),
          temRemocao && el("th", { scope: "col", text: "Ações" }),
        ])]),
        el("tbody", {}, linhas.map((linha) => el("tr", {}, [
          ...linha.map((valor, i) => celula(valor, montado.colunas[i])),
          temRemocao && el("td", { class: "acoes" }, [linha.remocao && botaoRemover(linha.remocao.rotulo, linha.remocao.acao)]),
        ]))),
      ])
    );
  }

  // Remover pede um segundo toque, para não apagar sem querer.
  function botaoRemover(rotulo, acao) {
    const botao = el("button", { type: "button", class: "btn-remove", text: rotulo });
    botao.addEventListener("click", () => {
      if (botao.dataset.confirmar) {
        botao.disabled = true;
        return executar(acao);
      }
      botao.dataset.confirmar = "1";
      botao.textContent = "Toque de novo para apagar";
    });
    return botao;
  }

  /* ---------- Fotos: aprovar e remover ---------- */
  async function executar(acao) {
    avisar("");
    try {
      await acao();
      await carregar();
    } catch (erro) {
      tratarErro(erro);
    }
  }

  function desenharFotos() {
    const termo = normalizar(busca.value);
    const fotos = registros.filter(
      (foto) =>
        (filtro.value === "todas" || foto.aprovada === (filtro.value === "aprovadas")) &&
        (!termo || normalizar(foto.nome_pessoa || "").includes(termo))
    );
    resultado.textContent = "";
    $("#contagem").textContent = fotos.length + " de " + plural(registros.length, "foto", "fotos");
    if (!fotos.length) {
      resultado.appendChild(el("p", { class: "empty", text: "Nenhuma foto por aqui." }));
      return;
    }
    resultado.appendChild(
      el("ul", { class: "photo-admin" }, fotos.map((foto) => {
        const endereco = Dados.urlFoto(foto.caminho);
        const remover = botaoRemover("Remover", async () => {
          await Dados.apagarFoto(foto.caminho);
          await Dados.remover("fotos", foto.id);
        });
        return el("li", {}, [
          el("a", { href: endereco, target: "_blank", rel: "noopener" }, [
            el("img", { src: endereco, loading: "lazy", alt: "Foto enviada por " + (foto.nome_pessoa || "alguém sem nome") }),
          ]),
          el("span", { class: "badge " + (foto.aprovada ? "badge-ok" : "badge-wait"), text: foto.aprovada ? "Na galeria" : "Aguardando" }),
          el("span", { text: (foto.nome_pessoa || "Sem nome") + ", " + dataHora(foto.criado_em) }),
          el("button", {
            type: "button",
            class: "btn-remove",
            text: foto.aprovada ? "Tirar da galeria" : "Aprovar",
            onclick: () => executar(() => Dados.atualizar("fotos", foto.id, { aprovada: !foto.aprovada })),
          }),
          remover,
        ]);
      }))
    );
  }

  /* ---------- Comprovantes do Pix ---------- */
  // Os arquivos ficam num espaço privado: cada um é baixado com a sessão do organizador e aberto daqui.
  let enderecosComprovantes = [];
  function desenharComprovantes() {
    enderecosComprovantes.forEach((endereco) => endereco.startsWith("blob:") && URL.revokeObjectURL(endereco));
    enderecosComprovantes = [];
    const termo = normalizar(busca.value);
    const lista = registros.filter(
      (r) => !termo || normalizar([r.nome, r.telefone, r.observacao].join(" ")).includes(termo)
    );
    resultado.textContent = "";
    $("#contagem").textContent = lista.length + " de " + plural(registros.length, "comprovante", "comprovantes");
    if (!lista.length) {
      resultado.appendChild(el("p", { class: "empty", text: registros.length ? "Nada encontrado com essa pesquisa." : "Ninguém mandou comprovante ainda." }));
      return;
    }
    resultado.appendChild(
      el("ul", { class: "receipt-admin" }, lista.map((r) => {
        const pdf = r.tipo === "application/pdf";
        const previa = el("div", { class: "receipt-preview", text: "Carregando…" });
        const abrir = el("a", { class: "btn btn-sm", target: "_blank", rel: "noopener", text: pdf ? "Abrir PDF" : "Abrir imagem", hidden: true });
        Dados.abrirComprovante(r.caminho)
          .then((endereco) => {
            enderecosComprovantes.push(endereco);
            abrir.href = endereco;
            abrir.hidden = false;
            previa.textContent = "";
            if (pdf) previa.appendChild(el("span", { class: "receipt-pdf", text: "PDF" }));
            else previa.appendChild(el("img", { src: endereco, alt: "Comprovante enviado por " + r.nome }));
          })
          .catch((erro) => { previa.textContent = "Não deu para abrir: " + erro.message; });
        return el("li", {}, [
          previa,
          el("div", { class: "receipt-data" }, [
            el("strong", { text: r.nome }),
            el("span", { text: "Telefone: " + r.telefone }),
            r.observacao && el("span", { text: "Observação: " + r.observacao }),
            el("small", { text: "Enviado em " + dataHora(r.criado_em) }),
            el("div", { class: "receipt-actions" }, [
              abrir,
              botaoRemover("Remover", async () => {
                await Dados.apagarComprovante(r.caminho);
                await Dados.remover("comprovantes", r.id);
              }),
            ]),
          ]),
        ]);
      }))
    );
  }

  const desenhar = () =>
    abaAtual === "fotos" ? desenharFotos() : abaAtual === "comprovantes" ? desenharComprovantes() : desenharTabela();

  /* ---------- Carregar e trocar de aba ---------- */
  function tratarErro(erro) {
    if (!Dados.temSessao()) return mostrarLogin(erro.message);
    avisar(erro.message);
  }

  async function carregar() {
    avisar("");
    $("#contagem").textContent = "Carregando…";
    try {
      registros = await Dados.listar(ABAS[abaAtual].tabela, { admin: true });
      desenhar();
    } catch (erro) {
      $("#contagem").textContent = "";
      tratarErro(erro);
    }
  }

  function abrirAba(nome) {
    abaAtual = nome;
    const aba = ABAS[nome];
    $$('[role="tab"]').forEach((tab) => {
      const on = tab.dataset.aba === nome;
      tab.setAttribute("aria-selected", String(on));
      tab.tabIndex = on ? 0 : -1;
    });
    const painel = $("#conteudo-admin");
    painel.className = "panel " + aba.cor;
    painel.setAttribute("aria-labelledby", "tab-" + nome);
    $("#aba-titulo").textContent = aba.titulo;
    busca.value = "";
    filtro.textContent = "";
    aba.filtros.forEach(([valor, rotulo]) => filtro.appendChild(el("option", { value: valor, text: rotulo })));
    $("#exportar").hidden = nome === "fotos" || nome === "comprovantes";
    resultado.textContent = "";
    registros = [];
    carregar();
  }

  $$('[role="tab"]').forEach((tab) => tab.addEventListener("click", () => abrirAba(tab.dataset.aba)));
  busca.addEventListener("input", desenhar);
  filtro.addEventListener("change", desenhar);
  $("#atualizar").addEventListener("click", carregar);

  /* ---------- Exportar o que está na tela (CSV que o Excel abre direto) ---------- */
  function campoCsv(valor) {
    let texto = valor === null || valor === undefined ? "" : String(valor);
    if (/^[=+\-@\t\r]/.test(texto)) texto = "'" + texto; // impede fórmulas vindas de texto de convidado
    return '"' + texto.replace(/"/g, '""') + '"';
  }

  $("#exportar").addEventListener("click", () => {
    const linhas = [exibido.colunas, ...exibido.linhas].map((linha) => linha.map(campoCsv).join(";"));
    const arquivo = new Blob(["﻿" + linhas.join("\r\n")], { type: "text/csv;charset=utf-8" });
    const link = el("a", {
      href: URL.createObjectURL(arquivo),
      download: "ano-novo-" + abaAtual + "-" + new Date().toISOString().slice(0, 10) + ".csv",
    });
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  });

  /* ---------- Entrar e sair ---------- */
  function mostrarLogin(mensagem) {
    $("#painel").hidden = true;
    $("#sair").hidden = true;
    $("#login").hidden = false;
    const aviso = $("#form-login .form-error");
    aviso.textContent = mensagem || "";
    aviso.hidden = !mensagem;
  }

  function mostrarPainel() {
    $("#login").hidden = true;
    $("#painel").hidden = false;
    $("#sair").hidden = Dados.modoDemo;
    abrirAba("bebidas");
  }

  $("#form-login").addEventListener("submit", async (e) => {
    e.preventDefault();
    const botao = $("#form-login button");
    const email = $("#login-email").value.trim();
    const senha = $("#login-senha").value;
    if (botao.disabled) return;
    if (!email || !senha) return mostrarLogin("Preencha o e-mail e a senha.");
    botao.disabled = true;
    botao.textContent = "Entrando…";
    try {
      await Dados.entrar(email, senha);
      $("#form-login").reset();
      mostrarPainel();
    } catch (erro) {
      mostrarLogin(erro.message);
    } finally {
      botao.disabled = false;
      botao.textContent = "Entrar";
    }
  });

  $("#sair").addEventListener("click", async () => {
    await Dados.sair();
    mostrarLogin("");
  });

  $("#demo-banner").hidden = !Dados.modoDemo;
  if (Dados.temSessao()) mostrarPainel();
  else mostrarLogin("");
})();
