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
    local: "Rua Martinho Campos, 181, apto 801",
    recado: "",    // aviso extra opcional, ex.: "Traje: branco"
  },

  /* ---------- Bebidas: lojas do catálogo ----------
     O "id" liga a loja aos produtos copiados para o banco (tabela festa_produtos). */
  lojas: [
    { id: "slap", nome: "Slap Comercial", url: "https://www.slapcomercial.com.br/" },
    { id: "mamae", nome: "Mamãe Bebidas", url: "https://mamaebebidas.com.br/" },
  ],

  /* ---------- Premiação das 3 Pessoas do Ano ---------- */
  premiacao: {
    comoFunciona: "",              // como a escolha será feita (texto livre)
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
  },
};
