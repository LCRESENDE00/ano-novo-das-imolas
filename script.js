/* =========================================================
   Ano Novo das Imolas — página dos convidados
   Dados configuráveis ficam em config.js.
   ========================================================= */

(function () {
  "use strict";

  const $ = (sel, ctx = document) => ctx.querySelector(sel);
  const $$ = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));

  // Cria um elemento; conteúdo de usuário sempre entra como texto, nunca como HTML.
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

  const semAcento = (texto) => texto.normalize("NFD").replace(/[̀-ͯ]/g, "");
  const normalizar = (texto) => semAcento(texto).toLowerCase().replace(/\s+/g, " ").trim();
  const plural = (n, um, varios) => n + " " + (n === 1 ? um : varios);
  const moeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

  // Aceita só endereços http(s); completa "https://" quando a pessoa esquece.
  function urlSegura(texto) {
    const valor = (texto || "").trim();
    if (!valor) return null;
    try {
      const url = new URL(/^https?:\/\//i.test(valor) ? valor : "https://" + valor);
      return /^https?:$/.test(url.protocol) && url.hostname.includes(".") ? url.href : null;
    } catch (erro) {
      return null;
    }
  }

  /* ---------- Configuração na tela ---------- */
  $("#demo-banner").hidden = !Dados.modoDemo;

  const festa = CONFIG.festa;
  $("#festa-quando").textContent = [festa.data, festa.horario].filter(Boolean).join(", ") || "A confirmar";
  $("#festa-onde").textContent = festa.local || "No convite que você recebeu";
  if (festa.recado) {
    $("#festa-recado").textContent = festa.recado;
    $("#festa-recado").hidden = false;
  }

  /* ---------- Fotos e vídeos da turma ---------- */
  // Vídeo entra mudo e em repetição, como um GIF; com "reduzir movimento" ligado, só toca se a pessoa apertar.
  // A capa (mesmo nome do vídeo, em .jpg) aparece quando o celular não deixa o vídeo tocar sozinho; um toque faz tocar.
  function midiaDaTurma(item) {
    if (!/\.mp4$/i.test(item.arquivo)) return el("img", { src: item.arquivo, alt: item.descricao });
    const parado = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const video = el("video", { src: item.arquivo, poster: item.arquivo.replace(/\.mp4$/i, ".jpg"), loop: true, muted: true, playsInline: true, autoplay: !parado, controls: parado, preload: "metadata", "aria-label": item.descricao });
    video.setAttribute("muted", "");
    video.setAttribute("playsinline", "");
    if (!parado) video.addEventListener("click", () => { if (video.paused) video.play().catch(() => {}); });
    return video;
  }
  (CONFIG.turma || []).forEach((item) => {
    const moldura = el("figure", { class: "polaroid" }, [midiaDaTurma(item)]);
    if (item.onde === "mural") {
      $("#mural-lista").appendChild(el("li", {}, [moldura]));
      $("#mural").hidden = false;
      return;
    }
    const titulo = document.querySelector("#" + item.onde + " > h2");
    if (!titulo) return;
    moldura.classList.add("panel-photo");
    titulo.after(moldura);
  });

  /* ---------- Pagamento: taxa e Pix ---------- */
  // Lê um campo do código Pix, que é uma sequência de "id + tamanho + valor".
  function campoPix(codigo, id) {
    for (let i = 0; i + 4 <= codigo.length; ) {
      const tamanho = Number(codigo.slice(i + 2, i + 4));
      if (codigo.slice(i, i + 2) === id) return codigo.slice(i + 4, i + 4 + tamanho);
      i += 4 + tamanho;
    }
    return "";
  }

  const pagamento = CONFIG.pagamento;
  const taxa = Number(pagamento.taxa) || 0;
  const codigoPix = (pagamento.pixCopiaECola || "").trim();
  if (taxa) {
    $("#festa-taxa").textContent = moeda.format(taxa) + " por pessoa";
    $("#festa-taxa-bloco").hidden = false;
    $("#pagamento-taxa").textContent = "Taxa de " + moeda.format(taxa) + " por pessoa, para " + pagamento.taxaPara + ".";
    $("#pagamento-taxa").hidden = false;
  }
  if (codigoPix) {
    $("#pagamento").hidden = false;
    $("#ir-para-pix").hidden = false;
    $("#pix-favorecido").textContent = campoPix(codigoPix, "59");
    $("#pix-codigo").value = codigoPix;
    $("#pix-codigo").style.height = $("#pix-codigo").scrollHeight + 4 + "px"; // mostra o código inteiro, sem rolagem
    if (pagamento.qrcode) {
      $("#pix-qrcode").src = pagamento.qrcode;
      $("#pix-qr").hidden = false;
    }
    $("#copiar-pix").addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(codigoPix);
      } catch (erro) {
        $("#pix-codigo").select(); // navegador sem acesso à área de transferência: copia pelo campo
        document.execCommand("copy");
      }
      showToast("Código Pix copiado. Agora é só colar no app do banco.");
    });
  }

  $("#premiacao-como").textContent =
    CONFIG.premiacao.comoFunciona || "O organizador ainda vai divulgar como a escolha será feita.";
  /* Pódio e votação (a lista fixa de vencedores do config deu lugar ao pódio pelos votos) */
  false && CONFIG.premiacao.vencedores.forEach((nome) => {
    $("#vencedores").appendChild(
      el("li", { class: nome ? "" : "winner-open", text: nome || "A revelar" })
    );
  });

  const TIPOS_FOTO = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
  const LIMITE_MB = CONFIG.fotos.tamanhoMaximoMB;
  const LIMITE_FOTOS = CONFIG.fotos.maximoPorEnvio;
  $("#fotos-regras").textContent =
    "JPG, PNG ou WebP, até " + LIMITE_MB + " MB cada. Máximo de " + LIMITE_FOTOS + " fotos por envio.";

  /* ---------- Contagem regressiva para a virada ---------- */
  const doisDigitos = (n) => String(n).padStart(2, "0");
  function atualizarContagem() {
    const agora = new Date();
    if (agora.getMonth() === 0 && agora.getDate() === 1) {
      $("#countdown").hidden = true;
      $("#countdown-done").hidden = false;
      return;
    }
    const segundos = Math.floor((new Date(agora.getFullYear() + 1, 0, 1) - agora) / 1000);
    $("#cd-dias").textContent = Math.floor(segundos / 86400);
    $("#cd-horas").textContent = doisDigitos(Math.floor((segundos % 86400) / 3600));
    $("#cd-min").textContent = doisDigitos(Math.floor((segundos % 3600) / 60));
    $("#cd-seg").textContent = doisDigitos(segundos % 60);
  }
  atualizarContagem();
  setInterval(atualizarContagem, 1000);

  /* ---------- Confete ---------- */
  const CORES = ["#ffd23f", "#ff5c9a", "#2ed48a", "#4cc3ff", "#ff9f45", "#b79cff", "#ffffff"];
  const poucoMovimento = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Decoração do topo: posições fixas, para o desenho ser sempre o mesmo.
  for (let i = 0; i < 28; i++) {
    const pedaco = el("i", { class: i % 3 === 0 ? "dot" : "" });
    pedaco.style.left = ((i * 37 + 11) % 100) + "%";
    pedaco.style.top = ((i * 53 + 7) % 92) + "%";
    pedaco.style.background = CORES[i % CORES.length];
    pedaco.style.setProperty("--giro", ((i * 47) % 360) + "deg");
    pedaco.style.animationDelay = (i % 7) * 60 + "ms";
    $("#confetti").appendChild(pedaco);
  }

  // Esconde os pedaços que cairiam atrás do texto, para não atrapalhar a leitura.
  function liberarTexto() {
    const topo = $(".hero").getBoundingClientRect();
    const zonas = $$(".hero-lead, .party-note").map((bloco) => bloco.getBoundingClientRect());
    $$("#confetti i").forEach((pedaco) => {
      pedaco.hidden = false;
      const x = topo.left + pedaco.offsetLeft;
      const y = topo.top + pedaco.offsetTop;
      pedaco.hidden = zonas.some(
        (zona) => x + 24 > zona.left && x - 6 < zona.right && y + 24 > zona.top && y - 6 < zona.bottom
      );
    });
  }
  liberarTexto();
  window.addEventListener("resize", liberarTexto);
  if (document.fonts) document.fonts.ready.then(liberarTexto);

  // Explosão curta quando um envio dá certo.
  function soltarConfete() {
    if (poucoMovimento) return;
    const tela = el("canvas", { class: "confetti-burst" });
    tela.width = window.innerWidth;
    tela.height = window.innerHeight;
    document.body.appendChild(tela);
    const pincel = tela.getContext("2d");
    const pedacos = Array.from({ length: 90 }, (_, i) => ({
      x: tela.width / 2,
      y: tela.height * 0.35,
      vx: (Math.random() - 0.5) * 14,
      vy: -Math.random() * 12 - 4,
      giro: Math.random() * 6,
      cor: CORES[i % CORES.length],
      lado: 6 + Math.random() * 6,
    }));
    const inicio = performance.now();
    (function quadro(agora) {
      const vida = (agora - inicio) / 1600;
      pincel.clearRect(0, 0, tela.width, tela.height);
      if (vida >= 1) return tela.remove();
      pincel.globalAlpha = 1 - vida * vida;
      pedacos.forEach((p) => {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.45;
        p.giro += 0.2;
        pincel.save();
        pincel.translate(p.x, p.y);
        pincel.rotate(p.giro);
        pincel.fillStyle = p.cor;
        pincel.fillRect(-p.lado / 2, -p.lado / 4, p.lado, p.lado / 2);
        pincel.restore();
      });
      requestAnimationFrame(quadro);
    })(inicio);
  }

  /* ---------- Aviso rápido ---------- */
  const toast = $("#toast");
  let toastTimer;
  const showToast = (msg) => {
    toast.textContent = msg;
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("show"), 4200);
  };

  /* ---------- Abas ---------- */
  const tabs = $$('[role="tab"]');
  const aoAbrir = {}; // id da aba -> função que carrega a lista dela

  function abrirAba(id, guardarNoEndereco = true) {
    const tab = document.getElementById("tab-" + id);
    if (!tab) return false;
    tabs.forEach((t) => {
      const on = t === tab;
      t.setAttribute("aria-selected", String(on));
      t.tabIndex = on ? 0 : -1;
      $("#" + t.getAttribute("aria-controls")).hidden = !on;
    });
    toast.classList.remove("show");
    atualizarBarra();
    if (guardarNoEndereco) history.replaceState(null, "", "#" + id);
    if (aoAbrir[id]) aoAbrir[id]();
    return true;
  }

  tabs.forEach((tab, i) => {
    tab.addEventListener("click", () => abrirAba(tab.getAttribute("aria-controls")));
    tab.addEventListener("keydown", (e) => {
      let next = null;
      if (e.key === "ArrowRight" || e.key === "ArrowDown") next = tabs[(i + 1) % tabs.length];
      if (e.key === "ArrowLeft" || e.key === "ArrowUp") next = tabs[(i - 1 + tabs.length) % tabs.length];
      if (next) { e.preventDefault(); abrirAba(next.getAttribute("aria-controls")); next.focus(); }
    });
  });

  // Links como "#presenca" abrem a aba certa e rolam até ela.
  window.addEventListener("hashchange", () => {
    if (abrirAba(location.hash.slice(1))) $(".tabs").scrollIntoView({ behavior: poucoMovimento ? "auto" : "smooth" });
  });

  /* ---------- Formulários: validação e envio ---------- */
  const texto = (campo) => campo.value.trim();
  let contadorErros = 0;

  function marcarErro(campo, mensagem) {
    const field = campo.closest(".field");
    let erro = $(".field-error", field);
    if (!erro) {
      erro = el("p", { class: "field-error", id: "erro-" + ++contadorErros });
      field.appendChild(erro);
    }
    erro.textContent = mensagem;
    field.classList.add("invalid");
    campo.setAttribute("aria-invalid", "true");
    campo.setAttribute("aria-describedby", erro.id);
    return false;
  }

  function limparErro(campo) {
    const field = campo.closest(".field.invalid");
    if (!field) return;
    field.classList.remove("invalid");
    $(".field-error", field).textContent = "";
    $$("[aria-invalid]", field).forEach((c) => {
      c.removeAttribute("aria-invalid");
      c.removeAttribute("aria-describedby");
    });
  }

  const obrigatorio = (campo, mensagem) => (texto(campo) ? true : marcarErro(campo, mensagem));

  function erroDoForm(form, mensagem) {
    const aviso = $(".form-error", form);
    aviso.textContent = mensagem;
    aviso.hidden = !mensagem;
  }

  function focarPrimeiroErro(form) {
    const campo = $("[aria-invalid]", form);
    if (campo) campo.focus();
  }

  document.addEventListener("input", (e) => limparErro(e.target));
  document.addEventListener("change", (e) => limparErro(e.target));

  // Troca o formulário pela confirmação: sem formulário na tela, não há clique duplo.
  let confirmadoEm = 0;
  function concluir(form, mensagem) {
    confirmadoEm = performance.now();
    const panel = form.closest(".panel");
    const done = $(".done", panel);
    $(".done-text", done).textContent = mensagem;
    $(".flow", panel).hidden = true;
    done.hidden = false;
    done.focus();
    atualizarBarra();
    soltarConfete();
  }

  $$("[data-again]").forEach((botao) =>
    botao.addEventListener("click", () => {
      // Segundo toque de um clique duplo no "Enviar" cai aqui: não some com a confirmação.
      if (performance.now() - confirmadoEm < 700) return;
      const panel = botao.closest(".panel");
      $(".done", panel).hidden = true;
      $(".flow", panel).hidden = false;
      atualizarBarra();
      $(".flow input:not([type=file]), .flow textarea", panel).focus();
    })
  );

  /* Liga um formulário ao banco.
     preparar() valida e devolve { linhas, mensagem } ou null.
     As linhas (com seus ids) são reaproveitadas enquanto nada muda no formulário:
     reenviar por engano manda os mesmos ids, e o banco ignora a repetição. */
  function ligarEnvio(form, tabela, preparar, depois) {
    const botao = $('button[type="submit"]', form);
    const rotulo = botao.textContent;
    let pronto = null;
    const invalidar = () => (pronto = null);
    form.addEventListener("input", invalidar);
    form.addEventListener("change", invalidar);

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (botao.disabled) return;
      erroDoForm(form, "");
      pronto = pronto || preparar();
      if (!pronto) return focarPrimeiroErro(form);

      botao.disabled = true;
      botao.textContent = "Enviando…";
      try {
        await Dados.inserir(tabela, pronto.linhas);
        const mensagem = pronto.mensagem;
        pronto = null;
        form.reset();
        if (depois) depois();
        concluir(form, mensagem);
      } catch (erro) {
        if (pronto.tratarErro && pronto.tratarErro(erro)) {
          erroDoForm(form, "Corrija o telefone marcado e envie de novo.");
          pronto = null;
        } else {
          erroDoForm(form, erro.message);
        }
      } finally {
        botao.disabled = false;
        botao.textContent = rotulo;
      }
    });
    return invalidar;
  }

  /* ---------- 1. Bebidas: loja, catálogo e carrinho ---------- */
  const UNIDADES = {
    un: "unidade", gf: "garrafa", lt: "lata", pc: "pacote", fd: "fardo", cx: "caixa",
    tp: "caixinha", vd: "vidro", fr: "frasco", dp: "display",
  };
  const POR_PAGINA = 30;
  const formBebidas = $("#form-bebidas");
  const listaProdutos = $("#lista-produtos");
  const carrinho = new Map(); // id do produto -> { produto, quantidade }
  const naTela = new Map();   // id do produto -> produto (o que a lista está mostrando)
  let lojaAtual = null;
  let resumoCatalogo = null;  // categorias e data da cópia de preços, por loja
  let buscaEmCurso = 0;       // descarta respostas de buscas antigas
  let invalidarBebidas = () => {};

  const nomeDaLoja = (id) => (CONFIG.lojas.find((loja) => loja.id === id) || { nome: id }).nome;
  const precoDe = (produto) =>
    moeda.format(produto.preco) + (produto.unidade ? " por " + (UNIDADES[produto.unidade] || produto.unidade) : "");
  const totalDoCarrinho = () =>
    Array.from(carrinho.values()).reduce((soma, item) => soma + item.produto.preco * item.quantidade, 0);
  const unidadesNoCarrinho = () => Array.from(carrinho.values()).reduce((soma, item) => soma + item.quantidade, 0);

  function mudarQuantidade(produto, diferenca) {
    const atual = carrinho.has(produto.id) ? carrinho.get(produto.id).quantidade : 0;
    const nova = Math.max(0, Math.min(999, atual + diferenca));
    if (nova) carrinho.set(produto.id, { produto, quantidade: nova });
    else carrinho.delete(produto.id);
    desenharControles();
    desenharCarrinho();
  }

  // Botões de quantidade: "Adicionar" enquanto o produto não está no carrinho, depois − n +.
  function controle(produto) {
    const item = carrinho.get(produto.id);
    if (!item) {
      return el("button", {
        type: "button",
        class: "btn btn-sm",
        text: "Adicionar",
        "aria-label": "Adicionar " + produto.nome + " ao carrinho",
        onclick: () => mudarQuantidade(produto, 1),
      });
    }
    return el("div", { class: "stepper" }, [
      el("button", { type: "button", text: "−", "aria-label": "Tirar uma unidade de " + produto.nome, onclick: () => mudarQuantidade(produto, -1) }),
      el("output", { text: String(item.quantidade), "aria-label": "Quantidade de " + produto.nome }),
      el("button", { type: "button", text: "+", "aria-label": "Mais uma unidade de " + produto.nome, onclick: () => mudarQuantidade(produto, 1) }),
    ]);
  }

  function desenharControles() {
    $$("li", listaProdutos).forEach((linha) => {
      const lugar = $(".product-action", linha);
      lugar.textContent = "";
      lugar.appendChild(controle(naTela.get(linha.dataset.id)));
    });
  }

  function desenharCarrinho() {
    const area = $("#carrinho");
    area.textContent = "";
    CONFIG.lojas.forEach((loja) => {
      const itens = Array.from(carrinho.values()).filter((item) => item.produto.loja === loja.id);
      if (!itens.length) return;
      const subtotal = itens.reduce((soma, item) => soma + item.produto.preco * item.quantidade, 0);
      area.appendChild(
        el("section", { class: "cart-store" }, [
          el("h4", { text: loja.nome }),
          el("ul", { class: "cart" }, itens.map((item) =>
            el("li", {}, [
              el("div", { class: "cart-text" }, [
                el("strong", { text: item.produto.nome }),
                el("span", { text: item.quantidade + " × " + precoDe(item.produto) + " = " + moeda.format(item.produto.preco * item.quantidade) }),
              ]),
              controle(item.produto),
            ])
          )),
          el("p", { class: "cart-subtotal", text: "Subtotal na " + loja.nome + ": " + moeda.format(subtotal) }),
        ])
      );
    });
    const temItens = carrinho.size > 0;
    $("#carrinho-vazio").hidden = temItens;
    $("#carrinho-total").hidden = !temItens;
    $("#carrinho-total strong").textContent = moeda.format(totalDoCarrinho());
    $("#barra-resumo").textContent = plural(unidadesNoCarrinho(), "bebida", "bebidas") + ", " + moeda.format(totalDoCarrinho());
    if (temItens) erroDoForm(formBebidas, "");
    atualizarBarra();
    invalidarBebidas();
  }

  // A barra do carrinho acompanha a rolagem só na aba de bebidas, enquanto o formulário está aberto.
  function atualizarBarra() {
    $("#barra-carrinho").hidden = !(carrinho.size && !$("#bebidas").hidden && !$("#bebidas .flow").hidden);
  }
  $("#ver-carrinho").addEventListener("click", () => {
    $("#titulo-carrinho").scrollIntoView({ behavior: poucoMovimento ? "auto" : "smooth", block: "start" });
    $("#titulo-carrinho").focus({ preventScroll: true });
  });

  async function carregarProdutos(reiniciar) {
    const pedido = ++buscaEmCurso;
    const estado = $("#catalogo-estado");
    if (reiniciar) {
      listaProdutos.textContent = "";
      naTela.clear();
      $("#mais-produtos").hidden = true;
      estado.textContent = "Carregando as bebidas…";
    }
    try {
      const { itens, temMais } = await Dados.listarProdutos({
        loja: lojaAtual,
        termo: $("#busca-produto").value,
        categoria: $("#categoria-produto").value,
        deslocamento: naTela.size,
        limite: POR_PAGINA,
      });
      if (pedido !== buscaEmCurso) return;
      itens.forEach((produto) => {
        produto.preco = Number(produto.preco);
        naTela.set(produto.id, produto);
        const endereco = urlSegura(produto.link);
        const linha = el("li", {}, [
          el("div", { class: "product-text" }, [
            el("strong", { text: produto.nome }),
            el("span", { class: "product-price", text: precoDe(produto) }),
            endereco && el("a", { href: endereco, target: "_blank", rel: "noopener", text: "Ver na loja" }),
          ]),
          el("div", { class: "product-action" }, [controle(produto)]),
        ]);
        linha.dataset.id = produto.id;
        listaProdutos.appendChild(linha);
      });
      $("#mais-produtos").hidden = !temMais;
      estado.textContent = naTela.size
        ? "Mostrando " + plural(naTela.size, "bebida", "bebidas") + (temMais ? ". Tem mais na lista." : ".")
        : "Nenhuma bebida encontrada. Tente outra palavra ou outra categoria.";
    } catch (erro) {
      if (pedido === buscaEmCurso) estado.textContent = "Não deu para carregar as bebidas. " + erro.message;
    }
  }

  async function escolherLoja(id) {
    lojaAtual = id;
    const loja = CONFIG.lojas.find((l) => l.id === id);
    const endereco = urlSegura(loja.url);
    $("#loja-site").hidden = !endereco;
    if (endereco) {
      $("#loja-site").href = endereco;
      $("#loja-site").textContent = "Abrir o site da " + loja.nome;
    }
    $("#catalogo").hidden = false;
    $("#busca-produto").value = "";

    const seletor = $("#categoria-produto");
    seletor.textContent = "";
    seletor.appendChild(el("option", { value: "", text: "Todas as categorias" }));
    $("#catalogo-data").textContent = "";
    carregarProdutos(true);
    try {
      resumoCatalogo = resumoCatalogo || (await Dados.resumoCatalogo());
    } catch (erro) {
      return; // sem o resumo, a lista funciona do mesmo jeito, só sem o filtro de categoria
    }
    if (lojaAtual !== id) return;
    const daLoja = resumoCatalogo.filter((grupo) => grupo.loja === id);
    daLoja
      .sort((a, b) => a.categoria.localeCompare(b.categoria, "pt-BR"))
      .forEach((grupo) => seletor.appendChild(el("option", { value: grupo.categoria, text: grupo.categoria + " (" + grupo.quantidade + ")" })));
    const copia = daLoja.map((grupo) => grupo.atualizado_em).filter(Boolean).sort().pop();
    $("#catalogo-data").textContent =
      "Preços copiados do site da loja" +
      (copia ? " em " + new Date(copia).toLocaleDateString("pt-BR") : "") +
      ". Eles podem mudar até o dia da compra.";
  }

  CONFIG.lojas.forEach((loja) => {
    $("#escolha-loja").appendChild(
      el("label", { class: "choice-option" }, [
        el("input", { type: "radio", name: "loja", value: loja.id, onchange: () => escolherLoja(loja.id) }),
        el("span", { text: loja.nome }),
      ])
    );
  });
  // Com uma loja só, não há o que escolher: o catálogo já abre.
  if (CONFIG.lojas.length === 1) {
    $("#escolha-loja").hidden = true;
    escolherLoja(CONFIG.lojas[0].id);
  }

  let esperaBusca;
  $("#busca-produto").addEventListener("input", () => {
    clearTimeout(esperaBusca);
    esperaBusca = setTimeout(() => carregarProdutos(true), 300);
  });
  $("#categoria-produto").addEventListener("change", () => carregarProdutos(true));
  $("#mais-produtos").addEventListener("click", () => carregarProdutos(false));

  invalidarBebidas = ligarEnvio(
    formBebidas,
    "bebidas",
    () => {
      const nome = $("#bebidas-nome");
      if (!carrinho.size) {
        erroDoForm(formBebidas, "Adicione pelo menos uma bebida ao carrinho antes de enviar.");
        (CONFIG.lojas.length === 1 ? $("#busca-produto") : $("#escolha-loja input")).focus();
        return null;
      }
      if (!obrigatorio(nome, "Diga seu nome para o organizador saber de quem é o pedido.")) return null;
      const envio = Dados.novoId();
      const observacao = texto($("#bebidas-observacao")) || null;
      return {
        linhas: Array.from(carrinho.values()).map((item) => ({
          id: Dados.novoId(),
          envio_id: envio,
          nome_pessoa: texto(nome),
          loja: item.produto.loja,
          produto_id: item.produto.id,
          produto: item.produto.nome,
          quantidade: item.quantidade,
          preco_unitario: item.produto.preco,
          link: urlSegura(item.produto.link),
          observacao,
        })),
        mensagem:
          plural(unidadesNoCarrinho(), "bebida", "bebidas") + ", " + moeda.format(totalDoCarrinho()) +
          " no total. O pedido foi para o organizador, que junta tudo e cuida da compra." +
          (codigoPix
            ? " Para pagar, use o Pix: " + moeda.format(totalDoCarrinho()) + " das bebidas" +
              (taxa ? ", mais a taxa de " + moeda.format(taxa) + " se você ainda não pagou." : ".")
            : ""),
      };
    },
    () => {
      carrinho.clear();
      desenharControles();
      desenharCarrinho();
    }
  );
  desenharCarrinho();

  /* ---------- 2. Presença e convidados ---------- */
  const formPresenca = $("#form-presenca");
  const listaConvidados = $("#lista-convidados");
  let contadorConvidados = 0;

  const vaiEscolhido = () => (formPresenca.elements.vai.value || "");
  formPresenca.addEventListener("change", () => {
    $("#bloco-convidados").hidden = vaiEscolhido() !== "sim";
  });

  $("#adicionar-convidado").addEventListener("click", () => {
    const n = ++contadorConvidados;
    const nome = el("input", { id: "convidado-nome-" + n, type: "text", maxLength: 80, autocomplete: "off" });
    const telefone = el("input", {
      id: "convidado-fone-" + n,
      type: "tel",
      inputMode: "tel",
      maxLength: 20,
      autocomplete: "off",
      placeholder: "(31) 99999-8888",
    });
    const aceite = el("input", { id: "convidado-aceite-" + n, type: "checkbox" });
    const grupo = el("input", { id: "convidado-grupo-" + n, type: "checkbox" });
    const blocoAceite = el("div", { class: "field consent" }, [
      el("label", { class: "check" }, [aceite, el("span", { text: "Esta pessoa me autorizou a passar o número dela." })]),
      el("label", { class: "check" }, [grupo, el("span", { text: "Ela topa entrar no grupo de WhatsApp da festa." })]),
    ]);

    const linha = el("li", { class: "guest" }, [
      el("div", { class: "field" }, [
        el("label", { htmlFor: nome.id, text: "Nome do convidado" }),
        nome,
      ]),
      el("div", { class: "field" }, [
        el("label", { htmlFor: telefone.id, text: "Telefone com DDD" }),
        telefone,
      ]),
      blocoAceite,
      el("button", {
        type: "button",
        class: "btn-remove",
        text: "Remover convidado",
        onclick: () => {
          linha.remove();
          formPresenca.dispatchEvent(new Event("change"));
        },
      }),
    ]);
    listaConvidados.appendChild(linha);
    formPresenca.dispatchEvent(new Event("change"));
    nome.focus();
  });

  ligarEnvio(
    formPresenca,
    "presencas",
    () => {
      const nome = $("#presenca-nome");
      const fone = $("#presenca-fone");
      let ok = obrigatorio(nome, "Diga seu nome.");
      const vai = vaiEscolhido();
      const camposPorTelefone = new Map(); // telefone normalizado -> campo, para apontar o repetido
      const conferirTelefone = (campo, vazio) => {
        const numero = Dados.normalizarTelefone(campo.value);
        if (!texto(campo)) return marcarErro(campo, vazio);
        if (!/^\d{10,11}$/.test(numero)) return marcarErro(campo, "Informe o telefone com DDD, por exemplo (31) 99999-8888.");
        if (camposPorTelefone.has(numero)) return marcarErro(campo, "Esse telefone já foi usado neste formulário. Cada pessoa tem o seu.");
        camposPorTelefone.set(numero, campo);
        return true;
      };
      if (!conferirTelefone(fone, "Informe seu telefone com DDD.")) ok = false;
      if (!vai) ok = marcarErro($('input[name="vai"]', formPresenca), "Escolha se você vai ou não.");

      const convidados = [];
      if (vai === "sim") {
        $$(".guest", listaConvidados).forEach((linha) => {
          const [campoNome, campoFone, campoAceite, campoGrupo] = $$("input", linha);
          if (!obrigatorio(campoNome, "Escreva o nome ou remova este convidado.")) ok = false;
          if (!conferirTelefone(campoFone, "Informe o telefone do convidado com DDD.")) ok = false;
          else if (!campoAceite.checked) ok = marcarErro(campoAceite, "Confirme que a pessoa autorizou passar o número.");
          convidados.push({
            nome: texto(campoNome),
            telefone: texto(campoFone),
            consentimento: campoGrupo.checked,
          });
        });
      }
      if (!ok) return null;

      return {
        // Se o banco recusar um telefone já usado, marca o campo certo.
        tratarErro(erro) {
          const campo = erro.telefone && camposPorTelefone.get(erro.telefone);
          if (!campo) return false;
          marcarErro(campo, erro.message);
          campo.focus();
          return true;
        },
        linhas: [{
          id: Dados.novoId(),
          nome: texto(nome),
          telefone: texto(fone),
          grupo: $("#presenca-grupo").checked,
          vai: vai === "sim",
          convidados: vai === "sim" ? convidados : [],
        }],
        mensagem:
          vai === "sim"
            ? "Te esperamos na virada" +
              (convidados.length ? ", com " + plural(convidados.length, "convidado", "convidados") : "") +
              "!"
            : "Que pena! Se mudar de ideia, é só enviar de novo.",
      };
    },
    () => {
      listaConvidados.textContent = "";
      $("#bloco-convidados").hidden = true;
    }
  );

  /* ---------- Quem vai ---------- */
  async function carregarQuemVai() {
    const lista = $("#lista-quem-vai");
    const estado = $("#quem-vai-estado");
    const total = $("#quem-vai-total");
    try {
      const pessoas = await Dados.listarConfirmados();
      lista.textContent = "";
      pessoas
        .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))
        .forEach((p) => {
          lista.appendChild(
            el("li", {}, [
              el("strong", { text: p.nome }),
              p.convidado_de && el("small", { text: "Convidado de " + p.convidado_de }),
            ])
          );
        });
      total.textContent = plural(pessoas.length, "pessoa confirmada", "pessoas confirmadas");
      total.hidden = pessoas.length === 0;
      estado.textContent = "Ninguém confirmou ainda. Seja o primeiro!";
      estado.hidden = pessoas.length > 0;
    } catch (erro) {
      estado.textContent = "Não deu para carregar a lista. " + erro.message;
      estado.hidden = false;
    }
  }
  aoAbrir["quem-vai"] = carregarQuemVai;

  /* ---------- 3. Comidas ---------- */
  let comidas = [];

  function desenharComidas() {
    const lista = $("#lista-comidas");
    lista.textContent = "";
    [...comidas]
      .sort((a, b) => a.nome_pessoa.localeCompare(b.nome_pessoa, "pt-BR") || a.comida.localeCompare(b.comida, "pt-BR"))
      .forEach((c) => {
        lista.appendChild(
          el("li", {}, [
            el("strong", { class: "food-who", text: c.nome_pessoa }),
            el("span", { class: "food-what", text: "leva " + c.comida }),
            c.detalhe && el("small", { text: c.detalhe }),
          ])
        );
      });
    const estado = $("#comidas-estado");
    estado.textContent = "Ninguém avisou o que vai levar ainda. Abre a lista!";
    estado.hidden = comidas.length > 0;
  }

  async function carregarComidas() {
    try {
      comidas = await Dados.listar("comidas");
      desenharComidas();
    } catch (erro) {
      $("#comidas-estado").textContent = "Não deu para carregar a lista. " + erro.message;
      $("#comidas-estado").hidden = false;
    }
  }
  aoAbrir.comidas = carregarComidas;

  // Avisa na hora se alguém já vai levar algo parecido.
  $("#comida-comida").addEventListener("input", (e) => {
    const digitado = normalizar(e.target.value);
    const parecidas =
      digitado.length < 3
        ? []
        : comidas.filter((c) => {
            const existente = normalizar(c.comida);
            return existente.includes(digitado) || digitado.includes(existente);
          });
    const aviso = $("#comida-repetida");
    aviso.textContent =
      "Já vai ter: " + parecidas.slice(0, 3).map((c) => c.comida + " (" + c.nome_pessoa + ")").join(", ") + ".";
    aviso.hidden = parecidas.length === 0;
  });

  ligarEnvio(
    $("#form-comida"),
    "comidas",
    () => {
      const nome = $("#comida-nome");
      const comida = $("#comida-comida");
      const nomeOk = obrigatorio(nome, "Diga seu nome.");
      const comidaOk = obrigatorio(comida, "Escreva o que você vai levar.");
      if (!nomeOk || !comidaOk) return null;
      return {
        linhas: [
          {
            id: Dados.novoId(),
            nome_pessoa: texto(nome),
            comida: texto(comida),
            detalhe: texto($("#comida-detalhe")) || null,
          },
        ],
        mensagem: texto(comida) + " já está na lista. Obrigado por avisar!",
      };
    },
    () => {
      $("#comida-repetida").hidden = true;
      carregarComidas();
    }
  );

  /* ---------- Comprovante do Pix ---------- */
  const formComprovante = $("#form-comprovante");
  const campoComprovante = $("#comprovante-arquivo");
  const TIPOS_COMPROVANTE = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" };
  let envioComprovante = null; // { id, caminho } guardados até o envio dar certo, para uma nova tentativa não duplicar

  campoComprovante.addEventListener("change", () => {
    const arquivo = campoComprovante.files[0];
    envioComprovante = null;
    $("#comprovante-escolhido").hidden = !arquivo;
    if (arquivo) $("#comprovante-escolhido").textContent = "Arquivo escolhido: " + arquivo.name;
  });

  formComprovante.addEventListener("submit", async (e) => {
    e.preventDefault();
    const botao = $('button[type="submit"]', formComprovante);
    if (botao.disabled) return;
    erroDoForm(formComprovante, "");
    const nome = $("#comprovante-nome");
    const fone = $("#comprovante-fone");
    const arquivo = campoComprovante.files[0];
    let ok = obrigatorio(nome, "Diga seu nome.");
    if (!texto(fone)) ok = marcarErro(fone, "Informe seu telefone com DDD.");
    else if (!/^\d{10,11}$/.test(Dados.normalizarTelefone(fone.value))) ok = marcarErro(fone, "Informe o telefone com DDD, por exemplo (31) 99999-8888.");
    if (!arquivo) ok = marcarErro(campoComprovante, "Escolha o arquivo do comprovante.");
    else if (!TIPOS_COMPROVANTE[arquivo.type]) ok = marcarErro(campoComprovante, "Envie uma imagem (JPG, PNG ou WebP) ou um PDF.");
    else if (arquivo.size > 10 * 1024 * 1024) ok = marcarErro(campoComprovante, "O arquivo tem " + Math.ceil(arquivo.size / 1048576) + " MB; o limite é 10 MB.");
    if (!ok) return focarPrimeiroErro(formComprovante);

    if (!envioComprovante) {
      const id = Dados.novoId();
      envioComprovante = { id, caminho: id + "." + TIPOS_COMPROVANTE[arquivo.type] };
    }
    botao.disabled = true;
    botao.textContent = "Enviando…";
    try {
      await Dados.guardarComprovante(envioComprovante.caminho, arquivo);
      await Dados.inserir("comprovantes", [{
        id: envioComprovante.id,
        nome: texto(nome),
        telefone: texto(fone),
        caminho: envioComprovante.caminho,
        tipo: arquivo.type,
        observacao: texto($("#comprovante-obs")) || null,
      }]);
      envioComprovante = null;
      formComprovante.reset();
      $("#comprovante-escolhido").hidden = true;
      concluir(formComprovante, "O organizador recebeu seu comprovante. Obrigado!");
    } catch (erro) {
      erroDoForm(formComprovante, erro.message);
    } finally {
      botao.disabled = false;
      botao.textContent = "Enviar comprovante";
    }
  });

  /* ---------- Votação: Imola do Ano ---------- */
  const formVoto = $("#form-voto");
  const campoCandidato = $("#voto-candidato");
  const MEDALHAS = { 1: "🥇", 2: "🥈", 3: "🥉" };

  async function desenharPodio() {
    const podio = $("#podio");
    try {
      const { lugares, total } = await Dados.podio();
      podio.textContent = "";
      // Ordem visual do pódio: 2º, 1º, 3º (o 1º no meio e mais alto).
      [2, 1, 3].forEach((lugar) => {
        const item = lugares.find((l) => l.lugar === lugar);
        podio.appendChild(
          el("li", { class: "podium-step podium-" + lugar, "aria-label": lugar + "º lugar: " + (item ? item.nome : "a revelar") }, [
            el("span", { class: "podium-medal", text: MEDALHAS[lugar], "aria-hidden": "true" }),
            el("strong", { class: "podium-name", text: item ? item.nome : "A revelar" }),
            item && el("small", { text: plural(Number(item.votos), "voto", "votos") }),
            el("span", { class: "podium-block", text: lugar + "º" }),
          ])
        );
      });
      $("#podio-total").textContent = total ? plural(total, "pessoa já votou", "pessoas já votaram") + "." : "Ninguém votou ainda.";
    } catch (erro) {
      $("#podio-total").textContent = "Não deu para carregar o pódio. " + erro.message;
    }
  }

  async function carregarCandidatos() {
    try {
      const lista = (await Dados.candidatos()).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
      campoCandidato.textContent = "";
      campoCandidato.appendChild(el("option", { value: "", text: lista.length ? "Escolha uma pessoa" : "Ninguém confirmou presença ainda" }));
      lista.forEach((k) => campoCandidato.appendChild(el("option", { value: k.id, text: k.nome })));
    } catch (erro) {
      campoCandidato.textContent = "";
      campoCandidato.appendChild(el("option", { value: "", text: "Não deu para carregar a lista" }));
    }
  }

  let votosCarregados = false;
  aoAbrir["premiacao"] = () => {
    desenharPodio();
    if (!votosCarregados) { votosCarregados = true; carregarCandidatos(); }
  };

  formVoto.addEventListener("submit", async (e) => {
    e.preventDefault();
    const botao = $('button[type="submit"]', formVoto);
    if (botao.disabled) return;
    erroDoForm(formVoto, "");
    const fone = $("#voto-fone");
    let ok = true;
    if (!texto(fone)) ok = marcarErro(fone, "Informe seu telefone com DDD.");
    else if (!/^\d{10,11}$/.test(Dados.normalizarTelefone(fone.value))) ok = marcarErro(fone, "Informe o telefone com DDD, por exemplo (31) 99999-8888.");
    if (!campoCandidato.value) ok = marcarErro(campoCandidato, "Escolha em quem você vota.");
    if (!ok) return focarPrimeiroErro(formVoto);
    botao.disabled = true;
    botao.textContent = "Votando…";
    try {
      await Dados.votar(texto(fone), campoCandidato.value);
      formVoto.reset();
      concluir(formVoto, "Obrigado! Seu voto entrou, e ninguém vai saber em quem foi.");
      desenharPodio();
    } catch (erro) {
      if (erro.codigo === "voto_em_si" || erro.codigo === "voto_candidato_invalido") marcarErro(campoCandidato, erro.message);
      else if (erro.codigo) marcarErro(fone, erro.message);
      erroDoForm(formVoto, erro.message);
    } finally {
      botao.disabled = false;
      botao.textContent = "Votar";
    }
  });

  /* ---------- 4. Fotos ---------- */
  const formFotos = $("#form-fotos");
  const campoFotos = $("#fotos-arquivos");
  const escolhidas = []; // { id, arquivo, previa }

  function desenharPrevias() {
    const lista = $("#previas-fotos");
    lista.textContent = "";
    escolhidas.forEach((foto, indice) => {
      lista.appendChild(
        el("li", {}, [
          el("img", { src: foto.previa, alt: "Prévia de " + foto.arquivo.name }),
          el("button", {
            type: "button",
            class: "btn-remove",
            text: "Remover",
            "aria-label": "Remover " + foto.arquivo.name,
            onclick: () => {
              URL.revokeObjectURL(foto.previa);
              escolhidas.splice(indice, 1);
              desenharPrevias();
            },
          }),
        ])
      );
    });
    $('button[type="submit"]', formFotos).textContent =
      escolhidas.length > 1 ? "Enviar " + escolhidas.length + " fotos" : "Enviar fotos";
  }

  campoFotos.addEventListener("change", () => {
    const recusas = [];
    Array.from(campoFotos.files).forEach((arquivo) => {
      if (!TIPOS_FOTO[arquivo.type]) {
        recusas.push("“" + arquivo.name + "” não é JPG, PNG nem WebP.");
      } else if (arquivo.size > LIMITE_MB * 1024 * 1024) {
        recusas.push(
          "“" + arquivo.name + "” tem " + Math.ceil(arquivo.size / 1048576) + " MB; o limite é " + LIMITE_MB + " MB."
        );
      } else if (escolhidas.length >= LIMITE_FOTOS) {
        recusas.push("“" + arquivo.name + "” ficou de fora: o máximo é " + LIMITE_FOTOS + " fotos por envio.");
      } else {
        escolhidas.push({ id: Dados.novoId(), arquivo, previa: URL.createObjectURL(arquivo) });
      }
    });
    campoFotos.value = ""; // permite escolher o mesmo arquivo de novo
    erroDoForm(formFotos, recusas.join(" "));
    desenharPrevias();
  });

  async function carregarGaleria() {
    const estado = $("#galeria-estado");
    const galeria = $("#galeria");
    try {
      const fotos = await Dados.listar("fotos", { apenasAprovadas: true });
      galeria.textContent = "";
      fotos.forEach((foto) => {
        const endereco = Dados.urlFoto(foto.caminho);
        galeria.appendChild(
          el("li", {}, [
            el("a", { href: endereco, target: "_blank", rel: "noopener" }, [
              el("img", {
                src: endereco,
                loading: "lazy",
                alt: foto.nome_pessoa ? "Foto enviada por " + foto.nome_pessoa : "Foto da festa",
              }),
            ]),
          ])
        );
      });
      estado.textContent = "Ainda não tem foto por aqui. Manda a primeira!";
      estado.hidden = fotos.length > 0;
    } catch (erro) {
      estado.textContent = "Não deu para carregar a galeria. " + erro.message;
      estado.hidden = false;
    }
  }
  aoAbrir.fotos = carregarGaleria;

  formFotos.addEventListener("submit", async (e) => {
    e.preventDefault();
    const botao = $('button[type="submit"]', formFotos);
    if (botao.disabled) return;
    if (!escolhidas.length) {
      erroDoForm(formFotos, "Escolha pelo menos uma foto antes de enviar.");
      return campoFotos.focus();
    }
    erroDoForm(formFotos, "");

    const total = escolhidas.length;
    const nome = texto($("#fotos-nome")) || null;
    let enviadas = 0;
    botao.disabled = true;
    try {
      while (escolhidas.length) {
        botao.textContent = "Enviando " + (enviadas + 1) + " de " + total + "…";
        const foto = escolhidas[0];
        const caminho = foto.id + "." + TIPOS_FOTO[foto.arquivo.type];
        await Dados.guardarFoto(caminho, foto.arquivo);
        await Dados.inserir("fotos", [{ id: foto.id, caminho, nome_pessoa: nome, aprovada: false }]);
        URL.revokeObjectURL(foto.previa);
        escolhidas.shift();
        enviadas++;
      }
      formFotos.reset();
      concluir(
        formFotos,
        plural(total, "foto enviada", "fotos enviadas") + ". Elas entram na galeria quando o organizador aprovar."
      );
    } catch (erro) {
      erroDoForm(
        formFotos,
        erro.message +
          (enviadas ? " " + enviadas + " de " + total + " já foram; as que faltam continuam aqui embaixo." : "")
      );
    } finally {
      botao.disabled = false;
      desenharPrevias();
    }
  });

  /* ---------- 5. Sugestões ---------- */
  ligarEnvio($("#form-sugestao"), "sugestoes", () => {
    const mensagem = $("#sugestao-mensagem");
    if (!obrigatorio(mensagem, "Escreva sua sugestão antes de enviar.")) return null;
    return {
      linhas: [{ id: Dados.novoId(), nome: texto($("#sugestao-nome")) || null, mensagem: texto(mensagem) }],
      mensagem: "Valeu pela ideia! O organizador vai ler.",
    };
  });

  /* ---------- Aba inicial ---------- */
  abrirAba(location.hash.slice(1), false) || abrirAba("bebidas", false);
})();
