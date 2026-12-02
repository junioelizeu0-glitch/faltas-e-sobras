import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Plus, Loader2, Save, X, Search, Pencil, Trash2, AlertTriangle, Copy, Check, Warehouse } from "lucide-react";
import Pagination from "./Pagination";
import { listCDs, upsertCD, deleteCD, type CD } from "@/lib/cadastros.functions";

const PAGE_SIZE = 30;

const CREATE_CDS_SQL = `-- Executar no SQL Editor do Supabase para ativar a tabela de CDs
CREATE TABLE IF NOT EXISTS public.cds (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  nome TEXT NOT NULL UNIQUE,
  cnpj TEXT,
  endereco TEXT,
  bairro TEXT,
  cep TEXT,
  municipio TEXT,
  uf TEXT,
  inscricao_estadual TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

REVOKE ALL ON public.cds FROM anon, authenticated;
GRANT ALL ON public.cds TO service_role;
ALTER TABLE public.cds ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS trg_cds_updated ON public.cds;
CREATE TRIGGER trg_cds_updated
  BEFORE UPDATE ON public.cds
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS trg_audit_cds ON public.cds;
CREATE TRIGGER trg_audit_cds
  AFTER INSERT OR UPDATE OR DELETE ON public.cds
  FOR EACH ROW EXECUTE FUNCTION public.log_changes();

INSERT INTO public.cds (nome) VALUES ('ES'), ('PB'), ('TO')
ON CONFLICT (nome) DO NOTHING;`;

const ADD_COLUMNS_SQL = `-- Executar no SQL Editor do Supabase para adicionar os novos campos em public.cds
ALTER TABLE public.cds
  ADD COLUMN IF NOT EXISTS bairro TEXT,
  ADD COLUMN IF NOT EXISTS cep TEXT,
  ADD COLUMN IF NOT EXISTS municipio TEXT,
  ADD COLUMN IF NOT EXISTS uf TEXT,
  ADD COLUMN IF NOT EXISTS inscricao_estadual TEXT;

UPDATE public.cds
SET
  endereco = COALESCE(NULLIF(TRIM(endereco), ''), 'R MANOEL CESAR DE MELO, S/N GALPAOCT'),
  bairro = COALESCE(NULLIF(TRIM(bairro), ''), 'DISTRITO INDUSTRIAL DE ALHANDRA'),
  cep = COALESCE(NULLIF(TRIM(cep), ''), '58.320-000'),
  municipio = COALESCE(NULLIF(TRIM(municipio), ''), 'ALHANDRA'),
  uf = COALESCE(NULLIF(TRIM(uf), ''), 'PB'),
  inscricao_estadual = COALESCE(NULLIF(TRIM(inscricao_estadual), ''), '163885761')
WHERE UPPER(TRIM(nome)) = 'PB';

UPDATE public.cds
SET
  endereco = COALESCE(NULLIF(TRIM(endereco), ''), 'AVENIDA SETECENTOS, S/N QUADRA 12 - GALPAO 2 - MOD 01 - TIMS'),
  bairro = COALESCE(NULLIF(TRIM(bairro), ''), 'TERMINAL INTERMODAL DA SERRA'),
  cep = COALESCE(NULLIF(TRIM(cep), ''), '29.161-414'),
  municipio = COALESCE(NULLIF(TRIM(municipio), ''), 'SERRA'),
  uf = COALESCE(NULLIF(TRIM(uf), ''), 'ES'),
  inscricao_estadual = COALESCE(NULLIF(TRIM(inscricao_estadual), ''), '83500162')
WHERE UPPER(TRIM(nome)) = 'ES';`;

const EMPTY_CD: CD = {
  id: "",
  nome: "",
  cnpj: "",
  endereco: "",
  bairro: "",
  cep: "",
  municipio: "",
  uf: "",
  inscricao_estadual: "",
};

function formatCnpj(v: string) {
  const d = String(v || "").replace(/\D/g, "").slice(0, 14);
  return d
    .replace(/^(\d{2})(\d)/, "$1.$2")
    .replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d)/, ".$1/$2")
    .replace(/(\d{4})(\d)/, "$1-$2");
}

function formatCep(v: string) {
  const d = String(v || "").replace(/\D/g, "").slice(0, 8);
  if (d.length <= 2) return d;
  if (d.length <= 5) return `${d.slice(0, 2)}.${d.slice(2)}`;
  return `${d.slice(0, 2)}.${d.slice(2, 5)}-${d.slice(5)}`;
}

export default function CadastroCDs() {
  const list = useServerFn(listCDs);
  const up = useServerFn(upsertCD);
  const del = useServerFn(deleteCD);

  const [rows, setRows] = useState<CD[]>([]);
  const [tableMissing, setTableMissing] = useState(false);
  const [columnsMissing, setColumnsMissing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busca, setBusca] = useState("");
  const [editing, setEditing] = useState<CD | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [lookupCnpj, setLookupCnpj] = useState(false);
  const [page, setPage] = useState(0);

  const load = async () => {
    setLoading(true);
    try {
      const res: any = await list();
      setRows(res?.rows || []);
      setTableMissing(!!res?.tableMissing);
      setColumnsMissing(!!res?.columnsMissing);
    } catch (e: any) {
      toast.error(e?.message || "Erro ao carregar CDs");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const filtered = useMemo(() => {
    const q = busca.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) =>
      [r.nome, r.cnpj, r.endereco, r.bairro, r.cep, r.municipio, r.uf, r.inscricao_estadual]
        .some((v) => String(v ?? "").toLowerCase().includes(q)),
    );
  }, [rows, busca]);

  useEffect(() => { setPage(0); }, [busca, rows.length]);
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = useMemo(() => filtered.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE), [filtered, page]);

  const activeSql = tableMissing ? CREATE_CDS_SQL : ADD_COLUMNS_SQL;

  const copySql = () => {
    navigator.clipboard.writeText(activeSql);
    setCopied(true);
    toast.success("SQL copiado para a área de transferência!");
    setTimeout(() => setCopied(false), 2000);
  };

  const buscarCnpj = async () => {
    if (!editing) return;
    const digits = String(editing.cnpj || "").replace(/\D/g, "");
    if (digits.length !== 14) {
      toast.error("Informe um CNPJ com 14 dígitos.");
      return;
    }
    setLookupCnpj(true);
    try {
      const resp = await fetch(`https://brasilapi.com.br/api/cnpj/v1/${digits}`);
      if (!resp.ok) throw new Error("CNPJ não encontrado.");
      const j: any = await resp.json();
      const logradouro = [j.descricao_tipo_de_logradouro, j.logradouro].filter(Boolean).join(" ");
      const enderecoLinha = [
        logradouro,
        j.numero ? `, ${j.numero}` : "",
        j.complemento ? ` - ${j.complemento}` : "",
      ].join("").trim();
      setEditing((prev) =>
        prev
          ? {
              ...prev,
              cnpj: formatCnpj(digits),
              endereco: enderecoLinha || prev.endereco || "",
              bairro: j.bairro || prev.bairro || "",
              cep: j.cep ? formatCep(String(j.cep)) : prev.cep || "",
              municipio: j.municipio || prev.municipio || "",
              uf: j.uf ? String(j.uf).toUpperCase() : prev.uf || "",
            }
          : prev,
      );
      toast.success("Dados de endereço preenchidos pelo CNPJ");
    } catch (e: any) {
      toast.error(e?.message || "Não foi possível consultar o CNPJ");
    } finally {
      setLookupCnpj(false);
    }
  };

  const save = async () => {
    if (!editing) return;
    if (!editing.nome?.trim()) {
      setErr("A sigla/nome do CD é obrigatória.");
      return;
    }
    setErr(null);
    setSaving(true);
    try {
      const res: any = await up({
        data: {
          id: editing.id || undefined,
          nome: editing.nome.trim().toUpperCase(),
          cnpj: editing.cnpj ? editing.cnpj.trim() : null,
          endereco: editing.endereco ? editing.endereco.trim() : null,
          bairro: editing.bairro ? editing.bairro.trim() : null,
          cep: editing.cep ? editing.cep.trim() : null,
          municipio: editing.municipio ? editing.municipio.trim() : null,
          uf: editing.uf ? editing.uf.trim().toUpperCase() : null,
          inscricao_estadual: editing.inscricao_estadual ? editing.inscricao_estadual.trim() : null,
        },
      });
      toast.success("CD salvo com sucesso!");
      if (res?.warning) toast.warning(res.warning);
      setEditing(null);
      await load();
    } catch (e: any) {
      const msg = e?.message || "Erro ao salvar CD";
      setErr(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const remove = async (r: CD) => {
    if (!confirm(`Remover o CD "${r.nome}"?`)) return;
    try {
      await del({ data: { id: r.id } });
      toast.success("CD removido com sucesso!");
      await load();
    } catch (e: any) {
      toast.error(e?.message || "Erro ao remover CD");
    }
  };

  return (
    <div className="flex-1 min-h-screen bg-[#F4F6F5] p-4 md:p-6 space-y-6 text-slate-800 font-sans">
      <div className="w-full bg-white rounded-2xl border border-slate-200/70 shadow-[0_2px_10px_rgba(0,0,0,0.03)] p-6 space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200/70 text-emerald-700 flex items-center justify-center shrink-0">
              <Warehouse className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900 tracking-tight">Cadastro de CDs</h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Centros de Distribuição com CNPJ, endereço completo e Inscrição Estadual. Total: {filtered.length} CDs
              </p>
            </div>
          </div>
          <button
            onClick={() => {
              setErr(null);
              setEditing({ ...EMPTY_CD });
            }}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl cursor-pointer shadow-xs transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Novo CD</span>
          </button>
        </header>

        {(tableMissing || columnsMissing) && (
          <div className="p-4 md:p-5 rounded-2xl bg-amber-50/90 border border-amber-200 text-amber-900 text-xs space-y-3 shadow-xs">
            <div className="flex items-start gap-2.5 font-bold text-amber-900 text-sm">
              <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
              <div>
                <span>
                  {tableMissing
                    ? "Tabela public.cds ainda não foi criada no Supabase"
                    : "Novas colunas de endereço e Inscrição Estadual pendentes em public.cds"}
                </span>
                <p className="text-xs font-normal text-amber-800 mt-1">
                  {tableMissing
                    ? "Os CDs padrão (ES, PB, TO) já estão visíveis abaixo. Para salvar no banco de dados, execute o SQL abaixo no SQL Editor do Supabase:"
                    : "Execute o SQL abaixo no SQL Editor do Supabase para ativar os campos Bairro / Distrito, CEP, Município, UF e Inscrição Estadual (já preenchendo PB e ES):"}
                </p>
              </div>
            </div>
            <div className="relative mt-2">
              <pre className="bg-slate-900 text-slate-100 p-4 rounded-xl font-mono text-[11px] leading-relaxed overflow-x-auto border border-slate-800">
{activeSql}
              </pre>
              <button
                onClick={copySql}
                className="absolute top-3 right-3 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg transition-colors cursor-pointer shadow-xs"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? "Copiado!" : "Copiar SQL"}</span>
              </button>
            </div>
          </div>
        )}

        <div className="relative max-w-md">
          <input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar por CD, CNPJ, endereço, município, CEP ou IE..."
            className="w-full pl-3.5 pr-9 py-2 text-xs border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 font-medium shadow-xs"
          />
          <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
        </div>

        <div className="bg-white border border-slate-200/80 rounded-xl shadow-xs overflow-x-auto w-full">
          {loading ? (
            <div className="p-12 text-center text-slate-500">
              <Loader2 className="inline w-6 h-6 animate-spin mr-2 text-emerald-600" />
              <span>Carregando CDs...</span>
            </div>
          ) : (
            <table className="min-w-full text-xs text-left border-collapse">
              <thead className="bg-slate-50/80 text-slate-500 font-semibold uppercase tracking-wider text-xs border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3.5 whitespace-nowrap">CD</th>
                  <th className="px-4 py-3.5 whitespace-nowrap">CNPJ</th>
                  <th className="px-4 py-3.5">Endereço</th>
                  <th className="px-4 py-3.5">Bairro / Distrito</th>
                  <th className="px-4 py-3.5 whitespace-nowrap">CEP</th>
                  <th className="px-4 py-3.5">Município</th>
                  <th className="px-4 py-3.5 whitespace-nowrap">UF</th>
                  <th className="px-4 py-3.5 whitespace-nowrap">Inscrição Estadual</th>
                  <th className="px-4 py-3.5 text-right whitespace-nowrap">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {paginated.map((r) => (
                  <tr
                    key={r.id}
                    onClick={() => { setErr(null); setEditing({ ...EMPTY_CD, ...r }); }}
                    className="hover:bg-slate-50/50 transition-colors cursor-pointer"
                  >
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200/60">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                        {r.nome}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 font-mono font-medium text-slate-700 whitespace-nowrap">
                      {r.cnpj || "—"}
                    </td>
                    <td className="px-4 py-3.5 text-slate-700 font-medium max-w-[280px] truncate" title={r.endereco || ""}>
                      {r.endereco || "—"}
                    </td>
                    <td className="px-4 py-3.5 text-slate-600 font-medium max-w-[200px] truncate" title={r.bairro || ""}>
                      {r.bairro || "—"}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-slate-600 whitespace-nowrap">
                      {r.cep || "—"}
                    </td>
                    <td className="px-4 py-3.5 text-slate-600 font-medium whitespace-nowrap">
                      {r.municipio || "—"}
                    </td>
                    <td className="px-4 py-3.5 font-bold text-slate-700 whitespace-nowrap">
                      {r.uf || "—"}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-slate-700 whitespace-nowrap">
                      {r.inscricao_estadual || "—"}
                    </td>
                    <td className="px-4 py-3.5 text-right space-x-1 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                      <button
                        onClick={() => { setErr(null); setEditing({ ...EMPTY_CD, ...r }); }}
                        title="Editar"
                        className="inline-flex items-center p-1.5 text-emerald-700 hover:bg-emerald-50 rounded-lg transition-colors cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => remove(r)}
                        title="Excluir"
                        className="inline-flex items-center p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={9} className="px-5 py-8 text-center text-slate-400">
                      Nenhum CD encontrado.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </div>

        <Pagination page={page} totalPages={totalPages} onChange={setPage} totalItems={filtered.length} pageSize={PAGE_SIZE} />
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden border border-slate-200">
            <div className="shrink-0 flex items-center justify-between px-4 sm:px-6 py-4 border-b border-slate-200 bg-slate-50">
              <h3 className="font-bold text-slate-900">
                {editing.id && !editing.id.startsWith("default-") ? `Editar CD — ${editing.nome}` : editing.nome ? `Completar CD — ${editing.nome}` : "Novo CD"}
              </h3>
              <button onClick={() => setEditing(null)} className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-pointer transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto min-h-0 p-4 sm:p-6 space-y-4 text-xs pb-8">
              {err && (
                <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl p-3 font-semibold">
                  {err}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
                <label className="sm:col-span-3 block">
                  <span className="font-semibold text-slate-600">CD (Sigla) *</span>
                  <input
                    autoFocus
                    value={editing.nome}
                    onChange={(e) => setEditing({ ...editing, nome: e.target.value.toUpperCase() })}
                    placeholder="Ex.: ES"
                    className="mt-1.5 w-full text-sm rounded-xl border border-slate-200 px-3.5 py-2.5 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 bg-white font-bold uppercase"
                  />
                </label>

                <div className="sm:col-span-5">
                  <span className="font-semibold text-slate-600 block">CNPJ</span>
                  <div className="mt-1.5 flex items-center gap-1.5">
                    <input
                      value={editing.cnpj || ""}
                      onChange={(e) => setEditing({ ...editing, cnpj: formatCnpj(e.target.value) })}
                      placeholder="00.000.000/0000-00"
                      className="flex-1 min-w-0 text-sm rounded-xl border border-slate-200 px-3 py-2.5 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 bg-white font-mono"
                    />
                    <button
                      type="button"
                      onClick={buscarCnpj}
                      disabled={lookupCnpj}
                      title="Consultar dados pelo CNPJ"
                      className="inline-flex items-center gap-1 px-2.5 py-2.5 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200/80 rounded-xl transition-colors cursor-pointer disabled:opacity-50 shrink-0"
                    >
                      {lookupCnpj ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <label className="sm:col-span-4 block">
                  <span className="font-semibold text-slate-600">Inscrição Estadual</span>
                  <input
                    value={editing.inscricao_estadual || ""}
                    onChange={(e) => setEditing({ ...editing, inscricao_estadual: e.target.value })}
                    placeholder="Ex.: 83500162"
                    className="mt-1.5 w-full text-sm rounded-xl border border-slate-200 px-3.5 py-2.5 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 bg-white font-mono"
                  />
                </label>
              </div>

              <label className="block">
                <span className="font-semibold text-slate-600">Endereço</span>
                <input
                  value={editing.endereco || ""}
                  onChange={(e) => setEditing({ ...editing, endereco: e.target.value })}
                  placeholder="Ex.: AVENIDA SETECENTOS, S/N QUADRA 12 - GALPAO 2 - MOD 01 - TIMS"
                  className="mt-1.5 w-full text-sm rounded-xl border border-slate-200 px-3.5 py-2.5 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 bg-white font-medium"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
                <label className="sm:col-span-5 block">
                  <span className="font-semibold text-slate-600">Bairro / Distrito</span>
                  <input
                    value={editing.bairro || ""}
                    onChange={(e) => setEditing({ ...editing, bairro: e.target.value })}
                    placeholder="Ex.: TERMINAL INTERMODAL DA SERRA"
                    className="mt-1.5 w-full text-sm rounded-xl border border-slate-200 px-3.5 py-2.5 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 bg-white font-medium"
                  />
                </label>

                <label className="sm:col-span-3 block">
                  <span className="font-semibold text-slate-600">CEP</span>
                  <input
                    value={editing.cep || ""}
                    onChange={(e) => setEditing({ ...editing, cep: formatCep(e.target.value) })}
                    placeholder="00.000-000"
                    className="mt-1.5 w-full text-sm rounded-xl border border-slate-200 px-3.5 py-2.5 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 bg-white font-mono"
                  />
                </label>

                <label className="sm:col-span-3 block">
                  <span className="font-semibold text-slate-600">Município</span>
                  <input
                    value={editing.municipio || ""}
                    onChange={(e) => setEditing({ ...editing, municipio: e.target.value })}
                    placeholder="Ex.: SERRA"
                    className="mt-1.5 w-full text-sm rounded-xl border border-slate-200 px-3.5 py-2.5 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 bg-white font-medium"
                  />
                </label>

                <label className="sm:col-span-1 block">
                  <span className="font-semibold text-slate-600">UF</span>
                  <input
                    value={editing.uf || ""}
                    maxLength={2}
                    onChange={(e) => setEditing({ ...editing, uf: e.target.value.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 2) })}
                    placeholder="ES"
                    className="mt-1.5 w-full text-sm rounded-xl border border-slate-200 px-2.5 py-2.5 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 bg-white font-bold uppercase text-center"
                  />
                </label>
              </div>
            </div>
            <div className="shrink-0 flex justify-end gap-3 px-4 sm:px-6 py-3.5 border-t border-slate-200 bg-slate-50">
              <button onClick={() => setEditing(null)} className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer">
                Cancelar
              </button>
              <button
                onClick={save}
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl disabled:opacity-50 transition-colors cursor-pointer shadow-xs"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                <span>Salvar</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
