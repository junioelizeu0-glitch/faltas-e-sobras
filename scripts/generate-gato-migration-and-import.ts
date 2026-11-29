import * as XLSX from "xlsx";
import * as fs from "fs";
import * as path from "path";
import { TABELA_PARCEIROS_LOJAS } from "../src/lib/lojas-parceiros.data";

const filePath =
  "C:/Users/elizeusouza/.gemini/antigravity/brain/470734de-da22-44f2-870e-bb32255ea4d2/.user_uploaded/media_1795985892746_652d75f4.xlsx";
const wb = XLSX.readFile(filePath);

function parseDate(v: any): string | null {
  if (!v) return null;
  if (typeof v === "number") {
    const d = XLSX.SSF.parse_date_code(v);
    if (!d) return null;
    return `${d.y}-${String(d.m).padStart(2, "0")}-${String(d.d).padStart(2, "0")}`;
  }
  const s = String(v).trim();
  if (!s || s === "-" || s === "—" || s.toLowerCase() === "null") return null;
  const parts = s.split(/[\/\-]/);
  if (parts.length === 3) {
    if (parts[0].length === 4) {
      return `${parts[0]}-${parts[1].padStart(2, "0")}-${parts[2].padStart(2, "0")}`;
    }
    return `${parts[2]}-${parts[1].padStart(2, "0")}-${parts[0].padStart(2, "0")}`;
  }
  return null;
}

function parseVal(v: any): number | null {
  if (v === null || v === undefined) return null;
  if (typeof v === "number") return v;
  let s = String(v).replace("R$", "").replace(/\s+/g, "").trim();
  if (!s || s === "-" || s === "—") return null;
  if (s.includes(",") && s.includes(".")) {
    s = s.replace(/\./g, "").replace(",", ".");
  } else if (s.includes(",")) {
    s = s.replace(",", ".");
  }
  const n = parseFloat(s);
  return isNaN(n) ? null : n;
}

function cleanStr(v: any): string | null {
  if (!v) return null;
  const s = String(v).trim();
  if (
    !s ||
    s === "-" ||
    s === "—" ||
    s === "#REF!" ||
    s.toLowerCase() === "null"
  )
    return null;
  return s;
}

export interface ChamadoGatoImport {
  chamado: string;
  loja: string | null;
  parceiro: string | null;
  tipo: string;
  nf: string | null;
  valor: number | null;
  dt_fat: string | null;
  cd: string | null;
  situacao: string;
  dt_abertura: string | null;
  dt_finalizacao: string | null;
  dt_programacao_pagamento: string | null;
  dt_pagamento: string | null;
  sla_status: string | null;
  status_pagamento: string;
  status_chamado: string;
  codigo_postagem: string | null;
  etiqueta_original: string | null;
  periodo: string | null;
}

export interface ReferenciaImport {
  chamado: string;
  referencia: string | null;
  tamanho: string | null;
  quantidade: number;
}

const chamadosMap = new Map<string, ChamadoGatoImport>();
const referenciasList: ReferenciaImport[] = [];

// 1. Aba CONTROLE CHAMADOS (GATO)
const sh1 = wb.Sheets["CONTROLE CHAMADOS (GATO)"];
const data1 = XLSX.utils.sheet_to_json<any>(sh1, { raw: false });

for (const r of data1) {
  const numChamado = cleanStr(r["Chamado"]);
  if (!numChamado) continue;

  const lojaRaw = cleanStr(r["Loja"]);
  const lojaNum = lojaRaw ? lojaRaw.replace(/\D/g, "") : null;
  const parceiro = lojaNum
    ? TABELA_PARCEIROS_LOJAS[lojaNum] ||
      TABELA_PARCEIROS_LOJAS[String(parseInt(lojaNum, 10))] ||
      null
    : null;

  let tipo = cleanStr(r["Tipo"]) || "Franquia";
  if (/franq/i.test(tipo)) tipo = "Franquia";
  else if (/pr[oó]p/i.test(tipo)) tipo = "Própria";

  const nf = cleanStr(r["NF"]);
  const valor = parseVal(r["Valor"]);
  const dtFat = parseDate(r["Dt Fat"]);
  const cd = cleanStr(r["CD"]) ? cleanStr(r["CD"])!.toUpperCase() : null;

  let situacao = cleanStr(r["Situação"]) || "Em Aberto";
  if (/finalizado.*sem retorno/i.test(situacao))
    situacao = "Sem retorno (Finalizado)";

  const dtAbertura = parseDate(r["Dt Abertura"]);
  const dtFinalizacao = parseDate(r["Dt Finalização"]);
  const dtPagamento = parseDate(r["Dt Pagamento"]);

  let statusChamado = cleanStr(r["Status chamado"]);
  if (!statusChamado) {
    if (dtFinalizacao || /finalizado/i.test(situacao))
      statusChamado = "Finalizado";
    else statusChamado = "Em Aberto";
  } else if (/finaliz/i.test(statusChamado)) {
    statusChamado = "Finalizado";
  } else {
    statusChamado = "Em Aberto";
  }

  let statusPagamento = cleanStr(r["Status Pagamento"]);
  if (!statusPagamento) {
    statusPagamento = dtPagamento ? "Pago" : "Não Pago";
  }

  const codPostagem = cleanStr(r["Código"]);
  const etiqOriginal = cleanStr(r["Etiqueta original "]);

  let periodo = null;
  if (dtAbertura) {
    periodo = dtAbertura.substring(0, 7) + "-01";
  }

  const chObj: ChamadoGatoImport = {
    chamado: numChamado,
    loja: lojaNum,
    parceiro,
    tipo,
    nf,
    valor,
    dt_fat: dtFat,
    cd,
    situacao,
    dt_abertura: dtAbertura,
    dt_finalizacao: dtFinalizacao,
    dt_programacao_pagamento: null,
    dt_pagamento: dtPagamento,
    sla_status: null,
    status_pagamento: statusPagamento,
    status_chamado: statusChamado,
    codigo_postagem: codPostagem,
    etiqueta_original: etiqOriginal,
    periodo,
  };

  chamadosMap.set(numChamado, chObj);

  const ref = cleanStr(r["REFERENCIA"]);
  const tam = cleanStr(r["TAMANHO"]);
  if (ref || tam) {
    referenciasList.push({
      chamado: numChamado,
      referencia: ref,
      tamanho: tam,
      quantidade: 1,
    });
  }
}

// 2. Aba CONTROLE CHAMADOS GATO (MARY KA)
const sh2 = wb.Sheets["CONTROLE CHAMADOS GATO (MARY KA"];
if (sh2) {
  const data2 = XLSX.utils.sheet_to_json<any>(sh2, { raw: false });
  for (const r of data2) {
    const numChamado = cleanStr(r["Chamado"]);
    if (!numChamado) continue;

    const lojaRaw = cleanStr(r["Loja"]);
    const lojaNum = lojaRaw ? lojaRaw.replace(/\D/g, "") : null;
    const parceiro = lojaNum
      ? TABELA_PARCEIROS_LOJAS[lojaNum] ||
        TABELA_PARCEIROS_LOJAS[String(parseInt(lojaNum, 10))] ||
        null
      : null;

    let tipo = cleanStr(r["Tipo"]) || "Franquia";
    if (/franq/i.test(tipo)) tipo = "Franquia";
    else if (/pr[oó]p/i.test(tipo)) tipo = "Própria";

    const nf = cleanStr(r["NF"]);
    const valor = parseVal(r[" Valor "] || r["Valor"]);
    const dtFat = parseDate(r["Dt Fat"]);
    const cd = cleanStr(r["CD"]) ? cleanStr(r["CD"])!.toUpperCase() : null;

    let situacao = cleanStr(r["Situação "] || r["Situação"]) || "Em Aberto";
    if (/finalizado.*sem retorno/i.test(situacao))
      situacao = "Sem retorno (Finalizado)";

    const dtAbertura = parseDate(r["Dt Abertura"]);
    const dtFinalizacao = parseDate(r["Dt Finalização"]);
    const dtProgPag = parseDate(r["Dt Programação Pagamento"]);
    const dtPagamento = parseDate(r["Dt Pagamento"]);

    let statusChamado =
      dtFinalizacao || /finalizado/i.test(situacao) ? "Finalizado" : "Em Aberto";
    let statusPagamento =
      cleanStr(r["Status Pagamento"]) || (dtPagamento ? "Pago" : "Não Pago");

    let periodo = null;
    if (dtAbertura) periodo = dtAbertura.substring(0, 7) + "-01";

    if (!chamadosMap.has(numChamado)) {
      chamadosMap.set(numChamado, {
        chamado: numChamado,
        loja: lojaNum,
        parceiro,
        tipo,
        nf,
        valor,
        dt_fat: dtFat,
        cd,
        situacao,
        dt_abertura: dtAbertura,
        dt_finalizacao: dtFinalizacao,
        dt_programacao_pagamento: dtProgPag,
        dt_pagamento: dtPagamento,
        sla_status: null,
        status_pagamento: statusPagamento,
        status_chamado: statusChamado,
        codigo_postagem: null,
        etiqueta_original: null,
        periodo,
      });
    } else {
      const existing = chamadosMap.get(numChamado)!;
      if (dtProgPag && !existing.dt_programacao_pagamento) {
        existing.dt_programacao_pagamento = dtProgPag;
      }
    }
  }
}

console.log("Total chamados únicos:", chamadosMap.size);
console.log("Total referências:", referenciasList.length);

function sqlEscape(val: any): string {
  if (val === null || val === undefined) return "NULL";
  if (typeof val === "number") return String(val);
  return `'${String(val).replace(/'/g, "''")}'`;
}

// Gerar arquivo SQL único consolidado
const ddlPath = path.resolve(
  __dirname,
  "../supabase/migrations/20261129180000_create_chamados_gato.sql"
);
const ddlSql = fs.readFileSync(ddlPath, "utf-8");

let fullSql = `-- =========================================================================
-- MIGRATION CONSOLIDADA: MÓDULO GATO (TABELAS + DADOS DA PLANILHA)
-- =========================================================================
-- Pode ser executado integralmente no SQL Editor do Supabase.
-- É 100% idempotente (pode rodar múltiplas vezes com ON CONFLICT / IF NOT EXISTS).
-- =========================================================================

${ddlSql}

-- =========================================================================
-- INSERÇÃO DOS CHAMADOS IMPORTADOS DA PLANILHA (${chamadosMap.size} REGISTROS)
-- =========================================================================

INSERT INTO public.chamados_gato (
  chamado, loja, parceiro, tipo, nf, valor, dt_fat, cd, situacao,
  dt_abertura, dt_finalizacao, dt_programacao_pagamento, dt_pagamento,
  sla_status, status_pagamento, status_chamado, codigo_postagem, etiqueta_original, periodo
) VALUES
`;

const chamadoValues: string[] = [];
for (const ch of chamadosMap.values()) {
  chamadoValues.push(
    `  (${sqlEscape(ch.chamado)}, ${sqlEscape(ch.loja)}, ${sqlEscape(ch.parceiro)}, ${sqlEscape(ch.tipo)}, ${sqlEscape(ch.nf)}, ${sqlEscape(ch.valor)}, ${sqlEscape(ch.dt_fat)}, ${sqlEscape(ch.cd)}, ${sqlEscape(ch.situacao)}, ${sqlEscape(ch.dt_abertura)}, ${sqlEscape(ch.dt_finalizacao)}, ${sqlEscape(ch.dt_programacao_pagamento)}, ${sqlEscape(ch.dt_pagamento)}, ${sqlEscape(ch.sla_status)}, ${sqlEscape(ch.status_pagamento)}, ${sqlEscape(ch.status_chamado)}, ${sqlEscape(ch.codigo_postagem)}, ${sqlEscape(ch.etiqueta_original)}, ${sqlEscape(ch.periodo)})`
  );
}

fullSql += chamadoValues.join(",\n");
fullSql += `\nON CONFLICT (chamado) DO UPDATE SET
  loja = EXCLUDED.loja,
  parceiro = COALESCE(EXCLUDED.parceiro, public.chamados_gato.parceiro),
  tipo = EXCLUDED.tipo,
  nf = COALESCE(EXCLUDED.nf, public.chamados_gato.nf),
  valor = COALESCE(EXCLUDED.valor, public.chamados_gato.valor),
  dt_fat = COALESCE(EXCLUDED.dt_fat, public.chamados_gato.dt_fat),
  cd = COALESCE(EXCLUDED.cd, public.chamados_gato.cd),
  situacao = COALESCE(EXCLUDED.situacao, public.chamados_gato.situacao),
  dt_abertura = COALESCE(EXCLUDED.dt_abertura, public.chamados_gato.dt_abertura),
  dt_finalizacao = COALESCE(EXCLUDED.dt_finalizacao, public.chamados_gato.dt_finalizacao),
  dt_programacao_pagamento = COALESCE(EXCLUDED.dt_programacao_pagamento, public.chamados_gato.dt_programacao_pagamento),
  dt_pagamento = COALESCE(EXCLUDED.dt_pagamento, public.chamados_gato.dt_pagamento),
  status_pagamento = COALESCE(EXCLUDED.status_pagamento, public.chamados_gato.status_pagamento),
  status_chamado = COALESCE(EXCLUDED.status_chamado, public.chamados_gato.status_chamado),
  codigo_postagem = COALESCE(EXCLUDED.codigo_postagem, public.chamados_gato.codigo_postagem),
  etiqueta_original = COALESCE(EXCLUDED.etiqueta_original, public.chamados_gato.etiqueta_original),
  periodo = COALESCE(EXCLUDED.periodo, public.chamados_gato.periodo);\n\n`;

fullSql += `-- =========================================================================
-- INSERÇÃO DAS REFERÊNCIAS DOS CHAMADOS (${referenciasList.length} REGISTROS)
-- =========================================================================\n\n`;

for (const ref of referenciasList) {
  fullSql += `INSERT INTO public.chamados_gato_referencias (chamado_id, referencia, tamanho, quantidade)
SELECT id, ${sqlEscape(ref.referencia)}, ${sqlEscape(ref.tamanho)}, ${ref.quantidade}
FROM public.chamados_gato
WHERE chamado = ${sqlEscape(ref.chamado)}
  AND NOT EXISTS (
    SELECT 1 FROM public.chamados_gato_referencias r
    WHERE r.chamado_id = public.chamados_gato.id
      AND COALESCE(r.referencia, '') = COALESCE(${sqlEscape(ref.referencia)}, '')
      AND COALESCE(r.tamanho, '') = COALESCE(${sqlEscape(ref.tamanho)}, '')
  );\n`;
}

// Salvar no arquivo mestre
const outPath = path.resolve(__dirname, "../supabase/EXECUTAR_NO_SUPABASE_GATO.sql");
fs.writeFileSync(outPath, fullSql, "utf-8");
console.log("Arquivo gerado com sucesso:", outPath);
