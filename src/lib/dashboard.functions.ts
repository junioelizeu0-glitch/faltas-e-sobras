import { createServerFn } from "@tanstack/react-start";
import { getParceiroByLoja } from "./lojas-parceiros.data";

async function getSupabase() {
  const { getServerSupabase } = await import("@/integrations/supabase/server-client");
  return getServerSupabase();
}

function isValidRef(ref: any): boolean {
  if (ref === null || ref === undefined) return false;
  const s = String(ref).trim();
  if (!s) return false;
  const lower = s.toLowerCase();
  const invalid = [
    "-", "—", "–", ".", "..", "...", "/", "\\",
    "n/a", "na", "null", "undefined", "none",
    "sem referencia", "sem referência", "sem referencia especificada", "sem referência especificada",
    "outros", "outro", "sem ref", "não identificado", "nao identificado"
  ];
  if (invalid.includes(lower)) return false;
  if (/^[-—–_./\\s]+$/.test(s)) return false;
  return true;
}

function toApiShape(row: any, prodFornecedorMap?: Map<string, string>, isGato = false) {
  const refsList = row.chamados_gato_referencias || row.chamados_recall_referencias || row.chamados_referencias || row.referencias || [];
  let validRefs: string[] = [];
  let validFornecedores: string[] = [];

  if (Array.isArray(refsList)) {
    refsList.forEach((r: any) => {
      const v = typeof r === "object" && r !== null ? r.referencia : r;
      const fornRaw = typeof r === "object" && r !== null ? r.fornecedor : "";
      if (isValidRef(v)) {
        const clean = String(v).trim();
        if (!validRefs.includes(clean)) validRefs.push(clean);
        const fornResolved =
          String(fornRaw || "").trim() ||
          prodFornecedorMap?.get(clean.toUpperCase()) ||
          "";
        if (fornResolved && !validFornecedores.includes(fornResolved)) {
          validFornecedores.push(fornResolved);
        }
      } else {
        const fornClean = String(fornRaw || "").trim();
        if (fornClean && !validFornecedores.includes(fornClean)) {
          validFornecedores.push(fornClean);
        }
      }
    });
  } else if (isValidRef(row.referencia || row.Referencia)) {
    const clean = String(row.referencia || row.Referencia).trim();
    validRefs.push(clean);
    const fornResolved =
      String(row.fornecedor || row.Fornecedor || "").trim() ||
      prodFornecedorMap?.get(clean.toUpperCase()) ||
      "";
    if (fornResolved) validFornecedores.push(fornResolved);
  }

  const refText = validRefs.join(", ");
  const fornecedorText = validFornecedores.join(", ");

  return {
    id: row.id ?? "",
    Chamado: row.chamado ?? "",
    Loja: row.loja ?? "",
    parceiro: row.parceiro || getParceiroByLoja(row.loja) || "",
    Parceiro: row.parceiro || getParceiroByLoja(row.loja) || "",
    Tipo: row.tipo ?? "",
    NF: row.nf ?? "",
    nf_venda: row.nf_venda ?? "",
    NFVenda: row.nf_venda ?? "",
    "NF Venda": row.nf_venda ?? "",
    "Dt Emissão": row.dt_emissao || row.dt_fat || "",
    " Valor ": row.valor ?? "",
    CD: row.cd ?? "",
    "Situação ": row.situacao ?? "",
    "Dt Abertura": row.dt_abertura ?? "",
    "Dt Finalização": row.dt_finalizacao ?? "",
    "Dt Pagamento": row.dt_pagamento ?? "",
    "SLA por chamado (60dias)": row.sla_status ?? "",
    "Status Pagamento": row.dt_pagamento ? "Pago" : (row.status_pagamento ?? ""),
    "Status Chamado": isGato && row.dt_finalizacao ? "Finalizado" : (row.status_chamado ?? ""),
    Motivo: row.motivo ?? "",
    Transportadora: row.transportadora ?? "",
    Conferente: row.conferente ?? "",
    Periodo: row.periodo ?? "",
    referencia: refText,
    Referencia: refText,
    fornecedor: fornecedorText,
    Fornecedor: fornecedorText,
    fornecedores: validFornecedores,
    ...(Array.isArray(row.chamados_gato_referencias) ? { chamados_gato_referencias: row.chamados_gato_referencias } : {}),
    ...(Array.isArray(row.chamados_recall_referencias) ? { chamados_recall_referencias: row.chamados_recall_referencias } : {}),
    ...(Array.isArray(row.chamados_referencias) ? { chamados_referencias: row.chamados_referencias } : {}),
    glpi: row.glpi ?? row.GLPI ?? "",
    GLPI: row.glpi ?? row.GLPI ?? "",
    codigo_postagem: row.codigo_postagem ?? "",
    "Código": row.codigo_postagem ?? "",
    codigo_separador: row.codigo_separador ?? "",
    "Código Separador": row.codigo_separador ?? "",
    etiqueta_original: row.etiqueta_original ?? "",
    "Etiqueta original": row.etiqueta_original ?? "",
    dt_fat: row.dt_fat ?? "",
    "Dt Fat": row.dt_fat ?? "",
    dt_programacao_pagamento: row.dt_programacao_pagamento ?? "",
    "Dt Programação Pagamento": row.dt_programacao_pagamento ?? "",
  };
}

export const fetchDashboardData = createServerFn({ method: "GET" })
  .validator((data?: { tabela?: string }) => data ?? {})
  .handler(
    async ({ data: inputData }) => {
      const { requireUnlockedSession } = await import("@/lib/gate.server"); await requireUnlockedSession();
      const supabase = await getSupabase();
      const rawTabela = inputData?.tabela || "faltas";
      const targetTable = rawTabela === "recall" ? "chamados_recall" : (rawTabela === "gato" ? "chamados_gato" : (rawTabela.startsWith("chamados_") ? rawTabela : `chamados_${rawTabela}`));
      const refsTable = inputData?.tabela === "recall" ? "chamados_recall_referencias" : (inputData?.tabela === "gato" ? "chamados_gato_referencias" : "chamados_referencias");
      const selectQuery = rawTabela === "gato" ? `*, ${refsTable}(referencia, fornecedor)` : `*, ${refsTable}(referencia)`;
      const all: any[] = [];
      let from = 0;
      const pageSize = 1000;
      try {
        while (true) {
          let { data, error } = await supabase
            .from(targetTable)
            .select(selectQuery)
            .order("dt_abertura", { ascending: false })
            .range(from, from + pageSize - 1);
          if (error) {
            const res = await supabase
              .from(targetTable)
              .select("*")
              .order("dt_abertura", { ascending: false })
              .range(from, from + pageSize - 1);
            data = res.data;
            error = res.error;
          }
          if (error) throw new Error(error.message);
          if (!data || data.length === 0) break;
          all.push(...data);
          if (data.length < pageSize) break;
          from += pageSize;
        }
        let prodFornecedorMap: Map<string, string> | undefined;
        if (rawTabela === "gato" && all.length > 0) {
          const refsSemFornecedor = new Set<string>();
          all.forEach((row: any) => {
            const list = row.chamados_gato_referencias;
            if (Array.isArray(list)) {
              list.forEach((r: any) => {
                if (r?.referencia && !String(r.fornecedor || "").trim()) {
                  const clean = String(r.referencia).trim();
                  refsSemFornecedor.add(clean);
                  refsSemFornecedor.add(clean.toUpperCase());
                }
              });
            }
          });
          if (refsSemFornecedor.size > 0) {
            prodFornecedorMap = new Map<string, string>();
            const refArr = Array.from(refsSemFornecedor);
            for (let i = 0; i < refArr.length; i += 200) {
              const chunk = refArr.slice(i, i + 200);
              const { data: prodData } = await supabase
                .from("produtos")
                .select("referencia, nome_parceiro")
                .in("referencia", chunk);
              if (Array.isArray(prodData)) {
                prodData.forEach((p: any) => {
                  const refKey = String(p?.referencia || "").trim().toUpperCase();
                  const fornVal = String(p?.nome_parceiro || "").trim();
                  if (refKey && fornVal && !prodFornecedorMap!.has(refKey)) {
                    prodFornecedorMap!.set(refKey, fornVal);
                  }
                });
              }
            }
          }
        }
        return all.map((row) => toApiShape(row, prodFornecedorMap, rawTabela === "gato"));
      } catch (err: any) {
        console.warn("[fetchDashboardData] Standard query error, attempting SQL fallback:", err?.message);
        const { data: rpcData, error: rpcError } = await supabase.rpc("aiiliana_run_sql", {
          sql: `SELECT * FROM ${targetTable} ORDER BY dt_abertura DESC NULLS LAST`
        });
        if (!rpcError && Array.isArray(rpcData)) {
          return rpcData.map((row) => toApiShape(row, undefined, rawTabela === "gato"));
        }
        return [];
      }
    },
  );


export type ModuloComAbertos = {
  id: string;
  label: string;
  table: string;
  countAbertos: number;
};

export const getModulosComChamadosAbertos = createServerFn({ method: "GET" })
  .handler(async () => {
    const { requireUnlockedSession } = await import("@/lib/gate.server");
    await requireUnlockedSession();
    const supabase = await getSupabase();

    // 1. Descobrir dinamicamente no banco todas as tabelas principais de chamados
    let tables: string[] = [];
    try {
      const { data: tblData, error: tblErr } = await supabase.rpc("aiiliana_run_sql", {
        sql: "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name LIKE 'chamados_%' AND table_name NOT LIKE '%_etapas' AND table_name NOT LIKE '%_referencias' ORDER BY table_name;"
      });
      if (!tblErr && Array.isArray(tblData)) {
        tables = tblData.map((t: any) => String(t.table_name));
      }
    } catch (e) {
      console.warn("[getModulosComChamadosAbertos] Erro ao consultar information_schema:", e);
    }

    if (!tables.includes("chamados_faltas")) tables.unshift("chamados_faltas");
    if (!tables.includes("chamados_recall")) tables.push("chamados_recall");
    if (!tables.includes("chamados_gato")) tables.push("chamados_gato");

    tables = Array.from(new Set(tables));

    // 2. Para cada tabela, consultar os chamados em aberto (não finalizados)
    const result: ModuloComAbertos[] = [];

    for (const tbl of tables) {
      const rawId = tbl.replace(/^chamados_/, "");
      let label = "";
      if (rawId === "faltas") {
        label = "Faltas e Sobras";
      } else if (rawId === "recall") {
        label = "Recall";
      } else if (rawId === "gato") {
        label = "Gato";
      } else {
        label = rawId.charAt(0).toUpperCase() + rawId.slice(1).replace(/_/g, " ");
      }

      try {
        const { data: rows, error } = await supabase
          .from(tbl)
          .select("id, dt_finalizacao");

        if (!error && Array.isArray(rows)) {
          const abertos = rows.filter((r: any) => {
            const dtFin = String(r.dt_finalizacao || "").trim();
            return dtFin === "" || dtFin === "-";
          }).length;

          // Se um módulo não tiver nenhum chamado em aberto, não mostra o botão
          if (abertos > 0) {
            result.push({
              id: rawId,
              label,
              table: tbl,
              countAbertos: abertos,
            });
          }
        }
      } catch (err) {
        console.warn(`[getModulosComChamadosAbertos] Erro ao consultar tabela ${tbl}:`, err);
      }
    }

    return result;
  });

export type NovoChamadoPayload = {
  aba: "FALTAS" | "SOBRA" | "RECALL" | "GATO";
  Chamado: number | string;
  Loja: number | string;
  parceiro?: string | null;
  Parceiro?: string | null;
  Tipo: string;
  NF: number | string;
  "Dt Emissão": string;
  " Valor ": number | string;
  CD: string;
  "Situação ": string;
  "Dt Abertura": string;
  "Dt Finalização": string;
  "Dt Pagamento": string;
  "SLA por chamado (60dias)": string;
  "Status Pagamento": string;
  "Status Chamado": string;
  Motivo: string;
  Transportadora: string;
  Conferente: string;
  Periodo: string;
  GLPI?: number | string;
  glpi?: number | string;
};

const nullIfEmpty = (v: any) => {
  if (v === undefined || v === null) return null;
  const s = String(v).trim();
  return s === "" ? null : s;
};
const dateOrNull = (v: any) => {
  const s = nullIfEmpty(v);
  if (!s) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  const d = new Date(s);
  if (isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
};
const numOrNull = (v: any) => {
  const s = nullIfEmpty(v);
  if (!s) return null;
  const n = Number(String(s).replace(",", "."));
  return isNaN(n) ? null : n;
};

const SHEET_NAMES: Record<NovoChamadoPayload["aba"], string> = {
  FALTAS: "CONTROLE CHAMADOS (FALTAS)",
  SOBRA: "CONTROLE CHAMADOS (SOBRAS)",
  RECALL: "CONTROLE CHAMADOS (RECALL)",
  GATO: "CONTROLE CHAMADOS (GATO)",
};

async function mirrorToAppsScript(
  aba: NovoChamadoPayload["aba"],
  payload: NovoChamadoPayload,
): Promise<{ ok: boolean; error?: string }> {
  const url = process.env.APPS_SCRIPT_URL;
  if (!url) return { ok: false, error: "APPS_SCRIPT_URL não configurada" };
  try {
    const { aba: _drop, ...fields } = payload;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "insert",
        sheet: SHEET_NAMES[aba],
        data: fields,
      }),
      redirect: "follow",
    });
    const text = await res.text();
    let json: any = null;
    try { json = JSON.parse(text); } catch { }
    if (!res.ok) return { ok: false, error: `HTTP ${res.status}: ${text.slice(0, 200)}` };
    if (json && json.success === false) return { ok: false, error: json.error || "Resposta success=false" };
    if (!json) return { ok: false, error: "Resposta não-JSON do Apps Script (verifique deploy)" };
    return { ok: true };
  } catch (e: any) {
    return { ok: false, error: e?.message ?? String(e) };
  }
}

export const createChamado = createServerFn({ method: "POST" })
  .validator((data: NovoChamadoPayload) => data)
  .handler(async ({ data }) => {
    if (data.aba !== "FALTAS") {
      throw new Error(
        "Inclusão por esta aba ainda não está habilitada. Somente FALTAS está migrado.",
      );
    }
    const { requireUnlockedSession } = await import("@/lib/gate.server"); await requireUnlockedSession();
    const supabase = await getSupabase();
    const row = {
      chamado: nullIfEmpty(data.Chamado),
      loja: nullIfEmpty(data.Loja),
      parceiro: nullIfEmpty((data as any).Parceiro || (data as any).parceiro) || (data.Loja ? getParceiroByLoja(data.Loja) : null),
      tipo: nullIfEmpty(data.Tipo),
      nf: nullIfEmpty(data.NF),
      dt_emissao: dateOrNull(data["Dt Emissão"]),
      valor: numOrNull(data[" Valor "]),
      cd: nullIfEmpty(data.CD),
      situacao: nullIfEmpty(data["Situação "]),
      dt_abertura: dateOrNull(data["Dt Abertura"]),
      dt_finalizacao: dateOrNull(data["Dt Finalização"]),
      dt_pagamento: dateOrNull(data["Dt Pagamento"]),
      sla_status: nullIfEmpty(data["SLA por chamado (60dias)"]),
      status_pagamento: nullIfEmpty(data["Status Pagamento"]),
      status_chamado: nullIfEmpty(data["Status Chamado"]),
      motivo: nullIfEmpty(data.Motivo),
      transportadora: nullIfEmpty(data.Transportadora),
      conferente: nullIfEmpty(data.Conferente),
      periodo: dateOrNull(data.Periodo),
    };
    const { data: inserted, error } = await supabase
      .from("chamados_faltas")
      .insert(row)
      .select()
      .single();
    if (error) throw new Error(error.message);

    // Réplica na planilha (Apps Script). Não falha o fluxo se der erro.
    const mirror = await mirrorToAppsScript(data.aba, data);

    return {
      success: true,
      id: inserted?.id,
      mirrored: mirror.ok,
      mirrorError: mirror.ok ? undefined : mirror.error,
    };
  });

export const updateChamado = createServerFn({ method: "POST" })
  .validator((data: { id: string } & Partial<NovoChamadoPayload>) => data)
  .handler(async ({ data }) => {
    const { requireUnlockedSession } = await import("@/lib/gate.server");
    await requireUnlockedSession();
    const supabase = await getSupabase();
    if (!data.id) throw new Error("id do chamado é obrigatório");
    const row: any = {
      chamado: nullIfEmpty(data.Chamado),
      loja: nullIfEmpty(data.Loja),
      tipo: nullIfEmpty(data.Tipo),
      nf: nullIfEmpty(data.NF),
      dt_emissao: dateOrNull(data["Dt Emissão"]),
      valor: numOrNull(data[" Valor "]),
      cd: nullIfEmpty(data.CD),
      situacao: nullIfEmpty(data["Situação "]),
      dt_abertura: dateOrNull(data["Dt Abertura"]),
      dt_finalizacao: dateOrNull(data["Dt Finalização"]),
      dt_pagamento: dateOrNull(data["Dt Pagamento"]),
      sla_status: nullIfEmpty(data["SLA por chamado (60dias)"]),
      status_pagamento: nullIfEmpty(data["Status Pagamento"]),
      status_chamado: nullIfEmpty(data["Status Chamado"]),
      motivo: nullIfEmpty(data.Motivo),
      transportadora: nullIfEmpty(data.Transportadora),
      conferente: nullIfEmpty(data.Conferente),
      periodo: dateOrNull(data.Periodo),
    };
    Object.keys(row).forEach((k) => row[k] === undefined && delete row[k]);
    const { error } = await supabase.from("chamados_faltas").update(row).eq("id", data.id);
    if (error) throw new Error(error.message);
    return { success: true };
  });


