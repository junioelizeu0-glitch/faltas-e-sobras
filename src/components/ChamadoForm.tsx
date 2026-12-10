import { useEffect, useMemo, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Loader2, CheckCircle2, AlertCircle, Save, Plus, Trash2, Search, X, Pencil, ClipboardCheck, FileText } from "lucide-react";

const fmtBR = (iso: string | null | undefined) => {
  if (!iso) return "";
  const s = String(iso).slice(0, 10);
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : s;
};
import { createChamadoCompleto, updateChamadoCompleto, getChamadoCompleto, listTarefas, listEtapasCatalogo, deleteChamado } from "@/lib/chamados.functions";
import {
  listTransportadoras, listConferentes, listMotivos, searchProdutos,
  upsertTransportadora, deleteTransportadora,
  upsertConferente, deleteConferente,
  upsertMotivo, deleteMotivo,
  listCDs,
} from "@/lib/cadastros.functions";
import { getLojaByNumero, getParceiroByLoja, type Loja } from "@/lib/lojas.functions";
import { diasUteisEntre, parseISO, calcDataPrevista } from "@/lib/business-days";
import CadastroSimples from "./CadastroSimples";
import CadastroLojas from "./CadastroLojas";
import Combobox from "./Combobox";


const STATUS_CHAMADO_OPCOES = ["Pendente Monitoramento", "Aprovado", "Recusado"];
const STATUS_CHAMADO_RECALL_OPCOES = ["Aprovado", "Recusado"];
const STATUS_CHAMADO_GATO_OPCOES = ["Em Aberto", "Finalizado"];
const SITUACAO_OPCOES = [
  "Aguardando monitoramento", "Chamado Aprovado", "Finalizar Chamado",
  "Aguardando NF Espelho", "Validação NF Espelho",
  "Aguardando NFD", "Emitir NFD", "Importação NF", "Dados Bancários",
  "Enviada Solicitação Provisionamento", "Pendente Provisionamento Financeiro",
  "Pagamento Provisionado", "Chamado Recusado", "Sem retorno (Finalizado)", "Finalizado",
];
const SITUACAO_RECALL_OPCOES = [
  "Aguardando monitoramento", "Chamado Aprovado", "Importação NF", "Chamado Recusado", "Finalizar Chamado", "Finalizado",
];
const TIPO_OPCOES = ["Franquia", "Própria"];
const CD_OPCOES = ["ES", "PB", "TO"];

const hojeISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const primeiroDiaMesISO = (iso: string) => {
  const d = parseISO(iso);
  return d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01` : "";
};
function calcularSLA(dtAbertura: string, dtFim: string) {
  const i = parseISO(dtAbertura); if (!i) return "";
  const f = parseISO(dtFim); if (!f) return "Em Aberto";
  return diasUteisEntre(i, f) <= 60 ? "Dentro do SLA" : "Fora do SLA";
}

type Referencia = { id?: string; referencia: string; cor: string; descricao: string; fornecedor: string; tamanho: string; quantidade: string };
type Etapa = { id?: string; tarefa_id: string | null; nome_tarefa: string; dias_uteis_previsto: number | null; dt_inicio: string; dt_fim: string };

type Props = {
  mode: "novo" | "editar";
  chamadoId?: string;
  initialChamado?: any;
  onSaved?: () => void;
  onCancel?: () => void;
  onClose?: () => void;
  onDeleted?: () => void;
  compact?: boolean; // se true, sem cabeçalho externo (uso em modal)
  tabela?: "faltas" | "sobras" | "recall" | "gato";
};

export default function ChamadoForm({ mode: modeProp, chamadoId: chamadoIdProp, initialChamado, onSaved, onCancel, onClose, onDeleted, compact, tabela = "faltas" }: Props) {
  // Estado interno para transição automática de "novo" -> "editar" após primeiro save
  const [mode, setMode] = useState<"novo" | "editar">(modeProp);
  const [chamadoId, setChamadoId] = useState<string | undefined>(chamadoIdProp);
  useEffect(() => { setMode(modeProp); setChamadoId(chamadoIdProp); }, [modeProp, chamadoIdProp]);

  const createFn = useServerFn(createChamadoCompleto);
  const updateFn = useServerFn(updateChamadoCompleto);
  const getFn = useServerFn(getChamadoCompleto);
  const delFn = useServerFn(deleteChamado);

  const listTarefasFn = useServerFn(listTarefas);
  const listEtapasCatalogoFn = useServerFn(listEtapasCatalogo);
  const listTFn = useServerFn(listTransportadoras);
  const listCFn = useServerFn(listConferentes);
  const listMFn = useServerFn(listMotivos);
  const listCDsFn = useServerFn(listCDs);

  const [tab, setTab] = useState<"cadastro" | "referencias" | "etapas">("cadastro");
  const [tarefas, setTarefas] = useState<Array<{ id: string; nome: string; dias_uteis: number }>>([]);
  const [etapasCatalogo, setEtapasCatalogo] = useState<Array<{ id: string; nome: string; dias_uteis: number }>>([]);
  const [transp, setTransp] = useState<string[]>([]);
  const [confs, setConfs] = useState<string[]>([]);
  const [motivos, setMotivos] = useState<string[]>([]);
  const [cds, setCds] = useState<string[]>(CD_OPCOES);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);
  const [loading, setLoading] = useState(mode === "editar");
  const [manage, setManage] = useState<null | "transp" | "conf" | "motivo">(null);
  const [lojaOpen, setLojaOpen] = useState(false);
  const [lojaInfo, setLojaInfo] = useState<Loja | null>(null);
  const getLojaFn = useServerFn(getLojaByNumero);

  const [form, setForm] = useState<Record<string, string>>(() => ({
    Chamado: modeProp === "novo" ? "" : (initialChamado?.Chamado ? String(initialChamado.Chamado) : ""),
    GLPI: modeProp === "novo" ? "" : (initialChamado?.GLPI || initialChamado?.glpi ? String(initialChamado?.GLPI || initialChamado?.glpi) : ""),
    Loja: "", Tipo: "", NF: "",
    NFVenda: modeProp === "novo" ? "" : (initialChamado?.NFVenda || initialChamado?.nf_venda || initialChamado?.["NF Venda"] || ""),
    "Dt Emissão": "", CD: modeProp === "novo" ? "" : (initialChamado?.CD || ""),
    "Situação ": modeProp === "novo" ? (tabela === "recall" || tabela === "gato" ? "" : "Aguardando monitoramento") : (initialChamado?.["Situação "] || ""),
    "Dt Abertura": modeProp === "novo" ? "" : (initialChamado?.["Dt Abertura"] || ""),
    "Dt Finalização": "", "Dt Pagamento": "",
    "Status Pagamento": modeProp === "novo" ? "Não Pago" : (initialChamado?.["Status Pagamento"] || "Não Pago"),
    "Status Chamado": modeProp === "novo" ? (tabela === "recall" ? "Aprovado" : (tabela === "gato" ? "Em Aberto" : "Pendente Monitoramento")) : (initialChamado?.["Status Chamado"] || (tabela === "recall" ? "Aprovado" : (tabela === "gato" ? "Em Aberto" : "Pendente Monitoramento"))),
    Motivo: "", Transportadora: "", Conferente: "",
    _valor: "", Referencia: modeProp === "novo" ? "" : (initialChamado?.Referencia || initialChamado?.referencia || ""),
    Tamanho: modeProp === "novo" ? "" : (initialChamado?.Tamanho || initialChamado?.tamanho || ""),
    "Dt Fat": modeProp === "novo" ? "" : (initialChamado?.["Dt Fat"] || initialChamado?.dt_fat || ""),
    "Dt Programação Pagamento": modeProp === "novo" ? "" : (initialChamado?.["Dt Programação Pagamento"] || initialChamado?.dt_programacao_pagamento || ""),
    codigo_postagem: modeProp === "novo" ? "" : (initialChamado?.codigo_postagem || initialChamado?.["Código"] || ""),
    codigo_separador: modeProp === "novo" ? "" : (initialChamado?.codigo_separador || initialChamado?.["Código Separador"] || ""),
    etiqueta_original: modeProp === "novo" ? "Não" : (initialChamado?.etiqueta_original || initialChamado?.["Etiqueta original"] || "Não"),
  }));

  const [refs, setRefs] = useState<Referencia[]>([]);
  const [etapas, setEtapas] = useState<Etapa[]>([]);

  const statusOpcoes = useMemo(() => (tabela === "recall" ? STATUS_CHAMADO_RECALL_OPCOES : (tabela === "gato" ? STATUS_CHAMADO_GATO_OPCOES : STATUS_CHAMADO_OPCOES)), [tabela]);

  const situacaoOpcoes = useMemo(() => {
    const list = new Set<string>();
    (tarefas || []).forEach((t) => { if (t.nome) list.add(t.nome); });
    if (form["Situação "] && form["Situação "].trim()) list.add(form["Situação "]);
    return Array.from(list);
  }, [tarefas, form]);

  const cdOpcoes = useMemo(() => {
    const list = new Set<string>(cds.length ? cds : CD_OPCOES);
    if (form.CD && form.CD.trim()) list.add(form.CD.trim().toUpperCase());
    return Array.from(list);
  }, [cds, form.CD]);

  // Carrega listas + dados quando edita
  const loadListas = async () => {
    try {
      const tipoTarefas = tabela === "recall" ? "RECALL" : (tabela === "gato" ? "GATO" : (tabela === "sobras" ? "SOBRAS" : "FALTAS"));
      const [ta, etCat, tr, cf, mo, cdsRes] = await Promise.all([
        listTarefasFn({ data: { tipo: tipoTarefas } }),
        listEtapasCatalogoFn({ data: { tipo: tipoTarefas } }),
        listTFn(), listCFn(), listMFn(), listCDsFn(),
      ]);
      if (Array.isArray(ta)) setTarefas(ta.map((t) => ({ id: t.id, nome: t.nome, dias_uteis: t.dias_uteis })));
      if (Array.isArray(etCat)) {
        const etList = etCat.map((t) => ({ id: t.id, nome: t.nome, dias_uteis: t.dias_uteis }));
        setEtapasCatalogo(etList.length > 0 ? etList : (ta ?? []).map((t) => ({ id: t.id, nome: t.nome, dias_uteis: t.dias_uteis })));
      }
      if (Array.isArray(tr)) setTransp(tr.map((x) => x.nome));
      if (Array.isArray(cf)) setConfs(cf.map((x) => x.nome));
      if (Array.isArray(mo)) setMotivos(mo.map((x) => x.nome));
      const cdsArr = (cdsRes as any)?.rows;
      if (Array.isArray(cdsArr) && cdsArr.length > 0) {
        setCds(cdsArr.map((x: any) => String(x.nome || "").trim().toUpperCase()).filter(Boolean));
      }
    } catch (e) { /* silent */ }
  };
  useEffect(() => { loadListas(); }, [tabela]);

  const prevStatusRef = useRef<string>("");

  useEffect(() => {
    if (mode !== "editar" || !chamadoId) return;
    (async () => {
      setLoading(true);
      try {
        const res: any = await getFn({ data: { id: chamadoId, tabela: (tabela === "recall" ? "recall" : (tabela === "gato" ? "gato" : "faltas")) } });
        const c = res.chamado || {};
        // Sincroniza a ref ANTES do setForm para evitar que o auto-fill de status
        // sobrescreva a Situação carregada do banco.
        prevStatusRef.current = c.status_chamado || "";
        setForm({
          Chamado: String(c.chamado ?? ""),
          GLPI: String(c.glpi ?? c.GLPI ?? ""),
          Loja: String(c.loja ?? ""),
          Tipo: c.tipo || "Franquia",
          NF: String(c.nf ?? ""),
          NFVenda: String(c.nf_venda ?? c.NFVenda ?? c["NF Venda"] ?? ""),
          "Dt Emissão": c.dt_emissao || c.dt_fat || "",
          CD: c.cd || "",
          "Situação ": c.situacao || (tabela === "recall" || tabela === "gato" ? "" : "Aguardando monitoramento"),
          "Dt Abertura": c.dt_abertura || "",
          "Dt Finalização": c.dt_finalizacao || "",
          "Dt Pagamento": c.dt_pagamento || "",
          "Status Pagamento": c.status_pagamento || (c.dt_pagamento ? "Pago" : "Não Pago"),
          "Status Chamado": c.status_chamado || (tabela === "recall" ? "Aprovado" : (tabela === "gato" ? "Em Aberto" : "Pendente Monitoramento")),
          Motivo: c.motivo || "",
          Transportadora: c.transportadora || "",
          Conferente: c.conferente || "",
          _valor: String(c.valor ?? ""),
          Referencia: (res.referencias && res.referencias[0]?.referencia) || c.referencia || "",
          Tamanho: (res.referencias && res.referencias[0]?.tamanho) || c.tamanho || "",
          "Dt Fat": c.dt_fat || "",
          "Dt Programação Pagamento": c.dt_programacao_pagamento || "",
          codigo_postagem: c.codigo_postagem || "",
          codigo_separador: String(c.codigo_separador ?? ""),
          etiqueta_original: c.etiqueta_original || "Não",
        });
        const loadedRefs: Referencia[] = (res.referencias || []).map((r: any) => ({
          id: r.id, referencia: r.referencia || "", cor: r.cor || "",
          descricao: r.descricao || "", fornecedor: r.fornecedor || "",
          tamanho: r.tamanho || "", quantidade: r.quantidade != null ? String(r.quantidade) : "",
        }));
        setRefs(loadedRefs);
        if (tabela === "gato") {
          loadedRefs.forEach((item, idx) => {
            if (item.referencia.trim() && !item.fornecedor.trim()) {
              searchProdutosFn({ data: { q: item.referencia.trim() } })
                .then((list: any) => {
                  const arr = Array.isArray(list) ? list : [];
                  const match =
                    arr.find(
                      (p) =>
                        String(p.referencia || "").trim().toLowerCase() === item.referencia.trim().toLowerCase() &&
                        (!item.cor || String(p.cor || "").trim().toLowerCase() === item.cor.trim().toLowerCase()),
                    ) ||
                    arr.find((p) => String(p.referencia || "").trim().toLowerCase() === item.referencia.trim().toLowerCase());
                  if (match) {
                    setRefs((prev) =>
                      prev.map((row, rIdx) =>
                        rIdx === idx
                          ? {
                              ...row,
                              cor: row.cor || match.cor || "",
                              descricao: row.descricao || match.descricao || "",
                              fornecedor: row.fornecedor || match.nome_parceiro || "",
                            }
                          : row,
                      ),
                    );
                  }
                })
                .catch(() => {});
            }
          });
        }
        setEtapas((res.etapas || []).map((e: any) => ({
          id: e.id, tarefa_id: e.tarefa_id || null, nome_tarefa: e.nome_tarefa || "",
          dias_uteis_previsto: e.dias_uteis_previsto, dt_inicio: e.dt_inicio || "", dt_fim: e.dt_fim || "",
        })));
      } catch (e: any) {
        setFeedback({ type: "err", msg: e?.message || "Erro carregando chamado" });
      } finally { setLoading(false); }
    })();
  }, [chamadoId, mode]);

  // Auto-fill: quando novo chamado + Dt Abertura preenchida, sugere Situação/Status para o primeiro registro.
  useEffect(() => {
    if (mode !== "novo") return;
    if (!form["Dt Abertura"]) return;
    setForm((p) => {
      const patch: Record<string, string> = {};
      if (tabela !== "recall" && tabela !== "gato" && !p["Situação "]) patch["Situação "] = "Aguardando monitoramento";
      if (!p["Status Chamado"]) patch["Status Chamado"] = tabela === "recall" ? "Aprovado" : (tabela === "gato" ? "Em Aberto" : "Pendente Monitoramento");
      return Object.keys(patch).length ? { ...p, ...patch } : p;
    });
  }, [form["Dt Abertura"], mode, tabela]);

  // Auto-fill Situação SOMENTE quando o usuário alterar Status Chamado (transição real),
  // não na hidratação inicial nem quando só o Tipo muda.
  useEffect(() => {
    if (tabela === "recall" || tabela === "gato") return;
    const s = form["Status Chamado"];
    if (s === prevStatusRef.current) return;
    const anterior = prevStatusRef.current;
    prevStatusRef.current = s;
    if (!anterior) return; // primeira definição (hidratação) — não altera Situação
    if (s === "Recusado") {
      setForm((p) => ({ ...p, "Situação ": "Chamado Recusado" }));
    } else if (s === "Aprovado") {
      const nova = form.Tipo === "Franquia" ? "Aguardando NF Espelho" : "Emitir NFD";
      setForm((p) => ({ ...p, "Situação ": nova }));
    }
  }, [form["Status Chamado"], tabela]);

  // Auto-preencher Situação como "Finalizado" quando Data Finalização for informada.
  useEffect(() => {
    if (!form["Dt Finalização"]) return;
    const atual = (form["Situação "] || "").toLowerCase();
    if (atual === "finalizado" || atual === "chamado recusado" || atual === "sem retorno (finalizado)") return;
    setForm((p) => ({ ...p, "Situação ": "Finalizado" }));
  }, [form["Dt Finalização"]]);



  // Sugestão de número do chamado quando initialChamado muda (apenas se não estiver no modo novo)
  useEffect(() => {
    if (mode === "novo") return;
    if (initialChamado?.Chamado && !form.Chamado) {
      setForm((p) => ({ ...p, Chamado: String(initialChamado.Chamado) }));
    }
  }, [initialChamado, mode]);

  // Helper para normalizar o tipo de loja do cadastro (Franquia / Própria)
  const normalizeTipoLoja = (tipo: string | null | undefined) => {
    if (!tipo) return "";
    const s = tipo.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    if (s === "franquia") return "Franquia";
    if (s === "propria") return "Própria";
    return tipo.trim();
  };

  // Busca dados da loja e auto-preenche a Franquia (Tipo) caso exista no cadastro
  useEffect(() => {
    const numero = String(form.Loja || "").trim();
    if (!numero) { setLojaInfo(null); return; }
    let cancelled = false;
    const t = setTimeout(async () => {
      try {
        const r = await getLojaFn({ data: { numero } });
        if (!cancelled) {
          const loja = (r as Loja | null) || null;
          setLojaInfo(loja);
          if (loja && loja.tipo) {
            const tipoAuto = normalizeTipoLoja(loja.tipo);
            if (tipoAuto) {
              // Regra: Puxa o Tipo (Franquia / Própria) automaticamente do Cadastro de Lojas
              setForm((p) => (p.Tipo !== tipoAuto ? { ...p, Tipo: tipoAuto } : p));
            }
          }
        }
      } catch { if (!cancelled) setLojaInfo(null); }
    }, 150);
    return () => { cancelled = true; clearTimeout(t); };
  }, [form.Loja, lojaOpen]);



  const statusChamado = form["Status Chamado"];
  const precisaTranspConf = statusChamado === "Aprovado" || statusChamado === "Recusado";
  const precisaMotivo = statusChamado === "Aprovado";
  const precisaDadosNF = useMemo(
    () => (etapas || []).some((e) => /importa[çc][ãa]o\s*nf/i.test(e.nome_tarefa || "")),
    [etapas]
  );
  const statusPagamento = form["Dt Pagamento"] ? "Pago" : "Não Pago";
  const slaCalc = calcularSLA(form["Dt Abertura"], form["Dt Finalização"]);

  const setField = (k: string, v: string) => setForm((p) => ({ ...p, [k]: v }));

  const addRef = () => setRefs((p) => [...p, { referencia: "", cor: "", descricao: "", fornecedor: "", tamanho: "", quantidade: "" }]);
  const rmRef = (idx: number) => setRefs((p) => p.filter((_, i) => i !== idx));
  const setRef = (idx: number, patch: Partial<Referencia>) =>
    setRefs((p) => p.map((r, i) => (i === idx ? { ...r, ...patch } : r)));

  const searchProdutosFn = useServerFn(searchProdutos);
  const buscarProduto = async (
    idx: number,
    refOverride?: string,
    opts?: { forceFirst?: boolean },
  ) => {
    const r = refs[idx];
    const query = (refOverride ?? r?.referencia ?? "").trim();
    if (!query) {
      if (tabela === "gato") {
        setRef(idx, { fornecedor: "" });
      }
      return;
    }
    try {
      const list: any[] = (await searchProdutosFn({ data: { q: query } })) as any;
      const corAtual = (r?.cor || "").trim().toLowerCase();
      const exact =
        list.find(
          (p) =>
            String(p.referencia || "").trim().toLowerCase() === query.toLowerCase() &&
            (!corAtual || String(p.cor || "").trim().toLowerCase() === corAtual),
        ) ||
        list.find(
          (p) => String(p.referencia || "").trim().toLowerCase() === query.toLowerCase(),
        );
      const match = exact || (opts?.forceFirst ? list[0] : null);
      if (match) {
        setRefs((prev) =>
          prev.map((row, i) =>
            i === idx
              ? {
                  ...row,
                  referencia: opts?.forceFirst ? match.referencia : row.referencia,
                  cor: match.cor || row.cor || "",
                  descricao: match.descricao || row.descricao || "",
                  fornecedor: match.nome_parceiro || "",
                }
              : row,
          ),
        );
      } else if (tabela === "gato" && !opts?.forceFirst) {
        setRef(idx, { fornecedor: "" });
      }
    } catch {
      /* silent */
    }
  };


  const addEtapa = () => setEtapas((p) => [...p, { tarefa_id: null, nome_tarefa: "", dias_uteis_previsto: null, dt_inicio: hojeISO(), dt_fim: "" }]);
  const rmEtapa = (idx: number) => setEtapas((p) => p.filter((_, i) => i !== idx));
  const setEt = (idx: number, patch: Partial<Etapa>) =>
    setEtapas((p) => p.map((e, i) => (i === idx ? { ...e, ...patch } : e)));


  // partial=true (salvar em ref/etapas isoladamente) não exige refs/etapas populadas.
  const validate = (partial = false): string | null => {
    if (!form.Chamado) return "Número do chamado é obrigatório";
    if (!form.Loja) return "Loja é obrigatória";
    if (!form.Tipo) return "Tipo é obrigatório";
    if (!form.CD) return "CD é obrigatório";
    if (!form["Status Chamado"]) return "Status do chamado é obrigatório";
    if (!form["Dt Abertura"]) return "Data de abertura é obrigatória";
    // Regra específica para Chamados de Recall
    if (tabela === "recall") {
      const isImportacaoNF =
        /importa[çc][ãa]o\s*nf/i.test(form["Situação "] || "") ||
        (etapas || []).some((e) => /importa[çc][ãa]o\s*nf/i.test(e.nome_tarefa || ""));

      if (isImportacaoNF) {
        const faltando: string[] = [];
        if (!form["Dt Emissão"]?.trim()) faltando.push("Data de Emissão");
        if (!form.NF?.trim()) faltando.push("Nº da NF");
        const valNum = Number(String(form._valor || "").replace(",", "."));
        if (!form._valor?.trim() || isNaN(valNum) || valNum <= 0) {
          faltando.push("Valor");
        }
        if (!form.Referencia?.trim()) {
          faltando.push("Referência");
        }

        if (faltando.length > 0) {
          return `Para salvar a tarefa "Importação NF" em Recall, é obrigatório preencher: ${faltando.join(", ")}.`;
        }
      }
    }

    if (!partial && tabela !== "recall" && tabela !== "gato") {
      const refsOk = (refs || []).some((r) => (r.referencia || "").trim() !== "");
      if (!refsOk) return "Inclua ao menos uma Referência (aba Referências)";
      const etapasOk = (etapas || []).some((e) => (e.nome_tarefa || "").trim() !== "");
      if (!etapasOk) return "Inclua ao menos uma Etapa (aba Etapas)";
    }
    if (tabela !== "recall" && tabela !== "gato") {
      if (precisaTranspConf && (!form.Transportadora || !form.Conferente))
        return "Preencha Transportadora e Conferente antes de salvar (obrigatórios para " + statusChamado + ").";
      if (precisaMotivo && !form.Motivo) return "Preencha o Motivo antes de salvar (obrigatório para Aprovado).";
      if (podeMonitorar && (!form.Transportadora?.trim() || !form.Conferente?.trim() || !form.Motivo?.trim())) {
        const faltantes: string[] = [];
        if (!form.Transportadora?.trim()) faltantes.push("Transportadora");
        if (!form.Conferente?.trim()) faltantes.push("Conferente");
        if (!form.Motivo?.trim()) faltantes.push("Motivo");
        return `Para registrar o resultado do monitoramento, é obrigatório preencher: ${faltantes.join(", ")}.`;
      }
    }
    if (tabela !== "recall" && tabela !== "gato" && precisaDadosNF) {
      const faltando: string[] = [];
      if (!form.NF) faltando.push("Nº NF");
      if (!form._valor) faltando.push("Valor");
      if (!form["Dt Emissão"]) faltando.push("Data Emissão");
      if (faltando.length) return `Etapa "Importação NF" exige: ${faltando.join(", ")}.`;
    }
    const sit = (form["Situação "] || "").toLowerCase();
    if ((/chamado recusado/.test(sit) || /finaliz/.test(sit)) && !form["Dt Finalização"]) {
      return `Preencha a Data de Finalização (obrigatória quando a situação é "${form["Situação "]}").`;
    }
    return null;
  };


  const submit = async (successMsg?: string, opts?: { partial?: boolean }) => {
    setFeedback(null);
    const err = validate(!!opts?.partial);
    if (err) { setFeedback({ type: "err", msg: err }); toast.error(err); return; }
    setSubmitting(true);
    const payload = {
      chamado: {
        Chamado: form.Chamado, Loja: form.Loja, Parceiro: lojaInfo?.parceiro || (form.Loja ? getParceiroByLoja(form.Loja) : "") || null, Tipo: form.Tipo, NF: form.NF,
        NFVenda: tabela === "gato" ? (form.NFVenda || "") : undefined,
        "Dt Emissão": form["Dt Emissão"], " Valor ": form._valor,
        CD: form.CD, "Situação ": form["Situação "], "Dt Abertura": form["Dt Abertura"],
        "Dt Finalização": form["Dt Finalização"], "Dt Pagamento": form["Dt Pagamento"],
        "SLA por chamado (60dias)": slaCalc,
        "Status Pagamento": tabela === "gato" ? (form["Status Pagamento"] || statusPagamento) : statusPagamento,
        "Status Chamado": form["Status Chamado"], Motivo: form.Motivo,
        Transportadora: form.Transportadora, Conferente: form.Conferente,
        Periodo: primeiroDiaMesISO(form["Dt Abertura"]),
        GLPI: form.GLPI,
        "Dt Fat": tabela === "gato" ? (form["Dt Emissão"] || form["Dt Fat"] || "") : undefined,
        "Dt Programação Pagamento": tabela === "gato" ? (form["Dt Programação Pagamento"] || "") : undefined,
        codigo_postagem: tabela === "gato" ? (form.codigo_postagem || "") : undefined,
        codigo_separador: tabela === "gato" ? (form.codigo_separador || "") : undefined,
        etiqueta_original: tabela === "gato" ? (form.etiqueta_original || "Não") : undefined,
      },
      referencias: tabela === "recall"
        ? (form.Referencia?.trim() ? [{ referencia: form.Referencia.trim() }] : [])
        : refs.map((r) => ({
            referencia: r.referencia, cor: r.cor, descricao: r.descricao,
            fornecedor: r.fornecedor, tamanho: r.tamanho, quantidade: r.quantidade,
          })),
      etapas: (tabela === "recall" || tabela === "gato") ? [] : etapas.map((e, i) => ({
        tarefa_id: e.tarefa_id, nome_tarefa: e.nome_tarefa,
        dias_uteis_previsto: e.dias_uteis_previsto, dt_inicio: e.dt_inicio || null,
        dt_fim: e.dt_fim || null, ordem: i + 1,
      })),
    };
    try {
      const isEdit = mode === "editar" && chamadoId;
      let res: any;
      if (isEdit) {
        res = await updateFn({ data: { id: chamadoId!, ...payload, tabela: (tabela === "recall" ? "recall" : (tabela === "gato" ? "gato" : "faltas")) } });
      } else {
        res = await createFn({ data: { ...payload, tabela: (tabela === "recall" ? "recall" : (tabela === "gato" ? "gato" : "faltas")) } });
        if (res?.id) { setChamadoId(res.id); setMode("editar"); }
      }
      const msg = successMsg || (isEdit ? "Chamado salvo" : "Chamado incluído");
      setFeedback({ type: "ok", msg });
      toast.success(msg);
      if (res?.warning) toast.warning(res.warning);
      onSaved?.();
    } catch (e: any) {
      const msg = e?.message || "Erro ao salvar chamado";
      setFeedback({ type: "err", msg });
      toast.error(msg);
    } finally { setSubmitting(false); }
  };

  const primaryLabel = mode === "editar" ? "Salvar alterações" : "Incluir chamado";

  // Função para reiniciar e preparar para inclusão de novo chamado
  const handleResetParaNovo = () => {
    if (form.Chamado || form.Loja) {
      if (!confirm("Deseja iniciar um novo chamado? Os dados preenchidos da tela atual serão limpos.")) {
        return;
      }
    }
    setMode("novo");
    setChamadoId(undefined);
    setForm({
      Chamado: "", GLPI: "", Loja: "", Tipo: "", NF: "", NFVenda: "",
      "Dt Emissão": "", CD: "", "Situação ": tabela === "recall" || tabela === "gato" ? "" : "Aguardando monitoramento",
      "Dt Abertura": "", "Dt Finalização": "", "Dt Pagamento": "",
      "Status Pagamento": "Não Pago",
      "Status Chamado": tabela === "recall" ? "Aprovado" : (tabela === "gato" ? "Em Aberto" : "Pendente Monitoramento"),
      Motivo: "", Transportadora: "", Conferente: "",
      _valor: "", Referencia: "", Tamanho: "",
      "Dt Fat": "", "Dt Programação Pagamento": "",
      codigo_postagem: "", codigo_separador: "", etiqueta_original: "Não",
    });
    setRefs([]);
    setEtapas([]);
    setFeedback({ type: "ok", msg: "Formulário pronto para incluir um novo chamado." });
    setTab("cadastro");
    toast.info("Formulário pronto para novo chamado");
  };

  // ============ Resultado do Monitoramento ============
  const [monitorAsk, setMonitorAsk] = useState(false);
  const podeMonitorar =
    mode === "editar" &&
    (form["Status Chamado"] === "Pendente Monitoramento" ||
      /monitoramento/i.test(form["Situação "] || ""));

  const handleOpenMonitorAsk = () => {
    const faltantes: string[] = [];
    if (!form.Transportadora?.trim()) faltantes.push("Transportadora");
    if (!form.Conferente?.trim()) faltantes.push("Conferente");
    if (!form.Motivo?.trim()) faltantes.push("Motivo");

    if (faltantes.length > 0) {
      const msg = `Para registrar o resultado do monitoramento, é obrigatório preencher: ${faltantes.join(", ")}.`;
      setFeedback({ type: "err", msg });
      toast.error(msg);
      return;
    }
    setMonitorAsk(true);
  };

  const aplicarResultadoMonitoramento = async (aprovado: boolean) => {
    const faltantes: string[] = [];
    if (!form.Transportadora?.trim()) faltantes.push("Transportadora");
    if (!form.Conferente?.trim()) faltantes.push("Conferente");
    if (!form.Motivo?.trim()) faltantes.push("Motivo");

    if (faltantes.length > 0) {
      const msg = `Para registrar o resultado do monitoramento, é obrigatório preencher: ${faltantes.join(", ")}.`;
      setFeedback({ type: "err", msg });
      toast.error(msg);
      return;
    }

    setMonitorAsk(false);
    const hoje = hojeISO();
    const novaTarefaNome = aprovado ? "Chamado Aprovado" : "Finalizar Chamado";
    const novoStatus = aprovado ? "Aprovado" : "Recusado";

    // Encerra etapa de monitoramento em aberto e adiciona a nova
    const etapasAtualizadas = etapas.map((e) =>
      !e.dt_fim && /monitoramento/i.test(e.nome_tarefa || "") ? { ...e, dt_fim: hoje } : e
    );
    const t = tarefas.find((x) => x.nome.toLowerCase() === novaTarefaNome.toLowerCase());
    const novasEtapas: Etapa[] = [
      ...etapasAtualizadas,
      { tarefa_id: t?.id || null, nome_tarefa: novaTarefaNome, dias_uteis_previsto: t?.dias_uteis ?? 1, dt_inicio: hoje, dt_fim: "" },
    ];

    // Atualiza estado (para UI) e envia diretamente ao banco com os novos valores
    prevStatusRef.current = novoStatus;
    setForm((p) => ({ ...p, "Status Chamado": novoStatus, "Situação ": novaTarefaNome }));
    setEtapas(novasEtapas);

    setSubmitting(true);
    try {
      const payload = {
        chamado: {
          Chamado: form.Chamado, Loja: form.Loja, Parceiro: lojaInfo?.parceiro || (form.Loja ? getParceiroByLoja(form.Loja) : "") || null, Tipo: form.Tipo, NF: form.NF,
          "Dt Emissão": form["Dt Emissão"], " Valor ": form._valor,
          CD: form.CD, "Situação ": novaTarefaNome, "Dt Abertura": form["Dt Abertura"],
          "Dt Finalização": form["Dt Finalização"], "Dt Pagamento": form["Dt Pagamento"],
          "SLA por chamado (60dias)": slaCalc, "Status Pagamento": statusPagamento,
          "Status Chamado": novoStatus, Motivo: form.Motivo,
          Transportadora: form.Transportadora, Conferente: form.Conferente,
          Periodo: primeiroDiaMesISO(form["Dt Abertura"]),
          GLPI: form.GLPI,
        },
        referencias: tabela === "recall"
          ? (form.Referencia?.trim() ? [{ referencia: form.Referencia.trim() }] : [])
          : refs.map((r) => ({
            referencia: r.referencia, cor: r.cor, descricao: r.descricao,
            fornecedor: r.fornecedor, tamanho: r.tamanho, quantidade: r.quantidade,
          })),
        etapas: (tabela === "recall" || tabela === "gato") ? [] : novasEtapas.map((e, i) => ({
          tarefa_id: e.tarefa_id, nome_tarefa: e.nome_tarefa,
          dias_uteis_previsto: e.dias_uteis_previsto, dt_inicio: e.dt_inicio || null,
          dt_fim: e.dt_fim || null, ordem: i + 1,
        })),
      };
      if (mode === "editar" && chamadoId) {
        await updateFn({ data: { id: chamadoId, ...payload, tabela: (tabela === "recall" ? "recall" : (tabela === "gato" ? "gato" : "faltas")) } });
      } else {
        const res: any = await createFn({ data: { ...payload, tabela: (tabela === "recall" ? "recall" : (tabela === "gato" ? "gato" : "faltas")) } });
        if (res?.id) { setChamadoId(res.id); setMode("editar"); }
      }
      toast.success(aprovado ? "Falta aprovada" : "Falta recusada");
      onSaved?.();
      if (onCancel) onCancel();
      else if (onClose) onClose();
    } catch (e: any) {
      const msg = e?.message || "Erro ao salvar resultado";
      setFeedback({ type: "err", msg });
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };


  if (loading) return <div className="flex items-center justify-center p-10 text-slate-500"><Loader2 className="w-5 h-5 animate-spin mr-2" />Carregando...</div>;

  return (
    <div className={compact ? "flex-1 min-h-0 flex flex-col overflow-hidden bg-white" : "flex-1 flex flex-col bg-slate-50 p-3 sm:p-4 md:p-6 min-h-0 overflow-hidden"}>
      <div className={compact ? "flex-1 min-h-0 flex flex-col overflow-hidden" : "w-full max-w-5xl mx-auto flex-1 flex flex-col min-h-0 bg-white rounded-2xl border border-slate-200/80 shadow-[0_2px_10px_rgba(0,0,0,0.03)] overflow-hidden"}>
        {!compact && (
          <header className="shrink-0 px-4 sm:px-6 py-4 border-b border-slate-200/80 bg-slate-50 flex items-center justify-between">
            <div>
              <h1 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
                {mode === "editar"
                  ? (tabela === "recall" ? `Editar Chamado de Recall nº ${form.Chamado}` : (tabela === "gato" ? `Editar Chamado GATO nº ${form.Chamado}` : `Editar Chamado nº ${form.Chamado}`))
                  : (tabela === "recall" ? "Novo Chamado de Recall" : (tabela === "gato" ? "Novo Chamado — GATO" : `Novo Chamado — ${tabela === "sobras" ? "Sobras" : "Faltas"}`))}
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                {mode === "editar" ? "Altere ou consulte as informações do chamado" : "Preencha os dados abaixo para registrar um novo chamado"}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleResetParaNovo}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200/80 rounded-xl transition-all shadow-xs cursor-pointer"
                title="Iniciar o cadastro de um novo chamado"
              >
                <Plus className="w-3.5 h-3.5" />
                Incluir Novo
              </button>

              {(onCancel || onClose) && (
                <button
                  type="button"
                  onClick={() => (onCancel ? onCancel() : onClose?.())}
                  className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-xl transition-colors cursor-pointer"
                  title="Fechar aba (X)"
                >
                  <X className="w-5 h-5" />
                </button>
              )}
            </div>
          </header>
        )}

        {/* BARRA DE ABAS FIXA (LOGO ABAIXO DO CABEÇALHO) */}
        <div className="shrink-0 flex items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-6 z-10">
          <div className="flex items-center gap-1 overflow-x-auto hide-scrollbar">
            {[
              { k: "cadastro", label: "Cadastro" },
              ...(tabela !== "recall" ? [
                { k: "referencias", label: `Referências (${refs.length})` },
              ] : []),
              ...(tabela !== "recall" && tabela !== "gato" ? [
                { k: "etapas", label: `Etapas (${etapas.length})` },
              ] : []),
            ].map((t) => (
              <button
                key={t.k}
                type="button"
                onClick={() => setTab(t.k as any)}
                className={`px-4 py-3 text-xs sm:text-sm font-semibold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${tab === t.k
                  ? "border-emerald-600 text-emerald-700 font-bold bg-emerald-50/40"
                  : "border-transparent text-slate-500 hover:text-slate-800 hover:bg-slate-50"
                  }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {compact && (
            <button
              type="button"
              onClick={handleResetParaNovo}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200/80 rounded-xl transition-all shadow-xs cursor-pointer shrink-0"
              title="Iniciar o cadastro de um novo chamado"
            >
              <Plus className="w-3.5 h-3.5" />
              Incluir Novo
            </button>
          )}
        </div>

        {/* FEEDBACK BANNER (FIXO ACIMA DO CORPO SE HOUVER) */}
        {feedback && (
          <div className={`shrink-0 mx-4 sm:mx-6 mt-3 flex items-start gap-2 rounded-xl border px-3 py-2 text-xs font-medium ${feedback.type === "ok" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-rose-200 bg-rose-50 text-rose-700"
            }`}>
            {feedback.type === "ok" ? <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" /> : <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />}
            <span>{feedback.msg}</span>
            <button onClick={() => setFeedback(null)} className="ml-auto text-xs opacity-60 hover:opacity-100">✕</button>
          </div>
        )}

        {/* CORPO DO FORMULÁRIO COM ROLAGEM INDEPENDENTE */}
        <div className="flex-1 overflow-y-auto min-h-0 p-4 sm:p-6 space-y-5 pb-8">
          {tab === "cadastro" && (
            <CadastroTab
              form={form} setField={setField} statusPagamento={statusPagamento} sla={slaCalc}
              transp={transp} confs={confs} motivos={motivos} precisaTranspConf={precisaTranspConf} precisaMotivo={precisaMotivo}
              statusChamado={statusChamado} onManage={setManage}
              lojaInfo={lojaInfo} onEditLoja={() => setLojaOpen(true)} tabela={tabela}
              situacaoOpcoes={situacaoOpcoes} statusOpcoes={statusOpcoes} cdOpcoes={cdOpcoes}
            />
          )}
          {tabela !== "recall" && tab === "referencias" && (
            <ReferenciasTab
              refs={refs} setRef={setRef} addRef={addRef} rmRef={rmRef} buscar={buscarProduto}
              onSalvarParcial={() => submit("Referências salvas com sucesso.", { partial: true })} salvando={submitting}
              fornecedorReadOnly={tabela === "gato"}
              autoBuscarRef={tabela === "gato"}
            />
          )}
          {tabela !== "recall" && tabela !== "gato" && tab === "etapas" && (
            <EtapasTab
              etapas={etapas} setEt={setEt} addEtapa={addEtapa} rmEtapa={rmEtapa}
              tarefas={etapasCatalogo.length > 0 ? etapasCatalogo : tarefas}
              onSalvarParcial={() => submit("Etapas salvas com sucesso.", { partial: true })} salvando={submitting}
            />
          )}
        </div>

        {/* RODAPÉ FIXO NA PARTE INFERIOR: SEMPRE VISÍVEL EM TODAS AS ABAS */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-t border-slate-200 bg-slate-50/90 z-10">
          <div className="flex flex-wrap items-center gap-2">
            {mode === "editar" && chamadoId && (
              <button
                type="button"
                onClick={async () => {
                  if (!confirm("Excluir este chamado? Esta ação não pode ser desfeita.")) return;
                  try {
                    await delFn({ data: { ids: [chamadoId], tabela: (tabela === "recall" ? "recall" : (tabela === "gato" ? "gato" : "faltas")) } });
                    toast.success("Chamado excluído");
                    onDeleted?.();
                  } catch (e: any) { toast.error(e?.message || "Erro ao excluir chamado"); }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl hover:bg-rose-100 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />Excluir chamado
              </button>
            )}
            {podeMonitorar && (
              <button
                type="button"
                onClick={handleOpenMonitorAsk}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200/80 rounded-xl hover:bg-emerald-100 cursor-pointer transition-colors"
                title="Registrar resultado do monitoramento"
              >
                <ClipboardCheck className="w-3.5 h-3.5 text-emerald-600" />Resultado do monitoramento
              </button>
            )}
          </div>
          <div className="flex items-center gap-2.5 ml-auto">
            {(onCancel || mode === "novo") && (
              <button
                type="button"
                onClick={() => {
                  if (onCancel) return onCancel();
                  if (!confirm("Cancelar a inclusão? Os dados preenchidos serão descartados.")) return;
                  setForm({
                    Chamado: "", GLPI: "", Loja: "", Tipo: "", NF: "", NFVenda: "",
                    "Dt Emissão": "", CD: "", "Situação ": "",
                    "Dt Abertura": hojeISO(), "Dt Finalização": "", "Dt Pagamento": "",
                    "Status Pagamento": "Não Pago",
                    "Status Chamado": tabela === "gato" ? "Em Aberto" : "",
                    Motivo: "", Transportadora: "", Conferente: "",
                    _valor: "", Referencia: "", Tamanho: "",
                    "Dt Fat": "", "Dt Programação Pagamento": "",
                    codigo_postagem: "", codigo_separador: "", etiqueta_original: "Não",
                  });
                  setRefs([]); setEtapas([]); setFeedback(null);
                  toast.info("Inclusão cancelada");
                }}
                className="px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 border border-slate-200 bg-white rounded-xl transition-colors cursor-pointer"
              >
                Cancelar
              </button>
            )}
            <button
              type="button"
              onClick={() => submit()}
              disabled={submitting}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold shadow-xs transition-all disabled:opacity-50 cursor-pointer"
            >
              {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              {mode === "editar" ? "Salvar alterações" : "Incluir chamado"}
            </button>
          </div>
        </div>
      </div>

      {manage && (
        <div className="fixed inset-0 z-[70] bg-black/50 flex items-center justify-center p-3 sm:p-4" onClick={(e) => { if (e.target === e.currentTarget) { setManage(null); loadListas(); } }}>
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl max-h-[92vh] h-full sm:h-[88vh] overflow-hidden flex flex-col border border-slate-200">
            <div className="shrink-0 flex items-center justify-between px-4 sm:px-6 py-3.5 border-b bg-slate-50">
              <h3 className="font-bold text-slate-800 text-sm">
                {manage === "transp" && "Cadastro de Transportadoras"}
                {manage === "conf" && "Cadastro de Conferentes"}
                {manage === "motivo" && "Cadastro de Motivos"}
              </h3>
              <button onClick={() => { setManage(null); loadListas(); }} className="text-slate-400 hover:text-slate-700 p-1 hover:bg-slate-200/60 rounded-xl transition-colors cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            <div className="flex-1 overflow-auto min-h-0">
              {manage === "transp" && (
                <CadastroSimples titulo="Transportadoras" listFn={listTransportadoras} upsertFn={upsertTransportadora} deleteFn={deleteTransportadora} />
              )}
              {manage === "conf" && (
                <CadastroSimples titulo="Conferentes" listFn={listConferentes} upsertFn={upsertConferente} deleteFn={deleteConferente}
                  extraFields={[{ key: "cd", label: "CD", type: "select", options: cdOpcoes }]} />
              )}
              {manage === "motivo" && (
                <CadastroSimples titulo="Motivos" listFn={listMotivos} upsertFn={upsertMotivo} deleteFn={deleteMotivo} />
              )}
            </div>
          </div>
        </div>
      )}

      {lojaOpen && (
        <div className="fixed inset-0 z-[70] bg-black/50 flex items-center justify-center p-3 sm:p-4" onClick={(e) => { if (e.target === e.currentTarget) setLojaOpen(false); }}>
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl max-h-[92vh] h-full sm:h-[88vh] overflow-hidden flex flex-col border border-slate-200">
            <div className="shrink-0 flex items-center justify-between px-4 sm:px-6 py-3.5 border-b bg-slate-50">
              <h3 className="font-bold text-slate-800 text-sm">Cadastro de Lojas</h3>
              <button onClick={() => setLojaOpen(false)} className="text-slate-400 hover:text-slate-700 p-1 hover:bg-slate-200/60 rounded-xl transition-colors cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            <div className="flex-1 overflow-auto min-h-0">
              <CadastroLojas buscaInicial={form.Loja || ""} />
            </div>
          </div>
        </div>
      )}

      {monitorAsk && (
        <div className="fixed inset-0 z-[80] bg-black/50 flex items-center justify-center p-3 sm:p-4" onClick={(e) => { if (e.target === e.currentTarget) setMonitorAsk(false); }}>
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md max-h-[90vh] flex flex-col overflow-hidden border border-slate-100">
            <div className="flex-1 overflow-y-auto min-h-0 px-4 sm:px-6 py-6 text-center">
              <div className="w-12 h-12 rounded-full bg-emerald-50 border border-emerald-100 flex items-center justify-center mx-auto mb-3 text-emerald-600">
                <ClipboardCheck className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-slate-800">Resultado do Monitoramento</h3>
              <p className="text-xs text-slate-500 mt-1">A falta reportada neste chamado foi aprovada?</p>

              <div className="mt-4 p-3 bg-slate-50 rounded-xl border border-slate-200/60 text-xs text-slate-600 text-left space-y-1">
                <div><span className="font-semibold text-slate-700">Transportadora:</span> {form.Transportadora || "—"}</div>
                <div><span className="font-semibold text-slate-700">Conferente:</span> {form.Conferente || "—"}</div>
                <div><span className="font-semibold text-slate-700">Motivo:</span> {form.Motivo || "—"}</div>
              </div>
            </div>
            <div className="shrink-0 flex items-center justify-end gap-2 px-4 sm:px-6 py-3 border-t bg-slate-50">
              <button onClick={() => setMonitorAsk(false)} className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:text-slate-800 rounded-lg">Cancelar</button>
              <button onClick={() => aplicarResultadoMonitoramento(false)} className="px-4 py-2 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200/80 rounded-lg hover:bg-rose-100 transition-colors">Não (Recusar)</button>
              <button onClick={() => aplicarResultadoMonitoramento(true)} className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors shadow-xs">Sim (Aprovar)</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const inputCls = "h-9 w-full text-xs rounded-xl border border-slate-200 bg-white px-3 py-2 text-slate-800 shadow-2xs focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 font-medium";

function Field({ label, children, className = "", labelClassName = "", style }: { label: string; children: React.ReactNode; className?: string; labelClassName?: string; style?: React.CSSProperties }) {
  return (
    <label className={`flex flex-col gap-1 ${className}`} style={style}>
      <span className={`text-xs font-semibold leading-4 text-slate-600 ${labelClassName}`}>{label}</span>
      {children}
    </label>
  );
}


function CadastroTab({ form, setField, statusPagamento, sla, transp, confs, motivos, precisaTranspConf, precisaMotivo, statusChamado, onManage, lojaInfo, onEditLoja, tabela, situacaoOpcoes, statusOpcoes, cdOpcoes }: any) {
  const ManageBtn = ({ onClick, title }: { onClick: () => void; title: string }) => (
    <button type="button" onClick={onClick} title={title}
      className="inline-flex items-center justify-center p-1 text-emerald-700 hover:text-emerald-900 hover:bg-emerald-50 rounded-lg transition-colors cursor-pointer">
      <Pencil className="w-3 h-3" />
    </button>
  );

  const isImportacaoNFRecall = tabela === "recall" && /importa[çc][ãa]o\s*nf/i.test(form["Situação "] || "");

  return (
    <div className="space-y-5">
      <section>
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">Identificação</h2>
        <div className="flex flex-wrap items-end gap-2.5 sm:gap-3">
          <Field label="Chamado *" className="w-full sm:w-auto flex-1 min-w-[110px] sm:max-w-[140px]"><input type="number" value={form.Chamado} onChange={(e) => setField("Chamado", e.target.value.slice(0, 8))} className={inputCls} required /></Field>
          {isImportacaoNFRecall && (
            <Field label="Nº Chamado GLPI" className="w-full sm:w-auto flex-1 min-w-[130px] sm:max-w-[160px]">
              <input
                type="text"
                value={form.GLPI || ""}
                onChange={(e) => setField("GLPI", e.target.value)}
                placeholder="Ex: 987654"
                className={inputCls + " font-medium text-slate-800 border-slate-300 focus:border-emerald-500 focus:ring-emerald-500/20"}
              />
            </Field>
          )}
          <Field label="Loja *" className="w-full sm:w-auto flex-1 min-w-[90px] sm:max-w-[120px]"><input type="number" value={form.Loja} onChange={(e) => setField("Loja", e.target.value.slice(0, 5))} className={inputCls} required /></Field>
          <Field label="Parceiro" className="w-full sm:w-auto flex-1 min-w-[100px] sm:max-w-[130px]">
            <input
              type="text"
              value={lojaInfo?.parceiro || (form.Loja ? getParceiroByLoja(form.Loja) : "") || "—"}
              readOnly
              title="Número do parceiro vinculado a esta loja"
              className={inputCls + " bg-slate-50 text-emerald-800 font-bold font-mono cursor-default border-slate-200"}
            />
          </Field>
          <Field label="Tipo *" className="w-full sm:w-auto flex-1 min-w-[130px] sm:max-w-[160px]"><select value={form.Tipo} onChange={(e) => setField("Tipo", e.target.value)} className={inputCls} required><option value="">— Selecionar —</option>{TIPO_OPCOES.map((o) => <option key={o}>{o}</option>)}</select></Field>
          <Field label="CD *" className="w-full sm:w-auto flex-1 min-w-[80px] sm:max-w-[110px]"><select value={form.CD} onChange={(e) => setField("CD", e.target.value)} className={inputCls} required><option value="">—</option>{(cdOpcoes || CD_OPCOES).map((o: string) => <option key={o} value={o}>{o}</option>)}</select></Field>
          <Field label={isImportacaoNFRecall ? "NF *" : "NF"} className="w-full sm:w-auto flex-1 min-w-[120px] sm:max-w-[150px]"><input type="text" inputMode="numeric" value={form.NF} onChange={(e) => setField("NF", e.target.value.replace(/[^0-9]/g, "").slice(0, 15))} placeholder="Apenas números" className={inputCls} /></Field>
          <Field label={isImportacaoNFRecall ? "Data Emissão *" : "Data Emissão"} className="w-full sm:w-auto flex-1 min-w-[135px] sm:max-w-[165px]"><input type="date" value={form["Dt Emissão"]} onChange={(e) => setField("Dt Emissão", e.target.value)} className={inputCls} /></Field>
          {tabela === "gato" && (
            <Field label="NF Venda" className="w-full sm:w-auto flex-1 min-w-[120px] sm:max-w-[150px]">
              <input
                type="text"
                inputMode="numeric"
                value={form.NFVenda || ""}
                onChange={(e) => setField("NFVenda", e.target.value.replace(/[^0-9]/g, "").slice(0, 15))}
                placeholder="Apenas números"
                className={inputCls}
              />
            </Field>
          )}
          <Field label={isImportacaoNFRecall ? "Valor *" : "Valor"} className="w-full sm:w-auto flex-1 min-w-[120px] sm:max-w-[150px]"><input type="number" step="0.01" value={form._valor} onChange={(e) => setField("_valor", e.target.value.slice(0, 14))} className={inputCls} /></Field>
          {tabela === "recall" && (
            <Field label={isImportacaoNFRecall ? "Ref *" : "Ref"} className="w-full sm:w-auto flex-1 min-w-[130px] sm:max-w-[160px]">
              <input
                type="text"
                value={form.Referencia || ""}
                onChange={(e) => setField("Referencia", e.target.value.toUpperCase())}
                placeholder="Ex: REF123"
                className={inputCls + " font-bold uppercase text-emerald-700 border-emerald-300 focus:border-emerald-500"}
              />
            </Field>
          )}
          {tabela === "gato" && (
            <Field label="Código Separador" className="w-full sm:w-auto flex-1 min-w-[130px] sm:max-w-[170px]">
              <input
                type="text"
                value={form.codigo_separador || ""}
                onChange={(e) => setField("codigo_separador", e.target.value)}
                placeholder="Ex: 12345"
                className={inputCls + " font-medium text-slate-800"}
              />
            </Field>
          )}
        </div>
      </section>
      <section>
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">Status e Datas</h2>
        <div className="flex flex-wrap items-end gap-2.5 sm:gap-3">
          <Field label="Data Abertura *" labelClassName="whitespace-nowrap" className="w-full sm:w-auto flex-1 min-w-[135px] sm:max-w-[165px]"><input type="date" value={form["Dt Abertura"]} onChange={(e) => setField("Dt Abertura", e.target.value)} className={inputCls} required /></Field>
          <Field label="Data Finalização" labelClassName="whitespace-nowrap" className="w-full sm:w-auto flex-1 min-w-[135px] sm:max-w-[165px]"><input type="date" value={form["Dt Finalização"]} onChange={(e) => setField("Dt Finalização", e.target.value)} className={inputCls} /></Field>
          <Field label="Data Pagamento" labelClassName="whitespace-nowrap" className="w-full sm:w-auto flex-1 min-w-[135px] sm:max-w-[165px]"><input type="date" value={form["Dt Pagamento"]} onChange={(e) => setField("Dt Pagamento", e.target.value)} className={inputCls} /></Field>
          {tabela === "gato" ? (
            <Field label="Status Pagamento" labelClassName="whitespace-nowrap" className="w-full sm:w-auto flex-1 min-w-[155px] sm:max-w-[180px]">
              <select value={form["Status Pagamento"] || "Não Pago"} onChange={(e) => setField("Status Pagamento", e.target.value)} className={inputCls}>
                <option value="Não Pago">Não Pago</option>
                <option value="Pago">Pago</option>
              </select>
            </Field>
          ) : (
            <Field label="Status Pagamento (auto)" labelClassName="whitespace-nowrap" className="w-full sm:w-auto flex-1 min-w-[175px] sm:max-w-[205px]"><input value={statusPagamento} readOnly className={inputCls + " bg-slate-50 text-slate-500"} /></Field>
          )}
          {tabela === "gato" && (
            <>
              <Field label="Código de Postagem" labelClassName="whitespace-nowrap" className="w-full sm:w-auto flex-1 min-w-[155px] sm:max-w-[185px]">
                <input type="text" value={form.codigo_postagem || ""} onChange={(e) => setField("codigo_postagem", e.target.value)} placeholder="Ex: fo2067747" className={inputCls} />
              </Field>
              <Field label="Etiqueta Original" labelClassName="whitespace-nowrap" className="w-full sm:w-auto flex-1 min-w-[140px] sm:max-w-[165px]">
                <select value={form.etiqueta_original || "Não"} onChange={(e) => setField("etiqueta_original", e.target.value)} className={inputCls}>
                  <option value="Não">Não</option>
                  <option value="Sim">Sim</option>
                </select>
              </Field>
            </>
          )}
          <Field label="Situação (tarefa atual) *" labelClassName="whitespace-nowrap" className="w-full sm:w-auto flex-1 min-w-[200px] sm:max-w-[280px]">
            <select value={form["Situação "]} onChange={(e) => setField("Situação ", e.target.value)} className={inputCls} required><option value="">— Selecionar —</option>{situacaoOpcoes.map((o: string) => <option key={o}>{o}</option>)}</select>
          </Field>
          <Field label="Status Chamado *" labelClassName="whitespace-nowrap" className="w-full sm:w-auto flex-1 min-w-[160px] sm:max-w-[200px]">
            <select value={form["Status Chamado"]} onChange={(e) => setField("Status Chamado", e.target.value)} className={inputCls} required><option value="">— Selecionar —</option>{statusOpcoes.map((o: string) => <option key={o}>{o}</option>)}</select>
          </Field>
          <Field label="SLA (auto, dias úteis)" labelClassName="whitespace-nowrap" className="w-full sm:w-auto flex-1 min-w-[165px] sm:max-w-[190px]"><input value={sla || "—"} readOnly className={inputCls + " bg-slate-50 text-slate-500"} /></Field>
        </div>
      </section>
      {tabela !== "recall" && tabela !== "gato" && (
        <section>
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3 flex items-center justify-between">
            <span>Responsáveis</span>
            <span className="text-[11px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200/60 px-2 py-0.5 rounded-full">
              * Transportadora, Conferente e Motivo são obrigatórios para o resultado do monitoramento
            </span>
          </h2>
          <div className="grid gap-3 grid-cols-1 md:grid-cols-2 lg:grid-cols-4">
            <div className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
                Transportadora {precisaTranspConf ? "*" : ""}
                <ManageBtn onClick={() => onManage("transp")} title="Cadastrar transportadoras" />
              </span>
              <Combobox value={form.Transportadora} onChange={(v) => setField("Transportadora", v)} options={transp} uppercase />
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
                Conferente {precisaTranspConf ? "*" : ""}
                <ManageBtn onClick={() => onManage("conf")} title="Cadastrar conferentes" />
              </span>
              <Combobox value={form.Conferente} onChange={(v) => setField("Conferente", v)} options={confs} uppercase />
            </div>
            <div className="flex flex-col gap-1 lg:col-span-2">
              <span className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
                Motivo {precisaMotivo ? "*" : ""}
                <ManageBtn onClick={() => onManage("motivo")} title="Cadastrar motivos" />
              </span>
              <Combobox value={form.Motivo} onChange={(v) => setField("Motivo", v)} options={motivos} />
            </div>
          </div>
        </section>
      )}
      <section className="bg-slate-50/70 border border-slate-200/80 rounded-2xl p-4 shadow-2xs">
        <div className="flex items-center justify-between mb-3.5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-2">
            <span>Dados Cadastrais e Bancários da Loja</span>
            <span className="text-[10px] font-normal text-slate-400 normal-case">(somente leitura)</span>
          </h2>
          <button
            type="button"
            onClick={onEditLoja}
            title="Abrir cadastro de lojas para alterar"
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200/80 rounded-xl transition-all cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5" />
            <span>Editar Loja</span>
          </button>
        </div>

        {!form.Loja ? (
          <div className="text-xs text-slate-400 border border-dashed border-slate-200 bg-white rounded-xl p-4 text-center w-full">
            Informe o número da loja para carregar os dados cadastrais e bancários.
          </div>
        ) : !lojaInfo ? (
          <div className="text-xs text-amber-700 bg-amber-50/80 border border-amber-200/80 rounded-xl p-3.5 flex items-center justify-between gap-2 w-full">
            <span>Loja <b>{form.Loja}</b> não cadastrada. {getParceiroByLoja(form.Loja) ? `(Parceiro na tabela oficial: ${getParceiroByLoja(form.Loja)})` : ""} Clique no botão "Editar Loja" acima para cadastrar no sistema.</span>
          </div>
        ) : (
          <div className="space-y-3">
            {/* Linha 1: Dados Cadastrais Corporativos */}
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-12 gap-3 w-full">
              <div className="lg:col-span-2 flex flex-col">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Cód. Parceiro</span>
                <div className="mt-1 rounded-xl bg-white border border-emerald-200/90 px-3 py-2 text-xs font-bold text-emerald-700 min-h-[38px] flex items-center shadow-2xs font-mono">
                  {lojaInfo.parceiro || (form.Loja ? getParceiroByLoja(form.Loja) : "") || "—"}
                </div>
              </div>
              <div className="lg:col-span-5 flex flex-col">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Razão Social</span>
                <div className="mt-1 rounded-xl bg-white border border-slate-200/90 px-3 py-2 text-xs font-semibold text-slate-800 min-h-[38px] flex items-center shadow-2xs truncate">
                  {lojaInfo.razao_social || "—"}
                </div>
              </div>
              <div className="lg:col-span-3 flex flex-col">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">CNPJ</span>
                <div className="mt-1 rounded-xl bg-white border border-slate-200/90 px-3 py-2 text-xs font-semibold text-slate-800 min-h-[38px] flex items-center shadow-2xs">
                  {lojaInfo.cnpj || "—"}
                </div>
              </div>
              <div className="lg:col-span-2 flex flex-col">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Tipo Loja</span>
                <div className="mt-1 rounded-xl bg-white border border-slate-200/90 px-3 py-2 text-xs font-semibold text-slate-800 min-h-[38px] flex items-center shadow-2xs">
                  {lojaInfo.tipo || "—"}
                </div>
              </div>
            </div>

            {/* Linha 2: Dados Bancários */}
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-12 gap-3 w-full">
              <div className="lg:col-span-4 flex flex-col">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Banco</span>
                <div className="mt-1 rounded-xl bg-white border border-slate-200/90 px-3 py-2 text-xs font-semibold text-slate-800 min-h-[38px] flex items-center shadow-2xs">
                  {lojaInfo.banco || "—"}
                </div>
              </div>
              <div className="lg:col-span-2 flex flex-col">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Agência</span>
                <div className="mt-1 rounded-xl bg-white border border-slate-200/90 px-3 py-2 text-xs font-semibold text-slate-800 min-h-[38px] flex items-center shadow-2xs">
                  {lojaInfo.agencia || "—"}
                </div>
              </div>
              <div className="lg:col-span-2 flex flex-col">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Díg. Ag.</span>
                <div className="mt-1 rounded-xl bg-white border border-slate-200/90 px-3 py-2 text-xs font-semibold text-slate-800 min-h-[38px] flex items-center shadow-2xs">
                  {lojaInfo.agencia_dig || "—"}
                </div>
              </div>
              <div className="lg:col-span-2 flex flex-col">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Conta</span>
                <div className="mt-1 rounded-xl bg-white border border-slate-200/90 px-3 py-2 text-xs font-semibold text-slate-800 min-h-[38px] flex items-center shadow-2xs">
                  {lojaInfo.conta || "—"}
                </div>
              </div>
              <div className="lg:col-span-2 flex flex-col">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Díg. Cta.</span>
                <div className="mt-1 rounded-xl bg-white border border-slate-200/90 px-3 py-2 text-xs font-semibold text-slate-800 min-h-[38px] flex items-center shadow-2xs">
                  {lojaInfo.conta_dig || "—"}
                </div>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}


function ItemEditModal({ title, onClose, onAdd, children }: { title: string; onClose: () => void; onAdd?: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-[60] bg-black/40 flex items-center justify-center p-3 sm:p-4">
      <div onClick={(e) => e.stopPropagation()} className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden border border-slate-200">
        <div className="shrink-0 flex items-center justify-between px-4 sm:px-6 py-3.5 border-b bg-slate-50">
          <h3 className="font-bold text-slate-800 text-sm">{title}</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-700 p-1 hover:bg-slate-200/50 rounded-lg cursor-pointer"><X className="w-5 h-5" /></button>
        </div>
        <div className="flex-1 overflow-y-auto min-h-0 p-4 sm:p-6 pb-8">{children}</div>
        <div className="shrink-0 flex justify-between items-center px-4 sm:px-6 py-3 border-t bg-slate-50">
          {onAdd ? (
            <button onClick={() => { onAdd(); onClose(); }} className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-xl cursor-pointer">
              <Plus className="w-4 h-4" />Adicionar novo
            </button>
          ) : <span />}
          <button onClick={onClose} className="inline-flex items-center gap-1 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl cursor-pointer shadow-xs"><Save className="w-4 h-4" />Concluir</button>
        </div>
      </div>
    </div>
  );
}

function ReferenciasTab({
  refs,
  setRef,
  addRef,
  rmRef,
  buscar,
  onSalvarParcial,
  salvando,
  fornecedorReadOnly = false,
  autoBuscarRef = false,
}: any) {
  const [editIdx, setEditIdx] = useState<number | null>(null);
  const debounceTimers = useRef<Record<number, ReturnType<typeof setTimeout>>>({});

  const handleRefChange = (idx: number, val: string) => {
    if (autoBuscarRef) {
      if (debounceTimers.current[idx]) clearTimeout(debounceTimers.current[idx]);
      if (!val.trim()) {
        setRef(idx, { referencia: val, fornecedor: "" });
      } else {
        setRef(idx, { referencia: val });
        debounceTimers.current[idx] = setTimeout(() => {
          buscar(idx, val, { forceFirst: false });
        }, 280);
      }
    } else {
      setRef(idx, { referencia: val });
    }
  };

  const handleRefPaste = (idx: number, e: React.ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData("text").trim();
    if (text) {
      e.preventDefault();
      if (debounceTimers.current[idx]) clearTimeout(debounceTimers.current[idx]);
      setRef(idx, { referencia: text });
      buscar(idx, text, { forceFirst: true });
    }
  };

  const handleRefBlur = (idx: number, r: Referencia) => {
    const val = (r.referencia || "").trim();
    if (!val) return;
    if (autoBuscarRef || !r.descricao) {
      buscar(idx, val, { forceFirst: false });
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex justify-between items-center">
        <p className="text-xs text-slate-500">
          {autoBuscarRef
            ? "Adicione uma ou mais referências. Ao informar a referência, descrição e fornecedor são preenchidos automaticamente."
            : "Adicione uma ou mais referências. Digite a referência e clique em buscar para auto-preencher descrição e fornecedor."}
        </p>
        <div className="flex items-center gap-2">
          <button type="button" onClick={addRef} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200/80 rounded-xl transition-colors cursor-pointer shadow-2xs">
            <Plus className="w-3.5 h-3.5" />Adicionar
          </button>
          <button type="button" onClick={onSalvarParcial} disabled={salvando} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl transition-colors cursor-pointer disabled:opacity-50 shadow-2xs">
            {salvando ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}Salvar referências
          </button>
        </div>
      </div>
      {refs.length === 0 && <div className="text-center py-8 text-slate-400 text-sm border border-dashed rounded-lg">Nenhuma referência ainda.</div>}
      <div className="space-y-2 overflow-x-auto pb-2">
        {refs.map((r: Referencia, idx: number) => (
          <div key={idx} className="min-w-[680px] grid grid-cols-[minmax(140px,1.6fr)_minmax(80px,1fr)_minmax(160px,1.8fr)_minmax(130px,1.4fr)_70px_80px_auto] gap-2 items-end p-3 border border-slate-200 rounded-lg bg-slate-50/50">
            <Field label="Referência">
              <div className="flex gap-1">
                <input
                  value={r.referencia}
                  onChange={(e) => handleRefChange(idx, e.target.value)}
                  onPaste={(e) => handleRefPaste(idx, e)}
                  onBlur={() => handleRefBlur(idx, r)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      buscar(idx, r.referencia, { forceFirst: true });
                    }
                  }}
                  className={inputCls}
                />
                <button type="button" onClick={() => buscar(idx, r.referencia, { forceFirst: true })} title="Buscar produto" className="h-9 px-2 border border-slate-300 rounded-xl bg-white hover:bg-slate-100 cursor-pointer"><Search className="w-4 h-4 text-slate-600" /></button>
              </div>
            </Field>
            <Field label="Cor"><input value={r.cor} onChange={(e) => setRef(idx, { cor: e.target.value })} className={inputCls} /></Field>
            <Field label="Descrição"><input value={r.descricao} onChange={(e) => setRef(idx, { descricao: e.target.value })} className={inputCls} /></Field>
            <Field label="Fornecedor">
              <input
                value={r.fornecedor}
                readOnly={fornecedorReadOnly}
                tabIndex={fornecedorReadOnly ? -1 : undefined}
                placeholder={fornecedorReadOnly ? "Automático pela ref." : undefined}
                onChange={fornecedorReadOnly ? undefined : (e) => setRef(idx, { fornecedor: e.target.value })}
                className={inputCls + (fornecedorReadOnly ? " bg-slate-50 text-slate-600 cursor-default" : "")}
              />
            </Field>
            <Field label="Tam."><input value={r.tamanho} onChange={(e) => setRef(idx, { tamanho: e.target.value })} className={inputCls} /></Field>
            <Field label="Qtd"><input type="number" value={r.quantidade} onChange={(e) => setRef(idx, { quantidade: e.target.value })} className={inputCls} /></Field>
            <div className="flex items-center gap-1 pb-0.5">
              <button type="button" onClick={() => setEditIdx(idx)} className="p-2 text-blue-600 hover:bg-blue-50 rounded-md" title="Editar"><Pencil className="w-4 h-4" /></button>
              <button type="button" onClick={() => rmRef(idx)} className="p-2 text-red-500 hover:bg-red-50 rounded-md" title="Remover"><Trash2 className="w-4 h-4" /></button>
            </div>
          </div>
        ))}
      </div>
      {editIdx != null && refs[editIdx] && (
        <ItemEditModal title={`Editar referência ${refs[editIdx].referencia || `#${editIdx + 1}`}`} onClose={() => setEditIdx(null)} onAdd={addRef}>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Referência">
              <div className="flex gap-1">
                <input
                  value={refs[editIdx].referencia}
                  onChange={(e) => handleRefChange(editIdx, e.target.value)}
                  onPaste={(e) => handleRefPaste(editIdx, e)}
                  onBlur={() => handleRefBlur(editIdx, refs[editIdx])}
                  className={inputCls}
                />
                <button type="button" onClick={() => buscar(editIdx, refs[editIdx].referencia, { forceFirst: true })} title="Buscar produto" className="h-9 px-2 border border-slate-300 rounded-xl bg-white hover:bg-slate-100 cursor-pointer"><Search className="w-4 h-4 text-slate-600" /></button>
              </div>
            </Field>
            <Field label="Cor"><input value={refs[editIdx].cor} onChange={(e) => setRef(editIdx, { cor: e.target.value })} className={inputCls} /></Field>
            <Field label="Descrição" className="col-span-2"><input value={refs[editIdx].descricao} onChange={(e) => setRef(editIdx, { descricao: e.target.value })} className={inputCls} /></Field>
            <Field label="Fornecedor" className="col-span-2">
              <input
                value={refs[editIdx].fornecedor}
                readOnly={fornecedorReadOnly}
                tabIndex={fornecedorReadOnly ? -1 : undefined}
                placeholder={fornecedorReadOnly ? "Preenchido automaticamente pela referência" : undefined}
                onChange={fornecedorReadOnly ? undefined : (e) => setRef(editIdx, { fornecedor: e.target.value })}
                className={inputCls + (fornecedorReadOnly ? " bg-slate-50 text-slate-600 cursor-default" : "")}
              />
            </Field>
            <Field label="Tamanho"><input value={refs[editIdx].tamanho} onChange={(e) => setRef(editIdx, { tamanho: e.target.value })} className={inputCls} /></Field>
            <Field label="Quantidade"><input type="number" value={refs[editIdx].quantidade} onChange={(e) => setRef(editIdx, { quantidade: e.target.value })} className={inputCls} /></Field>
          </div>
        </ItemEditModal>
      )}
    </div>
  );
}

function EtapasTab({ etapas, setEt, addEtapa, rmEtapa, tarefas, onSalvarParcial, salvando }: any) {
  const [editIdx, setEditIdx] = useState<number | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const prevLenRef = useRef<number>(etapas.length);
  useEffect(() => {
    if (etapas.length > prevLenRef.current) {
      requestAnimationFrame(() => {
        const el = listRef.current?.lastElementChild as HTMLElement | undefined;
        el?.scrollIntoView({ behavior: "smooth", block: "center" });
        const firstInput = el?.querySelector("select, input") as HTMLElement | undefined;
        firstInput?.focus?.();
      });
    }
    prevLenRef.current = etapas.length;
  }, [etapas.length]);
  return (
    <div className="space-y-3 relative">
      <div className="flex justify-between items-center sticky top-0 z-20 bg-white/95 backdrop-blur py-2 -mx-1 px-1 border-b border-slate-100">
        <p className="text-xs text-slate-500">Etapas do fluxo. Data prevista e SLA são calculados automaticamente em dias úteis.</p>
        <div className="flex items-center gap-2">
          <button type="button" onClick={addEtapa} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200/80 rounded-xl transition-colors cursor-pointer shadow-2xs">
            <Plus className="w-3.5 h-3.5" />Adicionar
          </button>
          <button type="button" onClick={onSalvarParcial} disabled={salvando} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl transition-colors cursor-pointer disabled:opacity-50 shadow-2xs">
            {salvando ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}Salvar etapas
          </button>
        </div>
      </div>
      {etapas.length === 0 && <div className="text-center py-8 text-slate-400 text-sm border border-dashed rounded-lg">Nenhuma etapa ainda.</div>}
      <div ref={listRef} className="space-y-2 overflow-x-auto pb-2">
        {etapas.map((e: Etapa, idx: number) => {
          const dtPrev = calcDataPrevista(e.dt_inicio, e.dias_uteis_previsto);
          const ini = parseISO(e.dt_inicio); const fim = parseISO(e.dt_fim);
          const diasReal = ini && fim ? diasUteisEntre(ini, fim) : null;
          let sla: { texto: string; cor: string } | null = null;
          if (ini && fim && e.dias_uteis_previsto != null) {
            const ok = (diasReal ?? 0) <= e.dias_uteis_previsto;
            sla = { texto: ok ? `Dentro (${diasReal}d)` : `Atrasado (${diasReal}d)`, cor: ok ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-700" };
          } else if (ini && !fim) sla = { texto: "Em aberto", cor: "bg-amber-100 text-amber-700" };
          return (
            <div key={idx} className="min-w-[720px] etapa-row grid grid-cols-[minmax(200px,2.4fr)_90px_130px_130px_130px_auto] gap-2 items-end p-3 border border-slate-200 rounded-lg">
              <Field label="Tarefa *">
                <select
                  value={e.nome_tarefa || ""}
                  onChange={(ev) => {
                    const nome = ev.target.value;
                    const t = tarefas.find((x: any) => x.nome === nome);
                    setEt(idx, { tarefa_id: t?.id || null, nome_tarefa: nome, dias_uteis_previsto: t?.dias_uteis ?? e.dias_uteis_previsto ?? 1 });
                  }}
                  className={inputCls}
                >
                  <option value="">— Selecionar —</option>
                  {tarefas.map((t: any) => <option key={t.id} value={t.nome}>{t.nome}</option>)}
                </select>
              </Field>
              <Field label="SLA (dias)"><input type="number" min={0} value={e.dias_uteis_previsto ?? ""} onChange={(ev) => setEt(idx, { dias_uteis_previsto: ev.target.value === "" ? null : Number(ev.target.value) })} className={inputCls} /></Field>
              <Field label="Início"><input type="date" value={e.dt_inicio} onChange={(ev) => setEt(idx, { dt_inicio: ev.target.value })} className={inputCls} /></Field>
              <Field label="Previsto"><input value={fmtBR(dtPrev) || "—"} readOnly className={inputCls + " bg-slate-50 text-slate-500"} /></Field>
              <Field label="Finalizado"><input type="date" value={e.dt_fim} onChange={(ev) => setEt(idx, { dt_fim: ev.target.value })} className={inputCls} /></Field>
              <div className="flex items-center gap-1 pb-0.5">
                {sla && <span className={`text-[10px] px-1.5 py-0.5 rounded font-semibold whitespace-nowrap ${sla.cor}`}>{sla.texto}</span>}
                <button type="button" onClick={() => setEditIdx(idx)} className="p-2 text-blue-600 hover:bg-blue-50 rounded-md" title="Editar"><Pencil className="w-4 h-4" /></button>
                <button type="button" onClick={() => rmEtapa(idx)} className="p-2 text-red-500 hover:bg-red-50 rounded-md" title="Remover"><Trash2 className="w-4 h-4" /></button>
              </div>
            </div>
          );
        })}
      </div>
      {editIdx != null && etapas[editIdx] && (
        <ItemEditModal title={`Editar etapa ${etapas[editIdx].nome_tarefa || `#${editIdx + 1}`}`} onClose={() => setEditIdx(null)} onAdd={addEtapa}>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Tarefa" className="col-span-2">
              <select
                value={etapas[editIdx].nome_tarefa || ""}
                onChange={(ev) => {
                  const nome = ev.target.value;
                  const t = tarefas.find((x: any) => x.nome === nome);
                  setEt(editIdx, { tarefa_id: t?.id || null, nome_tarefa: nome, dias_uteis_previsto: t?.dias_uteis ?? etapas[editIdx].dias_uteis_previsto ?? 1 });
                }}
                className={inputCls}
              >
                <option value="">— Selecionar —</option>
                {tarefas.map((t: any) => <option key={t.id} value={t.nome}>{t.nome}</option>)}
              </select>
            </Field>
            <Field label="SLA (dias úteis)"><input type="number" min={0} value={etapas[editIdx].dias_uteis_previsto ?? ""} onChange={(ev) => setEt(editIdx, { dias_uteis_previsto: ev.target.value === "" ? null : Number(ev.target.value) })} className={inputCls} /></Field>
            <Field label="Data prevista"><input value={fmtBR(calcDataPrevista(etapas[editIdx].dt_inicio, etapas[editIdx].dias_uteis_previsto)) || "—"} readOnly className={inputCls + " bg-slate-50 text-slate-500"} /></Field>
            <Field label="Início"><input type="date" value={etapas[editIdx].dt_inicio} onChange={(ev) => setEt(editIdx, { dt_inicio: ev.target.value })} className={inputCls} /></Field>
            <Field label="Finalizado"><input type="date" value={etapas[editIdx].dt_fim} onChange={(ev) => setEt(editIdx, { dt_fim: ev.target.value })} className={inputCls} /></Field>
          </div>
        </ItemEditModal>
      )}
    </div>
  );
}
