/* =========================================================
   Ano Novo das Imolas — configuração
   Tudo o que o organizador precisa preencher fica aqui.
   Campos vazios aparecem no site como "a confirmar".
   ========================================================= */

const CONFIG = {
  /* ---------- Detalhes da festa ---------- */
  festa: {
    data: "31 de dezembro de 2026",
    horario: "19h30",
    local: "",                     // vazio: o site é aberto, o endereço vai só no convite
    recado: "",    // aviso extra opcional, ex.: "Traje: branco"
  },

  /* ---------- Bebidas: lojas do catálogo ----------
     O "id" liga a loja aos produtos copiados para o banco (tabela festa_produtos). */
  lojas: [
    { id: "verdemar", nome: "Verdemar", url: "https://www.loja.verdemaratevoce.com.br/" },
  ],

  /* ---------- Fotos e vídeos da turma espalhados pelo site ----------
     "onde" diz em que parte cada um aparece: "mural" (faixa logo abaixo do topo) ou o id de uma seção
     (bebidas, presenca, comidas, fotos, sugestoes, premiacao, pagamento). Lista vazia tira tudo.
     Só entra aqui imagem de quem topou aparecer: o site é aberto na internet. */
  turma: [
    { arquivo: "fotos/turma-balada.jpg", descricao: "A turma reunida na balada", onde: "mural" },
    { arquivo: "fotos/turma-video-rua.mp4", descricao: "Vídeo da turma em uma festa de rua", onde: "mural" },
    { arquivo: "fotos/turma-cantando.jpg", descricao: "Dois amigos cantando juntos em uma festa", onde: "mural" },
    { arquivo: "fotos/turma-beijo.jpg", descricao: "Dois amigos se beijando", onde: "mural" },
    { arquivo: "fotos/turma-short.jpg", descricao: "Amigo dançando de short verde estampado", onde: "mural" },
    { arquivo: "fotos/turma-video-cozinha.mp4", descricao: "Vídeo de um amigo bebendo de uma garrafa roxa na cozinha", onde: "bebidas" },
    { arquivo: "fotos/turma-maquiagem.jpg", descricao: "Amigo de peruca loira e maquiagem mostrando uma foto no celular", onde: "presenca" },
    { arquivo: "fotos/turma-mordida.jpg", descricao: "Um amigo fingindo morder o outro", onde: "comidas" },
    { arquivo: "fotos/turma-mascara.jpg", descricao: "Amigo de máscara e boina fazendo sinal de positivo ao lado de uma cabeça de monstro laranja", onde: "fotos" },
    { arquivo: "fotos/turma-olhar.jpg", descricao: "Amigo de boné olhando de lado, com a legenda Girl KKKK", onde: "sugestoes" },
    { arquivo: "fotos/turma-peruca.jpg", descricao: "Amigo de peruca loira e maquiagem, com a legenda saudades de ser Ana", onde: "premiacao" },
  ],

  /* ---------- Pagamento por Pix ---------- */
  pagamento: {
    taxa: 15,                                                 // em reais, por pessoa; 0 esconde o aviso da taxa
    taxaPara: "copos, guardanapos e outros itens da festa",
    // Código "Pix copia e cola" gerado no app do banco; vazio esconde a seção de pagamento.
    // O nome de quem recebe é lido do próprio código. Se trocar o código, gere de novo o pix-qrcode.svg.
    pixCopiaECola: "00020126360014br.gov.bcb.pix0114+55319832198495204000053039865802BR5921Robert Santos Fonseca6009Sao Paulo62290525REC6B1E0692914A369744904063045998",
    qrcode: "pix-qrcode.svg",
  },

  /* ---------- Premiação das 3 Pessoas do Ano ---------- */
  premiacao: {
    comoFunciona: "As 3 Pessoas do Ano serão escolhidas por voto anônimo de quem confirmou presença. Cada um vota uma vez e não pode votar em si mesmo. Os três mais votados sobem no pódio.", // como a escolha será feita (texto livre)
    vencedores: ["", "", ""],      // preencha quando os campeões forem definidos
  },

  /* ---------- Fotos ---------- */
  fotos: {
    tamanhoMaximoMB: 10,           // mantenha igual ao limite do bucket (supabase/schema.sql)
    maximoPorEnvio: 10,
  },

  /* ---------- Banco de dados (Supabase) ----------
     A "chave pública" (publishable / anon key) foi feita para ficar no navegador:
     quem protege os dados são as regras de acesso do supabase/schema.sql.
     NUNCA coloque aqui a chave secreta (secret / service_role) nem senhas.
     Com os dois campos vazios o site roda em modo demonstração:
     os envios ficam só no aparelho de quem preencheu. */
  supabase: {
    url: "https://kmoelkwnwuvvinjozdir.supabase.co",
    chavePublica: "sb_publishable_yNhbkVOBVRyZex4dDZZJdA_rfZd8SSh",
    bucketFotos: "fotos-ano-novo",
    bucketComprovantes: "comprovantes-ano-novo", // privado: comprovantes de Pix
  },
};
