import * as XLSX from "xlsx";
import * as fs from "fs";
import * as path from "path";
import { getParceiroByLoja } from "../src/lib/lojas-parceiros.data";

const filePath = "c:/Users/elizeusouza/Downloads/_CONTROLE CHAMADOS (GATOS) (7).xlsx";
const wb = XLSX.readFile(filePath, { cellDates: true });

function parseDate(v: any): string | null {
  if (!v) return null;
  if (v instanceof Date) {
    if (isNaN(v.getTime())) return null;
    const y = v.getUTCFullYear();
    const m = String(v.getUTCMonth() + 1).padStart(2, "0");
    const d = String(v.getUTCDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  if (typeof v === "string") {
    const s = v.trim();
    if (!s || s === "#REF!" || s === "-") return null;
    const mIso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (mIso) return `${mIso[1]}-${mIso[2]}-${mIso[3]}`;
    const mBr = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (mBr) return `${mBr[3]}-${mBr[2].padStart(2, "0")}-${mBr[1].padStart(2, "0")}`;
  }
  if (typeof v === "number") {
    // Excel serial number
    const date = new Date(Math.round((v - 25569) * 86400 * 1000));
    if (!isNaN(date.getTime())) {
      const y = date.getUTCFullYear();
      const m = String(date.getUTCMonth() + 1).padStart(2, "0");
      const d = String(date.getUTCDate()).padStart(2, "0");
      return `${y}-${m}-${d}`;
    }
  }
  return null;
}

function parseNumber(v: any): number | null {
  if (v === undefined || v === null) return null;
  if (typeof v === "number") return isNaN(v) ? null : Number(v.toFixed(2));
  if (typeof v === "string") {
    let s = v.replace(/R\$\s*/gi, "").replace(/\s+/g, "").trim();
    if (!s || s === "#REF!" || s === "-") return null;
    // se tiver vírgula e ponto (ex 1.234,56)
    if (s.includes(",") && s.includes(".")) {
      s = s.replace(/\./g, "").replace(",", ".");
    } else if (s.includes(",")) {
      s = s.replace(",", ".");
    }
    const n = parseFloat(s);
    return isNaN(n) ? null : Number(n.toFixed(2));
  }
  return null;
}

function cleanStr(v: any): string | null {
  if (v === undefined || v === null) return null;
  const s = String(v).trim();
  if (!s || s === "#REF!" || s === "-") return null;
  return s;
}

function sqlQuote(v: any): string {
  if (v === null || v === undefined) return "NULL";
  if (typeof v === "number") return String(v);
  const s = String(v).replace(/'/g, "''");
  return `'${s}'`;
}

interface ParsedRow {
  chamado: string;
  loja: string | null;
  parceiro: string | null;
  tipo: string | null;
  nf: string | null;
  valor: number | null;
  dt_fat: string | null;
  cd: string | null;
  situacao: string | null;
  dt_abertura: string | null;
  dt_finalizacao: string | null;
  dt_programacao_pagamento: string | null;
  dt_pagamento: string | null;
  sla_status: string | null;
  status_pagamento: string | null;
  status_chamado: string | null;
  codigo_postagem: string | null;
  etiqueta_original: string | null;
  periodo: string | null;
  referencia: string | null;
  tamanho: string | null;
}

const parsedRows: ParsedRow[] = [];
const seenChamados = new Set<string>();

// 1. Processar aba CONTROLE CHAMADOS (GATO)
const ws1 = wb.Sheets["CONTROLE CHAMADOS (GATO)"];
const raw1 = XLSX.utils.sheet_to_json<any>(ws1, { raw: false });

for (const r of raw1) {
  const chamado = cleanStr(r["Chamado"]);
  if (!chamado || chamado === "Chamado") continue;
  if (seenChamados.has(chamado)) continue;
  seenChamados.add(chamado);

  const loja = cleanStr(r["Loja"]);
  const parceiro = loja ? (getParceiroByLoja(loja) || null) : null;
  
  let tipo = cleanStr(r["Tipo"]);
  if (tipo && /franq/i.test(tipo)) tipo = "Franquia";
  if (tipo && /pr[óo]pria/i.test(tipo)) tipo = "Própria";

  const nf = cleanStr(r["NF"]);
  const valor = parseNumber(r["Valor"]);
  const dt_fat = parseDate(r["Dt Fat"]);
  const cd = cleanStr(r["CD"]);

  let situacao = cleanStr(r["Situação"] || r["Situação "]);
  if (situacao) {
    if (/finalizado\s*\(sem retorno\)/i.test(situacao)) {
      situacao = "Sem retorno (Finalizado)";
    }
  }

  const dt_abertura = parseDate(r["Dt Abertura"]);
  const dt_finalizacao = parseDate(r["Dt Finalização"]);
  const dt_programacao_pagamento = null;
  const dt_pagamento = parseDate(r["Dt Pagamento"]);
  
  let sla_status = cleanStr(r["SLA por chamado (60dias)"]);
  let status_pagamento = cleanStr(r["Status Pagamento"]);
  if (status_pagamento && /n[ãa]o\s*pago/i.test(status_pagamento)) status_pagamento = "Não Pago";
  else if (status_pagamento && /pago/i.test(status_pagamento)) status_pagamento = "Pago";

  let status_chamado = cleanStr(r["Status chamado"] || r["Status Chamado"]);
  if (!status_chamado) {
    if (situacao && (/finalizado/i.test(situacao) || dt_finalizacao)) status_chamado = "Finalizado";
    else status_chamado = "Em Aberto";
  }

  // Código de postagem: ignorar "#REF!", pegar coluna "Código"
  let codigo_postagem = cleanStr(r["Código"] || r["Codigo"]);
  if (codigo_postagem && codigo_postagem === "#REF!") codigo_postagem = null;

  let etiqueta_original = cleanStr(r["Etiqueta original "] || r["Etiqueta original"] || r["Etiqueta Original"]);
  if (etiqueta_original) {
    if (/sim/i.test(etiqueta_original)) etiqueta_original = "Sim";
    else if (/n[ãa]o/i.test(etiqueta_original)) etiqueta_original = "Não";
  }

  let periodo: string | null = null;
  if (dt_abertura) {
    periodo = `${dt_abertura.slice(0, 7)}-01`;
  }

  const referencia = cleanStr(r["REFERENCIA"] || r["Referencia"]);
  const tamanho = cleanStr(r["TAMANHO"] || r["Tamanho"]);

  parsedRows.push({
    chamado,
    loja,
    parceiro,
    tipo,
    nf,
    valor,
    dt_fat,
    cd,
    situacao,
    dt_abertura,
    dt_finalizacao,
    dt_programacao_pagamento,
    dt_pagamento,
    sla_status,
    status_pagamento,
    status_chamado,
    codigo_postagem,
    etiqueta_original,
    periodo,
    referencia,
    tamanho
  });
}

// 2. Processar aba CONTROLE CHAMADOS GATO (MARY KA
const ws2 = wb.Sheets["CONTROLE CHAMADOS GATO (MARY KA"];
if (ws2) {
  const raw2 = XLSX.utils.sheet_to_json<any>(ws2, { raw: false });
  for (const r of raw2) {
    const chamado = cleanStr(r["Chamado"]);
    if (!chamado || chamado === "Chamado") continue;
    if (seenChamados.has(chamado)) continue;
    seenChamados.add(chamado);

    const loja = cleanStr(r["Loja"]);
    const parceiro = loja ? (getParceiroByLoja(loja) || null) : null;
    
    let tipo = cleanStr(r["Tipo"]);
    if (tipo && /franq/i.test(tipo)) tipo = "Franquia";
    if (tipo && /pr[óo]pria/i.test(tipo)) tipo = "Própria";

    const nf = cleanStr(r["NF"]);
    const valor = parseNumber(r["Valor"] || r[" Valor "]);
    const dt_fat = parseDate(r["Dt Fat"]);
    const cd = cleanStr(r["CD"]);

    let situacao = cleanStr(r["Situação"] || r["Situação "]);
    if (situacao && /finalizado\s*\(sem retorno\)/i.test(situacao)) {
      situacao = "Sem retorno (Finalizado)";
    }

    const dt_abertura = parseDate(r["Dt Abertura"]);
    const dt_finalizacao = parseDate(r["Dt Finalização"]);
    const dt_programacao_pagamento = parseDate(r["Dt Programação Pagamento"]);
    const dt_pagamento = parseDate(r["Dt Pagamento"]);
    
    let sla_status = cleanStr(r["SLA por chamado (60dias)"]);
    let status_pagamento = cleanStr(r["Status Pagamento"]);
    if (status_pagamento && /n[ãa]o\s*pago/i.test(status_pagamento)) status_pagamento = "Não Pago";
    else if (status_pagamento && /pago/i.test(status_pagamento)) status_pagamento = "Pago";

    let status_chamado = cleanStr(r["Status chamado"] || r["Status Chamado"]);
    if (!status_chamado) {
      if (situacao && (/finalizado/i.test(situacao) || dt_finalizacao)) status_chamado = "Finalizado";
      else status_chamado = "Em Aberto";
    }

    let codigo_postagem = cleanStr(r["Código"] || r["Codigo"]);
    if (codigo_postagem && codigo_postagem === "#REF!") codigo_postagem = null;

    let etiqueta_original = cleanStr(r["Etiqueta original "] || r["Etiqueta original"]);
    if (etiqueta_original) {
      if (/sim/i.test(etiqueta_original)) etiqueta_original = "Sim";
      else if (/n[ãa]o/i.test(etiqueta_original)) etiqueta_original = "Não";
    }

    let periodo: string | null = null;
    if (dt_abertura) {
      periodo = `${dt_abertura.slice(0, 7)}-01`;
    }

    const referencia = cleanStr(r["REFERENCIA"] || r["Referencia"]);
    const tamanho = cleanStr(r["TAMANHO"] || r["Tamanho"]);

    parsedRows.push({
      chamado,
      loja,
      parceiro,
      tipo,
      nf,
      valor,
      dt_fat,
      cd,
      situacao,
      dt_abertura,
      dt_finalizacao,
      dt_programacao_pagamento,
      dt_pagamento,
      sla_status,
      status_pagamento,
      status_chamado,
      codigo_postagem,
      etiqueta_original,
      periodo,
      referencia,
      tamanho
    });
  }
}

console.log(`Total de chamados importados: ${parsedRows.length}`);

// Gerar o script SQL
let sql = `-- Script de Importação dos Chamados GATO (Planilhas "CONTROLE CHAMADOS (GATO)" e "CONTROLE CHAMADOS GATO (MARY KA")
-- Reexecutável com ON CONFLICT (chamado) DO NOTHING;

DO $$
BEGIN
  RAISE NOTICE 'Iniciando importação de chamados GATO...';
END $$;

`;

// Batch insert para chamados_gato
const BATCH_SIZE = 50;
for (let i = 0; i < parsedRows.length; i += BATCH_SIZE) {
  const batch = parsedRows.slice(i, i + BATCH_SIZE);
  sql += `INSERT INTO public.chamados_gato (
  chamado, loja, parceiro, tipo, nf, valor, dt_fat, cd, situacao,
  dt_abertura, dt_finalizacao, dt_programacao_pagamento, dt_pagamento,
  sla_status, status_pagamento, status_chamado, codigo_postagem, etiqueta_original, periodo
) VALUES\n`;

  const values = batch.map((r) => {
    return `  (${sqlQuote(r.chamado)}, ${sqlQuote(r.loja)}, ${sqlQuote(r.parceiro)}, ${sqlQuote(r.tipo)}, ${sqlQuote(r.nf)}, ${sqlQuote(r.valor)}, ${sqlQuote(r.dt_fat)}, ${sqlQuote(r.cd)}, ${sqlQuote(r.situacao)}, ${sqlQuote(r.dt_abertura)}, ${sqlQuote(r.dt_finalizacao)}, ${sqlQuote(r.dt_programacao_pagamento)}, ${sqlQuote(r.dt_pagamento)}, ${sqlQuote(r.sla_status)}, ${sqlQuote(r.status_pagamento)}, ${sqlQuote(r.status_chamado)}, ${sqlQuote(r.codigo_postagem)}, ${sqlQuote(r.etiqueta_original)}, ${sqlQuote(r.periodo)})`;
  });

  sql += values.join(",\n") + `\nON CONFLICT (chamado) DO NOTHING;\n\n`;
}

// Inserir referências vinculadas aos chamados inseridos
const rowsWithRefs = parsedRows.filter((r) => r.referencia || r.tamanho);
if (rowsWithRefs.length > 0) {
  sql += `-- Inserção de Referências/Tamanhos do módulo GATO\n`;
  for (const r of rowsWithRefs) {
    sql += `INSERT INTO public.chamados_gato_referencias (chamado_id, referencia, tamanho, quantidade)
SELECT id, ${sqlQuote(r.referencia)}, ${sqlQuote(r.tamanho)}, 1
FROM public.chamados_gato
WHERE chamado = ${sqlQuote(r.chamado)}
  AND NOT EXISTS (
    SELECT 1 FROM public.chamados_gato_referencias ref
    WHERE ref.chamado_id = public.chamados_gato.id
      AND COALESCE(ref.referencia, '') = COALESCE(${sqlQuote(r.referencia)}, '')
      AND COALESCE(ref.tamanho, '') = COALESCE(${sqlQuote(r.tamanho)}, '')
  );
\n`;
  }
}

const outputPath = "supabase/migrations/20261129180100_import_gato_spreadsheet.sql";
fs.writeFileSync(outputPath, sql, "utf-8");
console.log(`Script SQL gerado com sucesso em: ${outputPath} (${sql.length} bytes)`);
