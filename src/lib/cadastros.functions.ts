// Server functions dos cadastros mestres: produtos, transportadoras, conferentes, motivos.
import { createServerFn } from "@tanstack/react-start";



// ============ PRODUTOS ============
export type Produto = {
  id: string;
  referencia: string;
  cor: string;
  descricao: string | null;
  nome_parceiro: string | null;
};

export const listProdutos = createServerFn({ method: "GET" })
  .validator((data: { search?: string; limit?: number; offset?: number } | undefined) => data ?? {})
  .handler(async ({ data }) => {
    const { requireUnlockedSession: _r } = await import("@/lib/gate.server"); await _r();
    const supabase = (await import("@/integrations/supabase/server-client")).getServerSupabase();
    const limit = Math.min(data?.limit ?? 100, 500);
    const offset = data?.offset ?? 0;
    let q = supabase.from("produtos").select("*", { count: "exact" });
    const s = (data?.search || "").trim();
    if (s) {
      q = q.or(`referencia.ilike.%${s}%,descricao.ilike.%${s}%,nome_parceiro.ilike.%${s}%,cor.ilike.%${s}%`);
    }
    q = q.order("referencia", { ascending: true }).range(offset, offset + limit - 1);
    const { data: rows, error, count } = await q;
    if (error) throw new Error(error.message);
    return { rows: (rows || []) as Produto[], total: count ?? 0 };
  });

/** Busca ref+cor para autocomplete no formulário. */
export const searchProdutos = createServerFn({ method: "GET" })
  .validator((data: { q: string }) => data)
  .handler(async ({ data }) => {
    const { requireUnlockedSession: _r } = await import("@/lib/gate.server"); await _r();
    const supabase = (await import("@/integrations/supabase/server-client")).getServerSupabase();
    const q = (data.q || "").trim();
    if (!q) return [] as Produto[];
    const { data: rows, error } = await supabase
      .from("produtos")
      .select("*")
      .or(`referencia.ilike.%${q}%,descricao.ilike.%${q}%`)
      .order("referencia", { ascending: true })
      .limit(25);
    if (error) throw new Error(error.message);
    return (rows || []) as Produto[];
  });

export const upsertProduto = createServerFn({ method: "POST" })
  .validator((data: { id?: string; referencia: string; cor: string; descricao?: string; nome_parceiro?: string }) => data)
  .handler(async ({ data }) => {
    const { requireUnlockedSession: _r } = await import("@/lib/gate.server"); await _r();
    const supabase = (await import("@/integrations/supabase/server-client")).getServerSupabase();
    const row = {
      referencia: data.referencia.trim(),
      cor: (data.cor ?? "").trim(),
      descricao: data.descricao?.trim() || null,
      nome_parceiro: data.nome_parceiro?.trim() || null,
    };
    if (!row.referencia) throw new Error("Referência é obrigatória");
    if (data.id) {
      const { error } = await supabase.from("produtos").update(row).eq("id", data.id);
      if (error) throw new Error(error.message);
      return { ok: true, id: data.id };
    }
    const { data: ins, error } = await supabase
      .from("produtos")
      .upsert(row, { onConflict: "referencia,cor" })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return { ok: true, id: ins.id };
  });

export const deleteProduto = createServerFn({ method: "POST" })
  .validator((data: { id: string }) => data)
  .handler(async ({ data }) => {
    const { requireUnlockedSession: _r } = await import("@/lib/gate.server"); await _r();
    const supabase = (await import("@/integrations/supabase/server-client")).getServerSupabase();
    const { error } = await supabase.from("produtos").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Bulk insert (import de planilha). Insere APENAS itens que ainda não existem (mesma referência+cor). */
export const bulkUpsertProdutos = createServerFn({ method: "POST" })
  .validator((data: {
    rows: Array<{ referencia: string; cor?: string; descricao?: string; nome_parceiro?: string }>;
  }) => data)
  .handler(async ({ data }) => {
    const { requireUnlockedSession: _r } = await import("@/lib/gate.server"); await _r();
    const supabase = (await import("@/integrations/supabase/server-client")).getServerSupabase();
    const norm = (data.rows || [])
      .map((r) => ({
        referencia: String(r.referencia || "").trim(),
        cor: String(r.cor ?? "").trim(),
        descricao: r.descricao ? String(r.descricao).trim() : null,
        nome_parceiro: r.nome_parceiro ? String(r.nome_parceiro).trim() : null,
      }))
      .filter((r) => r.referencia);
    if (!norm.length) return { ok: true, inserted: 0, skipped: 0 };

    // Carrega todas as chaves existentes (referencia, cor) em páginas
    const existing = new Set<string>();
    const step = 1000;
    let from = 0;
    while (true) {
      const { data: rows, error } = await supabase
        .from("produtos")
        .select("referencia, cor")
        .range(from, from + step - 1);
      if (error) throw new Error(error.message);
      for (const r of rows || []) existing.add(`${(r as any).referencia}||${(r as any).cor ?? ""}`);
      if (!rows || rows.length < step) break;
      from += step;
    }

    // Deduplicação interna + filtra o que já existe
    const seen = new Set<string>();
    const toInsert: typeof norm = [];
    let skipped = 0;
    for (const r of norm) {
      const k = `${r.referencia}||${r.cor}`;
      if (existing.has(k) || seen.has(k)) { skipped++; continue; }
      seen.add(k);
      toInsert.push(r);
    }
    if (!toInsert.length) return { ok: true, inserted: 0, skipped };

    const BATCH = 500;
    let total = 0;
    for (let i = 0; i < toInsert.length; i += BATCH) {
      const slice = toInsert.slice(i, i + BATCH);
      const { error } = await supabase.from("produtos").insert(slice);
      if (error) throw new Error(`Erro no batch ${i / BATCH + 1}: ${error.message}`);
      total += slice.length;
    }
    return { ok: true, inserted: total, skipped };
  });

/** Exportar tudo (para download em xlsx no cliente). */
export const exportProdutos = createServerFn({ method: "GET" }).handler(async () => {
  const { requireUnlockedSession: _r } = await import("@/lib/gate.server"); await _r();
  const supabase = (await import("@/integrations/supabase/server-client")).getServerSupabase();
  const all: any[] = [];
  const step = 1000;
  let from = 0;
  while (true) {
    const { data, error } = await supabase
      .from("produtos")
      .select("referencia, cor, descricao, nome_parceiro")
      .order("referencia", { ascending: true })
      .range(from, from + step - 1);
    if (error) throw new Error(error.message);
    all.push(...(data || []));
    if (!data || data.length < step) break;
    from += step;
  }
  return all;
});

// ============ CRUD SIMPLES (só nome) ============

// ---- TRANSPORTADORAS ----
export const listTransportadoras = createServerFn({ method: "GET" }).handler(async () => {
  const { requireUnlockedSession: _r } = await import("@/lib/gate.server"); await _r();
  const supabase = (await import("@/integrations/supabase/server-client")).getServerSupabase();
  const { data, error } = await supabase.from("transportadoras").select("*").order("nome");
  if (error) throw new Error(error.message);
  return (data || []) as Array<{ id: string; nome: string }>;
});
export const upsertTransportadora = createServerFn({ method: "POST" })
  .validator((d: { id?: string; nome: string }) => d)
  .handler(async ({ data }) => {
    const { requireUnlockedSession: _r } = await import("@/lib/gate.server"); await _r();
    const supabase = (await import("@/integrations/supabase/server-client")).getServerSupabase();
    const nome = (data.nome || "").trim();
    if (!nome) throw new Error("Nome é obrigatório");
    if (data.id) {
      const { error } = await supabase.from("transportadoras").update({ nome }).eq("id", data.id);
      if (error) throw new Error(error.message);
      return { ok: true, id: data.id };
    }
    const { data: ins, error } = await supabase.from("transportadoras").insert({ nome }).select().single();
    if (error) throw new Error(error.message);
    return { ok: true, id: ins.id };
  });
export const deleteTransportadora = createServerFn({ method: "POST" })
  .validator((d: { id: string }) => d)
  .handler(async ({ data }) => {
    const { requireUnlockedSession: _r } = await import("@/lib/gate.server"); await _r();
    const supabase = (await import("@/integrations/supabase/server-client")).getServerSupabase();
    const { error } = await supabase.from("transportadoras").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ---- CONFERENTES ----
export const listConferentes = createServerFn({ method: "GET" }).handler(async () => {
  const { requireUnlockedSession: _r } = await import("@/lib/gate.server"); await _r();
  const supabase = (await import("@/integrations/supabase/server-client")).getServerSupabase();
  const { data, error } = await supabase.from("conferentes").select("id, nome, cd").order("nome");
  if (error) throw new Error(error.message);
  return (data || []) as Array<{ id: string; nome: string; cd: string | null }>;
});
export const upsertConferente = createServerFn({ method: "POST" })
  .validator((d: { id?: string; nome: string; cd?: string | null }) => d)
  .handler(async ({ data }) => {
    const { requireUnlockedSession: _r } = await import("@/lib/gate.server"); await _r();
    const supabase = (await import("@/integrations/supabase/server-client")).getServerSupabase();
    const nome = (data.nome || "").trim();
    if (!nome) throw new Error("Nome é obrigatório");
    const cd = data.cd ? String(data.cd).trim().toUpperCase() : null;
    const row = { nome, cd } as any;
    if (data.id) {
      const { error } = await supabase.from("conferentes").update(row).eq("id", data.id);
      if (error) throw new Error(error.message);
      return { ok: true, id: data.id };
    }
    const { data: ins, error } = await supabase.from("conferentes").insert(row).select().single();
    if (error) throw new Error(error.message);
    return { ok: true, id: ins.id };
  });
export const deleteConferente = createServerFn({ method: "POST" })
  .validator((d: { id: string }) => d)
  .handler(async ({ data }) => {
    const { requireUnlockedSession: _r } = await import("@/lib/gate.server"); await _r();
    const supabase = (await import("@/integrations/supabase/server-client")).getServerSupabase();
    const { error } = await supabase.from("conferentes").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });


// ---- MOTIVOS ----
export const listMotivos = createServerFn({ method: "GET" }).handler(async () => {
  const { requireUnlockedSession: _r } = await import("@/lib/gate.server"); await _r();
  const supabase = (await import("@/integrations/supabase/server-client")).getServerSupabase();
  const { data, error } = await supabase.from("motivos").select("*").order("nome");
  if (error) throw new Error(error.message);
  return (data || []) as Array<{ id: string; nome: string }>;
});
export const upsertMotivo = createServerFn({ method: "POST" })
  .validator((d: { id?: string; nome: string }) => d)
  .handler(async ({ data }) => {
    const { requireUnlockedSession: _r } = await import("@/lib/gate.server"); await _r();
    const supabase = (await import("@/integrations/supabase/server-client")).getServerSupabase();
    const nome = (data.nome || "").trim();
    if (!nome) throw new Error("Nome é obrigatório");
    if (data.id) {
      const { error } = await supabase.from("motivos").update({ nome }).eq("id", data.id);
      if (error) throw new Error(error.message);
      return { ok: true, id: data.id };
    }
    const { data: ins, error } = await supabase.from("motivos").insert({ nome }).select().single();
    if (error) throw new Error(error.message);
    return { ok: true, id: ins.id };
  });
export const deleteMotivo = createServerFn({ method: "POST" })
  .validator((d: { id: string }) => d)
  .handler(async ({ data }) => {
    const { requireUnlockedSession: _r } = await import("@/lib/gate.server"); await _r();
    const supabase = (await import("@/integrations/supabase/server-client")).getServerSupabase();
    const { error } = await supabase.from("motivos").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

// ---- CDS ----
export type CD = {
  id: string;
  nome: string;
  cnpj: string | null;
  endereco: string | null;
  bairro: string | null;
  cep: string | null;
  municipio: string | null;
  uf: string | null;
  inscricao_estadual: string | null;
};

const CD_FULL_SELECT = "id, nome, cnpj, endereco, bairro, cep, municipio, uf, inscricao_estadual";
const CD_BASIC_SELECT = "id, nome, cnpj, endereco";

const isCdsTableMissing = (err: any) =>
  Boolean(
    err &&
      (err.code === "PGRST205" ||
        err.code === "42P01" ||
        /relation .*cds.* does not exist|Could not find the table .*cds/i.test(String(err.message || ""))),
  );

const isCdsColumnsMissing = (err: any) =>
  Boolean(
    err &&
      (err.code === "42703" ||
        err.code === "PGRST204" ||
        /Could not find the '[^']+' column|column .* does not exist/i.test(String(err.message || ""))),
  );

const normalizeCdRow = (r: any): CD => ({
  id: String(r.id),
  nome: String(r.nome || ""),
  cnpj: r.cnpj ?? null,
  endereco: r.endereco ?? null,
  bairro: r.bairro ?? null,
  cep: r.cep ?? null,
  municipio: r.municipio ?? null,
  uf: r.uf ?? null,
  inscricao_estadual: r.inscricao_estadual ?? null,
});

async function getDistinctExistingCDs(supabase: any): Promise<string[]> {
  const set = new Set<string>(["ES", "PB", "TO"]);
  try {
    const [f, r, g, c] = await Promise.all([
      supabase.from("chamados_faltas").select("cd"),
      supabase.from("chamados_recall").select("cd"),
      supabase.from("chamados_gato").select("cd"),
      supabase.from("conferentes").select("cd"),
    ]);
    for (const res of [f, r, g, c]) {
      for (const row of res?.data || []) {
        const val = String(row?.cd || "").trim().toUpperCase();
        if (val) set.add(val);
      }
    }
  } catch { /* fallback apenas nos padrões ES, PB, TO */ }
  return Array.from(set).sort();
}

export const listCDs = createServerFn({ method: "GET" }).handler(async () => {
  const { requireUnlockedSession: _r } = await import("@/lib/gate.server"); await _r();
  const supabase = (await import("@/integrations/supabase/server-client")).getServerSupabase();

  let columnsMissing = false;
  let { data, error } = await supabase.from("cds" as any).select(CD_FULL_SELECT).order("nome");

  if (isCdsTableMissing(error)) {
    const defaults = await getDistinctExistingCDs(supabase);
    return {
      rows: defaults.map((nome) => normalizeCdRow({ id: `default-${nome}`, nome })),
      tableMissing: true,
      columnsMissing: false,
    };
  }

  if (isCdsColumnsMissing(error)) {
    columnsMissing = true;
    const resBasic = await supabase.from("cds" as any).select(CD_BASIC_SELECT).order("nome");
    data = resBasic.data;
    error = resBasic.error;
  }

  if (error) throw new Error(error.message);

  // Se a tabela existir mas ainda estiver vazia, popula automaticamente com os CDs existentes
  if (!data || data.length === 0) {
    const defaults = await getDistinctExistingCDs(supabase);
    const seedRows = defaults.map((nome) => ({ nome }));
    await (supabase.from("cds" as any) as any).upsert(seedRows, { onConflict: "nome", ignoreDuplicates: true });
    const selectCols = columnsMissing ? CD_BASIC_SELECT : CD_FULL_SELECT;
    const { data: seeded, error: eSeed } = await supabase.from("cds" as any).select(selectCols).order("nome");
    if (eSeed) throw new Error(eSeed.message);
    return { rows: (seeded || []).map(normalizeCdRow), tableMissing: false, columnsMissing };
  }

  return { rows: (data || []).map(normalizeCdRow), tableMissing: false, columnsMissing };
});

async function saveCdWithColumnFallback(
  runQuery: (payload: Record<string, any>) => Promise<{ data?: any; error: any }>,
  initialRow: Record<string, any>,
) {
  const payload = { ...initialRow };
  const dropped: string[] = [];
  let res = await runQuery(payload);

  for (let i = 0; i < 6 && res.error && isCdsColumnsMissing(res.error); i++) {
    const msg = String(res.error.message || "");
    const m = /Could not find the '([^']+)' column|column (?:cds\.)?([a-z_]+) does not exist/i.exec(msg);
    const col = m?.[1] || m?.[2];
    if (!col || !(col in payload)) break;
    dropped.push(col);
    delete payload[col];
    res = await runQuery(payload);
  }
  return { ...res, dropped };
}

export const upsertCD = createServerFn({ method: "POST" })
  .validator((d: {
    id?: string;
    nome: string;
    cnpj?: string | null;
    endereco?: string | null;
    bairro?: string | null;
    cep?: string | null;
    municipio?: string | null;
    uf?: string | null;
    inscricao_estadual?: string | null;
  }) => d)
  .handler(async ({ data }) => {
    const { requireUnlockedSession: _r } = await import("@/lib/gate.server"); await _r();
    const supabase = (await import("@/integrations/supabase/server-client")).getServerSupabase();
    const nome = String(data.nome || "").trim().toUpperCase();
    if (!nome) throw new Error("A sigla/nome do CD é obrigatória.");
    const clean = (v?: string | null) => {
      const s = String(v || "").trim();
      return s === "" ? null : s;
    };
    const row = {
      nome,
      cnpj: clean(data.cnpj),
      endereco: clean(data.endereco),
      bairro: clean(data.bairro),
      cep: clean(data.cep),
      municipio: clean(data.municipio),
      uf: clean(data.uf)?.toUpperCase() || null,
      inscricao_estadual: clean(data.inscricao_estadual),
    };

    const warnIfDropped = (dropped: string[]) =>
      dropped.length > 0
        ? "CD salvo, mas as novas colunas (Bairro, CEP, Município, UF, Inscrição Estadual) ainda não existem no Supabase. Execute o SQL exibido no topo da tela."
        : undefined;

    if (data.id && !String(data.id).startsWith("default-")) {
      const res = await saveCdWithColumnFallback(
        async (p) => await (supabase.from("cds" as any) as any).update(p).eq("id", data.id),
        row,
      );
      if (isCdsTableMissing(res.error)) {
        throw new Error("A tabela 'public.cds' ainda não foi criada no Supabase. Execute o script SQL exibido no topo da tela.");
      }
      if (res.error) throw new Error(res.error.message);
      return { ok: true, id: data.id, warning: warnIfDropped(res.dropped) };
    }

    const { data: existing } = await (supabase.from("cds" as any) as any).select("id").ilike("nome", nome).limit(1).maybeSingle();
    if (existing?.id) {
      const res = await saveCdWithColumnFallback(
        async (p) => await (supabase.from("cds" as any) as any).update(p).eq("id", existing.id),
        row,
      );
      if (res.error) throw new Error(res.error.message);
      return { ok: true, id: existing.id, warning: warnIfDropped(res.dropped) };
    }

    const res = await saveCdWithColumnFallback(
      async (p) => await (supabase.from("cds" as any) as any).insert(p).select().single(),
      row,
    );
    if (isCdsTableMissing(res.error)) {
      throw new Error("A tabela 'public.cds' ainda não foi criada no Supabase. Execute o script SQL exibido no topo da tela.");
    }
    if (res.error) throw new Error(res.error.message);
    return { ok: true, id: res.data?.id, warning: warnIfDropped(res.dropped) };
  });

export const deleteCD = createServerFn({ method: "POST" })
  .validator((d: { id: string }) => d)
  .handler(async ({ data }) => {
    const { requireUnlockedSession: _r } = await import("@/lib/gate.server"); await _r();
    if (!data.id || String(data.id).startsWith("default-")) {
      throw new Error("Execute primeiro o SQL de criação da tabela 'public.cds' para editar ou remover registros.");
    }
    const supabase = (await import("@/integrations/supabase/server-client")).getServerSupabase();
    const { error } = await supabase.from("cds" as any).delete().eq("id", data.id);
    if (isCdsTableMissing(error)) {
      throw new Error("A tabela 'public.cds' ainda não foi criada no Supabase.");
    }
    if (error) throw new Error(error.message);
    return { ok: true };
  });

