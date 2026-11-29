import { createClient } from "@supabase/supabase-js";
import * as XLSX from "xlsx";
import { TABELA_PARCEIROS_LOJAS } from "../src/lib/lojas-parceiros.data";

const supabaseUrl = process.env.SUPABASE_URL || "https://fqffsqgzlkahqcshpxom.supabase.co";
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZxZmZzcWd6bGthaHFjc2hweG9tIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc4NjEyMTA0OSwiZXhwIjoyMTAxNjk3MDQ5fQ.AelO7YcxqagVpX-8NI3E90Mw5NtzxKhuWq3iPI6mssA";

const supabase = createClient(supabaseUrl, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false }
});

const filePath = "C:/Users/elizeusouza/.gemini/antigravity/brain/470734de-da22-44f2-870e-bb32255ea4d2/.user_uploaded/media_1795985892746_652d75f4.xlsx";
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
    if (parts[0].length === 4) return `${parts[0]}-${parts[1].padStart(2, "0")}-${parts[2].padStart(2, "0")}`;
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
  if (!s || s === "-" || s === "—" || s === "#REF!" || s.toLowerCase() === "null") return null;
  return s;
}

async function run() {
  console.log("Verificando se tabela chamados_gato existe...");
  const check = await supabase.from("chamados_gato").select("id").limit(1);
  if (check.error) {
    console.error("Aviso: A tabela public.chamados_gato ainda não existe no banco Supabase:", check.error.message);
    console.log("Por favor, execute o arquivo 'supabase/EXECUTAR_NO_SUPABASE_GATO.sql' no SQL Editor do Supabase!");
    return;
  }

  console.log("Tabela existe! Preparando dados para importação via API REST...");
  const chamadosMap = new Map<string, any>();
  const refsList: any[] = [];

  const sh1 = wb.Sheets["CONTROLE CHAMADOS (GATO)"];
  const data1 = XLSX.utils.sheet_to_json<any>(sh1, { raw: false });

  for (const r of data1) {
    const numChamado = cleanStr(r["Chamado"]);
    if (!numChamado) continue;

    const lojaRaw = cleanStr(r["Loja"]);
    const lojaNum = lojaRaw ? lojaRaw.replace(/\D/g, "") : null;
    const parceiro = lojaNum ? (TABELA_PARCEIROS_LOJAS[lojaNum] || TABELA_PARCEIROS_LOJAS[String(parseInt(lojaNum, 10))] || null) : null;

    let tipo = cleanStr(r["Tipo"]) || "Franquia";
    if (/franq/i.test(tipo)) tipo = "Franquia";
    else if (/pr[oó]p/i.test(tipo)) tipo = "Própria";

    const nf = cleanStr(r["NF"]);
    const valor = parseVal(r["Valor"]);
    const dtFat = parseDate(r["Dt Fat"]);
    const cd = cleanStr(r["CD"]) ? cleanStr(r["CD"])!.toUpperCase() : null;

    let situacao = cleanStr(r["Situação"]) || "Em Aberto";
    if (/finalizado.*sem retorno/i.test(situacao)) situacao = "Sem retorno (Finalizado)";

    const dtAbertura = parseDate(r["Dt Abertura"]);
    const dtFinalizacao = parseDate(r["Dt Finalização"]);
    const dtPagamento = parseDate(r["Dt Pagamento"]);

    let statusChamado = cleanStr(r["Status chamado"]);
    if (!statusChamado) {
      statusChamado = dtFinalizacao || /finalizado/i.test(situacao) ? "Finalizado" : "Em Aberto";
    } else if (/finaliz/i.test(statusChamado)) {
      statusChamado = "Finalizado";
    } else {
      statusChamado = "Em Aberto";
    }

    let statusPagamento = cleanStr(r["Status Pagamento"]) || (dtPagamento ? "Pago" : "Não Pago");
    const codPostagem = cleanStr(r["Código"]);
    const etiqOriginal = cleanStr(r["Etiqueta original "]);

    let periodo = dtAbertura ? dtAbertura.substring(0, 7) + "-01" : null;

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
      dt_programacao_pagamento: null,
      dt_pagamento: dtPagamento,
      sla_status: null,
      status_pagamento: statusPagamento,
      status_chamado: statusChamado,
      codigo_postagem: codPostagem,
      etiqueta_original: etiqOriginal,
      periodo,
    });

    const ref = cleanStr(r["REFERENCIA"]);
    const tam = cleanStr(r["TAMANHO"]);
    if (ref || tam) {
      refsList.push({ chamado: numChamado, referencia: ref, tamanho: tam, quantidade: 1 });
    }
  }

  const sh2 = wb.Sheets["CONTROLE CHAMADOS GATO (MARY KA"];
  if (sh2) {
    const data2 = XLSX.utils.sheet_to_json<any>(sh2, { raw: false });
    for (const r of data2) {
      const numChamado = cleanStr(r["Chamado"]);
      if (!numChamado) continue;

      const lojaRaw = cleanStr(r["Loja"]);
      const lojaNum = lojaRaw ? lojaRaw.replace(/\D/g, "") : null;
      const parceiro = lojaNum ? (TABELA_PARCEIROS_LOJAS[lojaNum] || TABELA_PARCEIROS_LOJAS[String(parseInt(lojaNum, 10))] || null) : null;

      let tipo = cleanStr(r["Tipo"]) || "Franquia";
      if (/franq/i.test(tipo)) tipo = "Franquia";
      else if (/pr[oó]p/i.test(tipo)) tipo = "Própria";

      const nf = cleanStr(r["NF"]);
      const valor = parseVal(r[" Valor "] || r["Valor"]);
      const dtFat = parseDate(r["Dt Fat"]);
      const cd = cleanStr(r["CD"]) ? cleanStr(r["CD"])!.toUpperCase() : null;

      let situacao = cleanStr(r["Situação "] || r["Situação"]) || "Em Aberto";
      if (/finalizado.*sem retorno/i.test(situacao)) situacao = "Sem retorno (Finalizado)";

      const dtAbertura = parseDate(r["Dt Abertura"]);
      const dtFinalizacao = parseDate(r["Dt Finalização"]);
      const dtProgPag = parseDate(r["Dt Programação Pagamento"]);
      const dtPagamento = parseDate(r["Dt Pagamento"]);

      let statusChamado = dtFinalizacao || /finalizado/i.test(situacao) ? "Finalizado" : "Em Aberto";
      let statusPagamento = cleanStr(r["Status Pagamento"]) || (dtPagamento ? "Pago" : "Não Pago");
      let periodo = dtAbertura ? dtAbertura.substring(0, 7) + "-01" : null;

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
        const existing = chamadosMap.get(numChamado);
        if (dtProgPag && !existing.dt_programacao_pagamento) {
          existing.dt_programacao_pagamento = dtProgPag;
        }
      }
    }
  }

  const items = Array.from(chamadosMap.values());
  console.log(`Inserindo ${items.length} chamados em lotes de 100...`);
  const batchSize = 100;
  for (let i = 0; i < items.length; i += batchSize) {
    const batch = items.slice(i, i + batchSize);
    const { error } = await supabase.from("chamados_gato").upsert(batch, { onConflict: "chamado" });
    if (error) {
      console.error(`Erro no lote ${i} - ${i + batch.length}:`, error.message);
    } else {
      console.log(`Lote ${i + 1} a ${Math.min(i + batchSize, items.length)} inserido com sucesso!`);
    }
  }

  console.log("Importação de chamados finalizada!");
}

run();
