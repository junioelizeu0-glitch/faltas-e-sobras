import React, { useEffect, useMemo, useState, useRef } from "react";
import {
  AlertTriangle, Clock, CheckCircle2, Search, FileText, Loader2, X,
  ChevronDown, RefreshCcw, Download, Paperclip, ChevronLeft, ChevronRight,
  Filter, Eye, Pencil, Building2, Store, LayoutGrid, Layers, ListChecks
} from "lucide-react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell, LabelList
} from "recharts";
import { parseDataBR, getBusinessDays, parseValorNumeric, formatarMoedaBR, isSolicitacaoFinanceiroTarefa, getRawDtEmissaoNF } from "@/lib/data-processing";
import ChamadoForm from "./ChamadoForm";
import ErrorBoundary from "./ErrorBoundary";
import { listLojas, getParceiroByLoja, type Loja } from "@/lib/lojas.functions";
import { getModulosComChamadosAbertos, type ModuloComAbertos, fetchDashboardData } from "@/lib/dashboard.functions";
import { useServerFn } from "@tanstack/react-start";
import { toPng } from "html-to-image";
import { exportToExcel } from "@/lib/excel-export";
import { toast } from "sonner";

type Props = {
  rawData: any[] | undefined;
  isLoading?: boolean;
  error?: string | null;
  onChanged?: () => void;
  tabela?: "faltas" | "recall" | "gato";
};

const STORAGE_KEY = "visao_geral_modulo_ativo";

const SLA_LIMITE = 60; // dias úteis
const SLA_ATENCAO = 45;

const fmtBR = (v: any) => {
  if (!v) return "—";
  const s = String(v);
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  const d = parseDataBR(s);
  if (!d) return s;
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
};

function isFinalizado(r: any) {
  const dtFin = String(r["Dt Finalização"] || r.dt_finalizacao || "").trim();
  return dtFin !== "";
}

function siglaCD(v: any): string {
  const s = String(v ?? "").toUpperCase();
  const m = s.match(/\b(ES|PB|TO)\b/);
  if (m) return m[1];
  if (s.includes("ES")) return "ES";
  if (s.includes("PB")) return "PB";
  if (s.includes("TO")) return "TO";
  return "";
}

// Cores dinâmicas para gráficos
const CHART_PALETTE = [
  "#315C48",
  "#6F9275",
  "#A8BD8C",
  "#BA8B4B",
  "#8A9D91",
  "#546E60",
  "#C2A36B",
  "#789A82",
  "#A2AA8C",
  "#6D7D72",
];

export default function PainelAbertos({ rawData, isLoading, error, onChanged, tabela = "faltas" }: Props) {
  // Estados para seleção dinâmica de módulos
  const fetchModulosFn = useServerFn(getModulosComChamadosAbertos);
  const fetchDashboardDataFn = useServerFn(fetchDashboardData);

  const [modulos, setModulos] = useState<ModuloComAbertos[]>([]);
  const [activeModulo, setActiveModulo] = useState<string>(() => {
    if (typeof window !== "undefined") {
      try {
        return localStorage.getItem(STORAGE_KEY) || "";
      } catch {}
    }
    return "";
  });
  const [moduloData, setModuloData] = useState<any[] | null>(null);
  const [isLoadingModulo, setIsLoadingModulo] = useState(false);
  const [isInitialLoading, setIsInitialLoading] = useState(true);

  // Carregar dados de um módulo específico diretamente no banco
  const carregarDadosDoModulo = async (modId: string) => {
    setIsLoadingModulo(true);
    try {
      const res = await fetchDashboardDataFn({ data: { tabela: modId } });
      setModuloData(res || []);
    } catch (err) {
      console.error("Erro ao carregar dados do módulo:", err);
      toast.error("Erro ao carregar chamados do módulo selecionado.");
    } finally {
      setIsLoadingModulo(false);
    }
  };

  // Carregar lista de módulos que têm chamados abertos
  const carregarModulos = async () => {
    try {
      const mods = await fetchModulosFn();
      const lista = Array.isArray(mods) ? mods : [];
      setModulos(lista);

      if (lista.length > 0) {
        let targetId = activeModulo;
        const found = lista.find((m) => m.id === targetId);
        if (!found) {
          // Seleciona o que tem maior número de chamados em aberto na primeira vez
          const sorted = [...lista].sort((a, b) => b.countAbertos - a.countAbertos);
          targetId = sorted[0].id;
        }
        setActiveModulo(targetId);
        try {
          localStorage.setItem(STORAGE_KEY, targetId);
        } catch {}
        await carregarDadosDoModulo(targetId);
      } else {
        setModuloData([]);
      }
    } catch (err) {
      console.error("Erro ao carregar módulos:", err);
    } finally {
      setIsInitialLoading(false);
    }
  };

  useEffect(() => {
    carregarModulos();
  }, []);

  const handleSelectModulo = (modId: string) => {
    if (modId === activeModulo && moduloData !== null) return;
    setActiveModulo(modId);
    try {
      localStorage.setItem(STORAGE_KEY, modId);
    } catch {}
    carregarDadosDoModulo(modId);
  };

  const handleAtualizar = async () => {
    await carregarModulos();
    onChanged?.();
  };

  const effectiveData = moduloData !== null ? moduloData : (rawData || []);
  const effectiveLoading = isLoadingModulo || (isInitialLoading && isLoading);
  const effectiveTabela = (activeModulo === "recall" ? "recall" : (activeModulo === "gato" ? "gato" : "faltas")) as "faltas" | "recall" | "gato";
  // Estados dos painéis retráteis
  const [isGraficosOpen, setIsGraficosOpen] = useState(true);
  const [isAtividadesOpen, setIsAtividadesOpen] = useState(true);

  // Mapeamento de lojas para Franquia vs Própria
  const [lojasMap, setLojasMap] = useState<Record<string, string>>({});
  const getLojasFn = useServerFn(listLojas);

  useEffect(() => {
    getLojasFn()
      .then((data) => {
        if (data && Array.isArray(data)) {
          const map: Record<string, string> = {};
          data.forEach((l) => {
            const num = String(l.numero || "").trim();
            const rz = String(l.razao_social || "").trim().toLowerCase();
            const tp = String(l.tipo || "").trim();
            if (num) map[num] = tp;
            if (rz) map[rz] = tp;
          });
          setLojasMap(map);
        }
      })
      .catch(() => {});
  }, []);

  // Determinar o Tipo de Loja (Franquia vs Própria)
  const classifyTipoLoja = (r: any): "Franquia" | "Própria" | "Geral" => {
    const lojaVal = String(r.Loja || r.loja || "").trim();
    if (lojasMap[lojaVal]) {
      const tp = lojasMap[lojaVal].toLowerCase();
      if (tp.includes("propria") || tp.includes("própria")) return "Própria";
      if (tp.includes("franquia")) return "Franquia";
    }
    const valUpper = lojaVal.toUpperCase();
    if (valUpper.includes("PROPRIA") || valUpper.includes("PRÓPRIA")) return "Própria";
    if (valUpper.includes("FRANQUIA") || valUpper.includes("FRANQ")) return "Franquia";

    const tpCampo = String(r.tipo_loja || r["Tipo de Loja"] || "").toLowerCase();
    if (tpCampo.includes("propria") || tpCampo.includes("própria")) return "Própria";
    if (tpCampo.includes("franquia")) return "Franquia";

    return "Franquia";
  };

  // Filtros da tabela de atividades
  const [query, setQuery] = useState("");
  const [cdFilter, setCdFilter] = useState<"Todos" | "ES" | "PB" | "TO">("Todos");
  const [alertaFilter, setAlertaFilter] = useState<"todos" | "vencido" | "atencao" | "prazo">("todos");
  const [statusFilter, setStatusFilter] = useState<string>("Todos");
  const [tarefaFilter, setTarefaFilter] = useState<string>("Todas");
  const [lojaFilter, setLojaFilter] = useState<string>("Todas");
  const [editingId, setEditingId] = useState<string | null>(null);

  // Estado do Modal de Pré-Lista (Drill-down dos gráficos)
  const [isDrillOpen, setIsDrillOpen] = useState(false);
  const [drillTitle, setDrillTitle] = useState("");
  const [drillRows, setDrillRows] = useState<any[]>([]);
  const [drillBusca, setDrillBusca] = useState("");

  // Refs para exportação de imagem dos gráficos
  const chart1Ref = useRef<HTMLDivElement>(null);
  const chart2Ref = useRef<HTMLDivElement>(null);
  const chart3Ref = useRef<HTMLDivElement>(null);

  const handleExportChart = async (ref: React.RefObject<HTMLDivElement | null>, filename: string) => {
    if (!ref.current) return;
    try {
      const dataUrl = await toPng(ref.current, {
        cacheBust: true,
        backgroundColor: "#ffffff",
        pixelRatio: 2
      });
      const link = document.createElement("a");
      link.download = `${filename}.png`;
      link.href = dataUrl;
      link.click();
    } catch (err) {
      console.error("Erro ao exportar gráfico:", err);
    }
  };

  // Dados processados dos chamados em aberto (Apenas NÃO FINALIZADOS)
  const rows = useMemo(() => {
    const hoje = new Date();
    hoje.setHours(23, 59, 59, 999);
    const inicioAno = new Date(hoje.getFullYear(), 0, 1, 0, 0, 0, 0);
    return (effectiveData || [])
      .filter((r) => {
        if (isFinalizado(r)) return false;
        const dtAb = parseDataBR(r["Dt Abertura"]);
        if (!dtAb) return false;
        return dtAb >= inicioAno && dtAb <= hoje;
      })
      .map((r) => {
        const dtAb = parseDataBR(r["Dt Abertura"]);
        const dias = dtAb ? getBusinessDays(dtAb, hoje) : 0;
        let alerta: "vencido" | "atencao" | "prazo" = "prazo";
        if (dias > SLA_LIMITE) alerta = "vencido";
        else if (dias >= SLA_ATENCAO) alerta = "atencao";
        const tipoLoja = classifyTipoLoja(r);

        return {
          id: r.id || r._id || r.Chamado,
          chamado: r.Chamado,
          loja: r.Loja || "—",
          tipoLoja,
          cd: siglaCD(r.CD),
          tipo: r.Tipo || "Falta/Sobra",
          tarefa: (String(r["Situação "] ?? r["Situação"] ?? r.situacao ?? "").trim()) || "Monitoramento",
          status: r["Status Chamado"] || "Em Aberto",
          dtAbertura: r["Dt Abertura"],
          dtEmissao: getRawDtEmissaoNF(r),
          dias,
          alerta,
          valor: parseValorNumeric(r[" Valor "] || r.valor || r.Valor),
          raw: r
        };
      })
      .sort((a, b) => b.dias - a.dias);
  }, [effectiveData, lojasMap]);

  // Opções de seletores
  const statusOpts = useMemo(() => {
    const s = new Set<string>();
    rows.forEach((r) => { if (r.status) s.add(String(r.status)); });
    return ["Todos", ...Array.from(s).sort()];
  }, [rows]);
  const tarefaOpts = useMemo(() => {
    const s = new Set<string>();
    rows.forEach((r) => { if (r.tarefa && r.tarefa !== "—") s.add(r.tarefa); });
    return ["Todas", ...Array.from(s).sort()];
  }, [rows]);
  const lojaOpts = useMemo(() => {
    const s = new Set<string>();
    rows.forEach((r) => { if (r.loja) s.add(String(r.loja)); });
    return ["Todas", ...Array.from(s).sort((a, b) => a.localeCompare(b, "pt-BR", { numeric: true }))];
  }, [rows]);

  // Filtro principal de chamados
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (cdFilter !== "Todos" && r.cd !== cdFilter) return false;
      if (alertaFilter !== "todos" && r.alerta !== alertaFilter) return false;
      if (statusFilter !== "Todos" && String(r.status) !== statusFilter) return false;
      if (tarefaFilter !== "Todas" && r.tarefa !== tarefaFilter) return false;
      if (lojaFilter !== "Todas" && String(r.loja) !== lojaFilter) return false;
      if (!q) return true;
      return (
        String(r.chamado).toLowerCase().includes(q) ||
        String(r.loja).toLowerCase().includes(q) ||
        String(r.tarefa).toLowerCase().includes(q) ||
        String(r.status).toLowerCase().includes(q) ||
        String(r.tipo).toLowerCase().includes(q)
      );
    });
  }, [rows, query, cdFilter, alertaFilter, statusFilter, tarefaFilter, lojaFilter]);

  const counts = useMemo(() => {
    const c = { total: rows.length, vencido: 0, atencao: 0, prazo: 0 };
    rows.forEach((r) => { c[r.alerta] += 1; });
    return c;
  }, [rows]);

  // Exportação em Excel profissional (.xlsx) das atividades em aberto
  const handleExportExcel = () => {
    const dataToExport = filtered.length > 0 ? filtered : rows;
    if (!dataToExport || dataToExport.length === 0) {
      toast.info("Nenhuma atividade em aberto disponível para exportação.");
      return;
    }

    const exportRows = dataToExport.map((r) => {
      let alertaFormatado = "No Prazo";
      if (r.alerta === "vencido") alertaFormatado = "> 60d (Atraso)";
      else if (r.alerta === "atencao") alertaFormatado = "45d-60d (Atenção)";

      const rowObj: Record<string, any> = {
        "Nº Chamado": r.chamado || "—",
        "Tipo": r.tipo || "Falta/Sobra",
        "Loja": r.loja || "—",
        "Cód. Parceiro": r.raw?.parceiro || r.raw?.Parceiro || getParceiroByLoja(r.loja) || "—",
        "Tipo de Loja": r.tipoLoja || "Franquia",
        "CD": r.cd || "Geral",
        "Data Abertura": fmtBR(r.dtAbertura),
        "Tarefa Atual": r.tarefa || "—",
        "Status Chamado": r.status || "Em Aberto",
        "Duração (Dias Úteis)": r.dias,
        "Status do Prazo": alertaFormatado,
        "Valor (R$)": r.valor ?? 0,
      };

      if (effectiveTabela === "recall") {
        rowObj["Referência / SKU"] = r.referencia || r.raw?.Referencia || r.raw?.referencia || "—";
      }

      if (r.raw?.NF || r.raw?.["Nº NF"] || r.raw?.nf) {
        rowObj["Nº NF"] = r.raw.NF || r.raw["Nº NF"] || r.raw.nf;
      }
      if (r.dtEmissao || isSolicitacaoFinanceiroTarefa(r.tarefa)) {
        rowObj["Dt Emissão NF"] = fmtBR(r.dtEmissao);
      }
      if (r.raw?.Transportadora || r.raw?.transportadora) {
        rowObj["Transportadora"] = r.raw.Transportadora || r.raw.transportadora;
      }
      if (r.raw?.Conferente || r.raw?.conferente) {
        rowObj["Conferente"] = r.raw.Conferente || r.raw.conferente;
      }
      if (r.raw?.Motivo || r.raw?.motivo) {
        rowObj["Motivo"] = r.raw.Motivo || r.raw.motivo;
      }

      return rowObj;
    });

    const dataHoje = new Date().toISOString().slice(0, 10);
    const sufixoFiltro = alertaFilter !== "todos" ? `_${alertaFilter}` : "";
    const moduloNome = modulos.find((m) => m.id === activeModulo)?.label || (effectiveTabela === "recall" ? "Recall" : "Faltas e Sobras");
    const filename = `Atividades_Em_Aberto_${moduloNome.replace(/\s+/g, "_")}_${dataHoje}${sufixoFiltro}.xlsx`;

    exportToExcel(exportRows, {
      filename,
      sheetName: "Atividades em Aberto",
    });

    toast.success(`Relatório Excel exportado com sucesso (${exportRows.length} chamados)!`);
  };

  // =========================================================================
  // GRÁFICOS (APENAS COM DADOS VÁLIDOS, SEM MESES COM TOTAL 0)
  // =========================================================================

  // GRÁFICO 1: Controle de Chamados (Apenas Não Finalizados e Mês > 0)
  const controleChamadosData = useMemo(() => {
    const monthCounts: Record<string, { monthLabel: string; yearMonth: string; total: number; vencidos: number }> = {};
    const now = new Date();

    for (let i = 11; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const mStr = d.toLocaleDateString("pt-BR", { month: "short" }).replace(".", "");
      const label = `${mStr.charAt(0).toUpperCase() + mStr.slice(1)}/${String(d.getFullYear()).slice(2)}`;
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      monthCounts[key] = { monthLabel: label, yearMonth: key, total: 0, vencidos: 0 };
    }

    rows.forEach((r) => {
      const dt = parseDataBR(r.dtAbertura);
      if (!dt) return;
      const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`;
      if (monthCounts[key]) {
        monthCounts[key].total += 1;
        if (r.alerta === "vencido") {
          monthCounts[key].vencidos += 1;
        }
      }
    });

    // IGNORAR MESES SEM INFORMAÇÃO (TOTAL === 0)
    return Object.values(monthCounts)
      .filter((item) => item.total > 0)
      .map((item, idx) => ({
        name: item.monthLabel,
        yearMonth: item.yearMonth,
        total: item.total,
        vencidos: item.vencidos,
        fill: CHART_PALETTE[idx % CHART_PALETTE.length]
      }));
  }, [rows]);

  // GRÁFICO 2: Tarefas em Aberto (Filtrar apenas chamados em aberto por tarefa)
  const tarefasEmAbertoData = useMemo(() => {
    const map: Record<string, number> = {};
    rows.forEach((r) => {
      const t = r.tarefa || "Outros";
      map[t] = (map[t] || 0) + 1;
    });

    return Object.entries(map)
      .map(([tarefaName, total], idx) => ({
        name: tarefaName.length > 18 ? `${tarefaName.substring(0, 16)}...` : tarefaName,
        fullTarefName: tarefaName,
        total,
        fill: CHART_PALETTE[(idx + 2) % CHART_PALETTE.length]
      }))
      .filter((item) => item.total > 0)
      .sort((a, b) => b.total - a.total);
  }, [rows]);

  // GRÁFICO 3: Chamados por Tipo de Loja (Franquia vs Própria)
  const chamadosPorTipoLojaData = useMemo(() => {
    let franquiaCount = 0;
    let propriaCount = 0;
    let geralCount = 0;

    rows.forEach((r) => {
      if (r.tipoLoja === "Franquia") franquiaCount++;
      else if (r.tipoLoja === "Própria") propriaCount++;
      else geralCount++;
    });

    return [
      { name: "Franquias", categoryKey: "Franquia", total: franquiaCount, fill: "#06b6d4" },
      { name: "Lojas Próprias", categoryKey: "Própria", total: propriaCount, fill: "#a855f7" },
      ...(geralCount > 0 ? [{ name: "Outras / Geral", categoryKey: "Geral", total: geralCount, fill: "#64748b" }] : [])
    ].filter((item) => item.total > 0);
  }, [rows]);

  // =========================================================================
  // HANDLERS PARA DRILL-DOWN / CLIQUE NOS GRÁFICOS
  // =========================================================================
  const handleChart1Click = (data: any) => {
    if (!data || !data.yearMonth) return;
    const key = data.yearMonth;
    const name = data.name;

    const list = rows.filter((r) => {
      const dt = parseDataBR(r.dtAbertura);
      if (!dt) return false;
      const rKey = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`;
      return rKey === key;
    });

    setDrillTitle(`Chamados Abertos em ${name} (${list.length} chamados)`);
    setDrillRows(list);
    setDrillBusca("");
    setIsDrillOpen(true);
  };

  const handleChartTarefasClick = (data: any) => {
    if (!data || !data.fullTarefName) return;
    const tName = data.fullTarefName;
    const list = rows.filter((r) => r.tarefa === tName);

    setDrillTitle(`Tarefas em Aberto: ${tName} (${list.length} chamados)`);
    setDrillRows(list);
    setDrillBusca("");
    setIsDrillOpen(true);
  };

  const handleChartTipoLojaClick = (data: any) => {
    if (!data || !data.categoryKey) return;
    const cat = data.categoryKey;
    const name = data.name;

    const list = rows.filter((r) => r.tipoLoja === cat || (cat === "Geral" && r.tipoLoja !== "Franquia" && r.tipoLoja !== "Própria"));

    setDrillTitle(`Chamados de Lojas: ${name} (${list.length} chamados)`);
    setDrillRows(list);
    setDrillBusca("");
    setIsDrillOpen(true);
  };

  // Filtragem interna da Pré-lista no modal
  const filteredDrillRows = useMemo(() => {
    const q = drillBusca.trim().toLowerCase();
    if (!q) return drillRows;
    return drillRows.filter(
      (r) =>
        String(r.chamado).toLowerCase().includes(q) ||
        String(r.loja).toLowerCase().includes(q) ||
        String(r.tarefa).toLowerCase().includes(q) ||
        String(r.status).toLowerCase().includes(q) ||
        String(r.tipo).toLowerCase().includes(q)
    );
  }, [drillRows, drillBusca]);

  // Paginação expandida para mais chamados na tela
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50); // Padrão 50 itens
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const pageRows = filtered.slice((page - 1) * pageSize, page * pageSize);

  useEffect(() => { setPage(1); }, [query, cdFilter, alertaFilter, statusFilter, tarefaFilter, lojaFilter, pageSize]);

  return (
    <div className="min-h-screen bg-[#F4F6F5] p-3 md:p-4 space-y-3 text-slate-800 font-sans">

      {/* ========================================================================= */}
      {/* 0. SELETOR DE MÓDULOS (SEGMENTED CONTROL NO ESTILO EXECUTIVO)             */}
      {/* ========================================================================= */}
      {modulos.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <div className="inline-flex items-center p-1 bg-white rounded-xl border border-slate-200/80 shadow-[0_2px_10px_rgba(0,0,0,0.03)] gap-1 max-w-full overflow-x-auto">
            {modulos.map((mod) => {
              const isActive = mod.id === activeModulo;
              return (
                <button
                  key={mod.id}
                  type="button"
                  onClick={() => handleSelectModulo(mod.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                    isActive
                      ? "bg-[#20352d] text-white shadow-xs"
                      : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                  }`}
                >
                  <span>{mod.label}</span>
                  <span
                    className={`inline-flex items-center justify-center px-2 py-0.5 rounded-full text-xs font-bold transition-colors ${
                      isActive ? "bg-white/20 text-white" : "bg-slate-100 text-slate-700"
                    }`}
                  >
                    {mod.countAbertos}
                  </span>
                </button>
              );
            })}
          </div>

          {effectiveLoading && (
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 bg-white px-3 py-1.5 rounded-xl border border-slate-200/60 shadow-2xs">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-700" />
              <span>Atualizando dados...</span>
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* 1. SEÇÃO RETRÁTIL: GRÁFICOS LIMPOS (APENAS COM INFORMAÇÃO REAL)           */}
      {/* ========================================================================= */}
      <section className="bg-white rounded-2xl border border-slate-200/70 shadow-[0_2px_10px_rgba(0,0,0,0.03)] transition-all overflow-hidden">
        {/* Cabeçalho do Card Gráficos */}
        <div className="px-4 py-2.5 border-b border-slate-100 flex items-center justify-between bg-white select-none">
          <div className="flex items-center gap-2.5">
            <h2 className="text-sm font-bold text-slate-900 tracking-tight">Gráficos</h2>
          </div>
          <button
            onClick={() => setIsGraficosOpen(!isGraficosOpen)}
            className="w-7 h-7 rounded-lg bg-blue-600 hover:bg-blue-700 text-white flex items-center justify-center transition-colors shadow-xs cursor-pointer"
            title={isGraficosOpen ? "Recolher Gráficos" : "Expandir Gráficos"}
          >
            <ChevronDown className={`w-5 h-5 transition-transform duration-200 ${isGraficosOpen ? "" : "rotate-180"}`} />
          </button>
        </div>

        {/* Conteúdo Expandível dos Gráficos */}
        {isGraficosOpen && (
          <div className="p-3 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 bg-slate-50/40 min-w-0">

            {/* GRÁFICO 1: CONTROLE DE CHAMADOS (NÃO FINALIZADOS E APENAS MESES COM DADOS) */}
            <div ref={chart1Ref} className="bg-white p-3 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col justify-between relative min-w-0 w-full">
              <div className="flex items-start justify-between mb-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-800 leading-tight">Controle de Chamados (Não Finalizados)</h3>
                  <p className="text-xs text-slate-500">Volume por mês de abertura e controle SLA (&gt;60D)</p>
                </div>
                <button
                  onClick={() => handleExportChart(chart1Ref, "controle-chamados")}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                  title="Baixar Gráfico"
                >
                  <Download className="w-4 h-4" />
                </button>
              </div>

              <div className="h-44 w-full mt-1 cursor-pointer">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={controleChamadosData} margin={{ top: 20, right: 10, left: -20, bottom: 25 }}>
                    <CartesianGrid strokeDasharray="2 2" vertical={false} stroke="#e2e8f0" />
                    <XAxis dataKey="name" tick={{ fontSize: 10, fill: "#64748b" }} interval={0} angle={-35} textAnchor="end" />
                    <YAxis tick={{ fontSize: 10, fill: "#64748b" }} domain={[0, "auto"]} />
                    <Tooltip
                      cursor={{ fill: "rgba(6, 182, 212, 0.08)" }}
                      content={({ active, payload }) => {
                        if (active && payload && payload.length) {
                          const d = payload[0].payload;
                          return (
                            <div className="bg-slate-900 text-white p-2.5 rounded-xl text-xs shadow-lg space-y-1">
                              <p className="font-bold border-b border-slate-700 pb-1">{d.name}</p>
                              <p>Aberturas: <strong>{d.total}</strong> chamados</p>
                              <p className="text-rose-400">Atrasados (&gt;60D): <strong>{d.vencidos}</strong></p>
                            </div>
                          );
                        }
                        return null;
                      }}
                    />
                    <Bar
                      dataKey="total"
                      radius={[6, 6, 0, 0]}
                      barSize={22}
                      onClick={(entry) => handleChart1Click(entry)}
                    >
                      <LabelList dataKey="total" position="top" style={{ fontSize: "11px", fontWeight: "bold", fill: "#334155" }} />
                      {controleChamadosData.map((entry, index) => (
                        <Cell
                          key={`cell-c1-${index}`}
                          fill={entry.fill}
                          className="hover:opacity-80 transition-opacity cursor-pointer"
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-100 text-xs text-slate-500 font-medium">
                <span>Meses com chamados ativos</span>
                <span className="font-bold text-slate-700">Total: {counts.total}</span>
              </div>
            </div>

            {/* GRÁFICO 2: TAREFAS EM ABERTO */}
            <div ref={chart2Ref} className="bg-white p-3 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col justify-between relative min-w-0 w-full">
              <div className="flex items-start justify-between mb-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-800 leading-tight">Tarefas em Aberto</h3>
                  <p className="text-xs text-slate-500">Distribuição de chamados pendentes por etapa</p>
                </div>
                <button
                  onClick={() => handleExportChart(chart2Ref, "tarefas-em-aberto")}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                  title="Baixar Gráfico"
                >
                  <Download className="w-4 h-4" />
                </button>
              </div>

              <div className="h-44 w-full mt-1 cursor-pointer">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={tarefasEmAbertoData} margin={{ top: 20, right: 10, left: -20, bottom: 35 }}>
                    <CartesianGrid strokeDasharray="2 2" vertical={false} stroke="#e2e8f0" />
                    <XAxis dataKey="name" tick={{ fontSize: 9, fill: "#64748b" }} interval={0} angle={-45} textAnchor="end" />
                    <YAxis tick={{ fontSize: 10, fill: "#64748b" }} domain={[0, "auto"]} />
                    <Tooltip
                      cursor={{ fill: "rgba(249, 115, 22, 0.08)" }}
                      content={({ active, payload }) => {
                        if (active && payload && payload.length) {
                          const d = payload[0].payload;
                          return (
                            <div className="bg-slate-900 text-white p-2.5 rounded-xl text-xs shadow-lg space-y-1">
                              <p className="font-bold border-b border-slate-700 pb-1">{d.fullTarefName}</p>
                              <p>Total em Aberto: <strong>{d.total}</strong> chamados</p>
                            </div>
                          );
                        }
                        return null;
                      }}
                    />
                    <Bar
                      dataKey="total"
                      radius={[6, 6, 0, 0]}
                      barSize={22}
                      onClick={(entry) => handleChartTarefasClick(entry)}
                    >
                      <LabelList dataKey="total" position="top" style={{ fontSize: "11px", fontWeight: "bold", fill: "#334155" }} />
                      {tarefasEmAbertoData.map((entry, index) => (
                        <Cell
                          key={`cell-c2-${index}`}
                          fill={entry.fill}
                          className="hover:opacity-80 transition-opacity cursor-pointer"
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-100 text-xs text-slate-500 font-medium">
                <span>Por etapa atual do fluxo</span>
                <span className="font-bold text-slate-700">{tarefasEmAbertoData.length} etapas</span>
              </div>
            </div>

            {/* GRÁFICO 3: CHAMADOS POR TIPO DE LOJA (FRANQUIA VS PRÓPRIA) */}
            <div ref={chart3Ref} className="bg-white p-3 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col justify-between relative min-w-0 w-full md:col-span-2 xl:col-span-1">
              <div className="flex items-start justify-between mb-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-800 leading-tight">Chamados por Tipo de Loja</h3>
                  <p className="text-xs text-slate-500">Franquias vs Lojas Próprias</p>
                </div>
                <button
                  onClick={() => handleExportChart(chart3Ref, "chamados-por-tipo-loja")}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                  title="Baixar Gráfico"
                >
                  <Download className="w-4 h-4" />
                </button>
              </div>

              <div className="h-44 w-full mt-1 cursor-pointer">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chamadosPorTipoLojaData} margin={{ top: 25, right: 20, left: 0, bottom: 20 }}>
                    <CartesianGrid strokeDasharray="2 2" vertical={false} stroke="#e2e8f0" />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fontWeight: "bold", fill: "#475569" }} />
                    <YAxis tick={{ fontSize: 10, fill: "#64748b" }} domain={[0, "auto"]} />
                    <Tooltip
                      cursor={{ fill: "rgba(168, 85, 247, 0.08)" }}
                      content={({ active, payload }) => {
                        if (active && payload && payload.length) {
                          const d = payload[0].payload;
                          return (
                            <div className="bg-slate-900 text-white p-2.5 rounded-xl text-xs shadow-lg space-y-1">
                              <p className="font-bold border-b border-slate-700 pb-1">{d.name}</p>
                              <p>Total de Chamados: <strong>{d.total}</strong></p>
                            </div>
                          );
                        }
                        return null;
                      }}
                    />
                    <Bar
                      dataKey="total"
                      radius={[6, 6, 0, 0]}
                      barSize={40}
                      onClick={(entry) => handleChartTipoLojaClick(entry)}
                    >
                      <LabelList dataKey="total" position="top" style={{ fontSize: "12px", fontWeight: "black", fill: "#1e293b" }} />
                      {chamadosPorTipoLojaData.map((entry, index) => (
                        <Cell
                          key={`cell-c3-${index}`}
                          fill={entry.fill}
                          className="hover:opacity-80 transition-opacity cursor-pointer"
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-100 text-xs text-slate-500 font-medium">
                <span>Modelo corporativo</span>
                <span className="font-bold text-slate-700">Franquias vs Próprias</span>
              </div>
            </div>

          </div>
        )}
      </section>

      {/* ========================================================================= */}
      {/* 2. SEÇÃO RETRÁTIL: ATIVIDADES A SEREM REALIZADAS (GRID EXIBIDO COMPLETO)   */}
      {/* ========================================================================= */}
      <section className="bg-white rounded-2xl border border-slate-200/70 shadow-[0_2px_10px_rgba(0,0,0,0.03)] transition-all overflow-hidden">

        {/* Cabeçalho Limpo: Mantida APENAS a Setinha de Atualizar e o Botão de Recolher */}
        <div className="px-4 py-2.5 border-b border-slate-100 flex items-center justify-between bg-white select-none">
          <div className="flex items-center gap-3">
            <h2 className="text-sm font-bold text-slate-900 tracking-tight">
              Atividades a serem realizadas
            </h2>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 text-slate-600">
            <button
              onClick={handleExportExcel}
              className="p-2 sm:px-3 sm:py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 hover:text-emerald-800 text-emerald-700 transition-colors cursor-pointer border border-emerald-200/80 flex items-center gap-1.5 text-xs font-semibold shadow-2xs"
              title="Gerar Relatório em Excel (.xlsx) das atividades"
            >
              <Download className="w-4 h-4 text-emerald-700" />
              <span>Exportar Excel</span>
            </button>

            <button
              onClick={() => onChanged?.()}
              className="p-2 sm:px-3 sm:py-2 rounded-xl bg-slate-100 hover:bg-emerald-50 hover:text-emerald-700 transition-colors cursor-pointer border border-slate-200/60 flex items-center gap-1.5 text-xs font-semibold"
              title="Atualizar Chamados"
            >
              <RefreshCcw className="w-4 h-4 text-emerald-600" />
              <span className="hidden sm:inline">Atualizar</span>
            </button>

            <button
              onClick={() => setIsAtividadesOpen(!isAtividadesOpen)}
              className="w-9 h-9 rounded-xl bg-[#20352d] hover:bg-[#162520] text-white flex items-center justify-center transition-colors shadow-xs cursor-pointer"
              title={isAtividadesOpen ? "Recolher Atividades" : "Expandir Atividades"}
            >
              <ChevronDown className={`w-5 h-5 transition-transform duration-200 ${isAtividadesOpen ? "" : "rotate-180"}`} />
            </button>
          </div>
        </div>

        {/* Conteúdo Expandível da Tabela (Grid Exibido de Forma Fluida Sem Truncamento) */}
        {isAtividadesOpen && (
          <div className="p-3 md:p-4 space-y-3 bg-white">

            {/* Barra Superior de KPIs de Status + Campo Pesquisar */}
            <div className="flex flex-wrap items-center justify-between gap-4 pb-2 border-b border-slate-100">

              {/* Badges de Pílulas de KPI com Ponto Indicador */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => setAlertaFilter("todos")}
                  className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                    alertaFilter === "todos"
                      ? "bg-slate-900 text-white shadow-xs"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  <span>Em Aberto</span>
                  <span className="px-1.5 py-0.2 text-[10px] rounded-full bg-slate-700 text-white font-bold">
                    {counts.total}
                  </span>
                </button>

                <button
                  onClick={() => setAlertaFilter("prazo")}
                  className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold border transition-all cursor-pointer ${
                    alertaFilter === "prazo"
                      ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                      : "bg-emerald-50 text-emerald-700 border-emerald-200/60 hover:bg-emerald-100"
                  }`}
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  <span>No Prazo</span>
                  <span className="font-bold">({counts.prazo})</span>
                </button>

                <button
                  onClick={() => setAlertaFilter("atencao")}
                  className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold border transition-all cursor-pointer ${
                    alertaFilter === "atencao"
                      ? "bg-amber-600 text-white border-amber-600 shadow-xs"
                      : "bg-amber-50 text-amber-700 border-amber-200/60 hover:bg-amber-100"
                  }`}
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                  <span>Atenção (≥45D)</span>
                  <span className="font-bold">({counts.atencao})</span>
                </button>

                <button
                  onClick={() => setAlertaFilter("vencido")}
                  className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold border transition-all cursor-pointer ${
                    alertaFilter === "vencido"
                      ? "bg-rose-600 text-white border-rose-600 shadow-xs"
                      : "bg-rose-50 text-rose-700 border-rose-200/60 hover:bg-rose-100"
                  }`}
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
                  <span>Vencidos (&gt;60D)</span>
                  <span className="font-bold">({counts.vencido})</span>
                </button>
              </div>

              {/* Campo Pesquisar Alinhado à Direita */}
              <div className="flex items-center gap-3">
                <div className="relative w-64 md:w-80">
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Pesquisar chamado, loja, tarefa..."
                    className="w-full pl-9 pr-4 py-1.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-800 shadow-2xs focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 outline-none transition-all placeholder:text-slate-400 font-medium"
                  />
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  {query && (
                    <button
                      onClick={() => setQuery("")}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Filtros em Linha + Seletor de Quantidade de Chamados por Tela */}
            <div className="flex flex-wrap items-center gap-3 py-2 px-3 bg-slate-50/70 rounded-xl border border-slate-200/60 text-xs">
              <div className="flex items-center gap-1.5 text-slate-500 font-bold uppercase tracking-wider text-[10px]">
                <Filter className="w-3.5 h-3.5 text-emerald-700" /> Filtros:
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-slate-500 text-[11px]">CD:</span>
                <select
                  value={cdFilter}
                  onChange={(e) => setCdFilter(e.target.value as any)}
                  className="bg-white border border-slate-200 rounded-lg px-2 py-1 text-xs font-semibold text-slate-700 outline-none cursor-pointer focus:border-emerald-500"
                >
                  <option value="Todos">Todos os CDs</option>
                  <option value="ES">ES</option>
                  <option value="PB">PB</option>
                  <option value="TO">TO</option>
                </select>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-slate-500 text-[11px]">Status:</span>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="bg-white border border-slate-200 rounded-lg px-2 py-1 text-xs font-semibold text-slate-700 outline-none cursor-pointer focus:border-emerald-500"
                >
                  {statusOpts.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-slate-500 text-[11px]">Tarefa:</span>
                <select
                  value={tarefaFilter}
                  onChange={(e) => setTarefaFilter(e.target.value)}
                  className="bg-white border border-slate-200 rounded-lg px-2 py-1 text-xs font-semibold text-slate-700 outline-none cursor-pointer focus:border-emerald-500 max-w-[180px]"
                >
                  {tarefaOpts.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-slate-500 text-[11px]">Loja:</span>
                <select
                  value={lojaFilter}
                  onChange={(e) => setLojaFilter(e.target.value)}
                  className="bg-white border border-slate-200 rounded-lg px-2 py-1 text-xs font-semibold text-slate-700 outline-none cursor-pointer focus:border-emerald-500 max-w-[160px]"
                >
                  {lojaOpts.map((l) => (
                    <option key={l} value={l}>{l}</option>
                  ))}
                </select>
              </div>

              {/* Seletor de Quantidade de Chamados na Tela */}
              <div className="flex items-center gap-2 w-full sm:w-auto sm:ml-auto">
                <span className="text-slate-500 text-[11px]">Exibir:</span>
                <select
                  value={pageSize}
                  onChange={(e) => setPageSize(Number(e.target.value))}
                  className="bg-white border border-slate-200 rounded-lg px-2 py-1 text-xs font-bold text-slate-800 outline-none cursor-pointer focus:border-emerald-500"
                >
                  <option value={25}>25 por tela</option>
                  <option value={50}>50 por tela</option>
                  <option value={100}>100 por tela</option>
                  <option value={9999}>Todos ({filtered.length})</option>
                </select>

                <button
                  type="button"
                  onClick={handleExportExcel}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs transition-colors cursor-pointer shadow-2xs"
                  title="Exportar chamados filtrados para Excel (.xlsx)"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Excel</span>
                </button>
              </div>
            </div>

            {/* TABELA DE ATIVIDADES RESTRITA A APENAS AS COLUNAS SOLICITADAS */}
            <div className="w-full overflow-x-auto overflow-y-auto min-h-[400px] max-h-[780px] border border-slate-200/80 rounded-xl bg-white shadow-xs">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="sticky top-0 z-20 bg-slate-100 shadow-2xs">
                  <tr className="bg-slate-100">
                    <th className="sticky top-0 z-20 bg-slate-100 px-4 py-3 text-center min-w-[130px] text-slate-700 font-bold uppercase tracking-wider text-[11px] border-b border-slate-200">Chamado</th>
                    <th className="sticky top-0 z-20 bg-slate-100 px-4 py-3 min-w-[130px] text-slate-700 font-bold uppercase tracking-wider text-[11px] border-b border-slate-200">Tipo</th>
                    {(effectiveTabela === "recall" || effectiveTabela === "gato") && <th className="sticky top-0 z-20 bg-slate-100 px-4 py-3 min-w-[120px] text-slate-700 font-bold uppercase tracking-wider text-[11px] border-b border-slate-200">Ref</th>}
                    <th className="sticky top-0 z-20 bg-slate-100 px-4 py-3 w-28 text-slate-700 font-bold uppercase tracking-wider text-[11px] border-b border-slate-200">Data abertura</th>
                    <th className="sticky top-0 z-20 bg-slate-100 px-3 py-3 w-24 text-center text-slate-700 font-bold uppercase tracking-wider text-[11px] border-b border-slate-200">CD</th>
                    <th className="sticky top-0 z-20 bg-slate-100 px-4 py-3 min-w-[180px] text-slate-700 font-bold uppercase tracking-wider text-[11px] border-b border-slate-200">Tarefa atual</th>
                    <th className="sticky top-0 z-20 bg-slate-100 px-4 py-3 w-36 text-center text-slate-700 font-bold uppercase tracking-wider text-[11px] border-b border-slate-200">Duração (dias úteis)</th>
                    <th className="sticky top-0 z-20 bg-slate-100 px-4 py-3 w-20 text-center text-slate-700 font-bold uppercase tracking-wider text-[11px] border-b border-slate-200">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {effectiveLoading && (
                    <tr>
                      <td colSpan={(effectiveTabela === "recall" || effectiveTabela === "gato") ? 8 : 7} className="py-12 text-center text-slate-500">
                        <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-emerald-600" />
                        <span>Carregando atividades em aberto...</span>
                      </td>
                    </tr>
                  )}

                  {!effectiveLoading && error && (
                    <tr>
                      <td colSpan={(effectiveTabela === "recall" || effectiveTabela === "gato") ? 8 : 7} className="py-10 text-center text-rose-600 font-medium">
                        Não foi possível carregar os chamados. Tente recarregar.
                      </td>
                    </tr>
                  )}

                  {!effectiveLoading && !error && pageRows.length === 0 && (
                    <tr>
                      <td colSpan={(effectiveTabela === "recall" || effectiveTabela === "gato") ? 8 : 7} className="py-10 text-center text-slate-400">
                        Nenhuma atividade encontrada com os filtros selecionados.
                      </td>
                    </tr>
                  )}

                  {!effectiveLoading && !error && pageRows.map((r, i) => {
                    return (
                      <tr
                        key={`${r.chamado}-${i}`}
                        onClick={() => r.id && setEditingId(String(r.id))}
                        className="hover:bg-slate-50/80 transition-colors cursor-pointer group"
                      >
                        {/* 1. Chamado (Centralizado) */}
                        <td className="px-4 py-2.5 text-center font-bold text-slate-800 group-hover:text-emerald-700 transition-colors">
                          <span>{r.chamado}</span>
                        </td>

                        {/* 2. Tipo (Falta, Sobra, Gato, etc.) */}
                        <td className="px-4 py-2.5 font-semibold text-slate-700">
                          <span className="inline-block px-2.5 py-0.5 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200/80 font-bold text-[11px]">
                            {r.tipo}
                          </span>
                        </td>

                        {tabela === "recall" && (
                          <td className="px-4 py-2.5 font-bold text-emerald-700 whitespace-nowrap">
                            {r.referencia || (r as any).Referencia || "—"}
                          </td>
                        )}

                        {/* 3. Data Abertura */}
                        <td className="px-4 py-2.5 font-medium text-slate-600 whitespace-nowrap">
                          {fmtBR(r.dtAbertura)}
                        </td>

                        {/* 5. CD */}
                        <td className="px-3 py-2.5 text-center">
                          <span className="inline-block px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-700 font-bold text-[11px] border border-slate-200/60">
                            {r.cd || "Geral"}
                          </span>
                        </td>

                        {/* 6. Tarefa Atual */}
                        <td className="px-4 py-2.5 font-medium text-slate-700">
                          {r.tarefa}
                        </td>

                        {/* 7. Duração em Dias Úteis */}
                        <td className="px-4 py-2.5 text-center">
                          <div className="inline-flex items-center justify-center gap-1.5 font-mono font-bold text-slate-800">
                            <span>{r.dias}d úteis</span>
                            <DuracaoPill dias={r.dias} />
                          </div>
                        </td>

                        {/* 8. Ações */}
                        <td className="px-4 py-2.5 text-center">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              if (r.id) setEditingId(String(r.id));
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-emerald-600 hover:text-white text-slate-700 font-semibold text-[11px] transition-all cursor-pointer"
                            title="Editar Chamado"
                          >
                            <Pencil className="w-3 h-3" />
                            <span>Editar</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Controles de Paginação */}
            {totalPages > 1 && (
              <div className="flex items-center justify-between pt-2 px-2 text-xs text-slate-500 font-medium">
                <span>
                  Exibindo <strong>{pageRows.length}</strong> de <strong>{filtered.length}</strong> chamados (Página {page} de {totalPages})
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={page === 1}
                    className="inline-flex items-center gap-1 px-3 py-1.5 border border-slate-200 rounded-lg bg-white hover:bg-slate-50 disabled:opacity-40 disabled:hover:bg-white cursor-pointer font-semibold"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" /> Anterior
                  </button>
                  <button
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    disabled={page === totalPages}
                    className="inline-flex items-center gap-1 px-3 py-1.5 border border-slate-200 rounded-lg bg-white hover:bg-slate-50 disabled:opacity-40 disabled:hover:bg-white cursor-pointer font-semibold"
                  >
                    Próxima <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

          </div>
        )}
      </section>

      {/* ========================================================================= */}
      {/* 3. MODAL DE PRÉ-LISTA DE CHAMADOS (DRILL-DOWN DOS GRÁFICOS)               */}
      {/* ========================================================================= */}
      {isDrillOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl max-h-[88vh] flex flex-col border border-slate-200 overflow-hidden"
          >
            {/* Topo do Modal */}
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/80 sticky top-0 z-10">
              <div className="flex items-center gap-2.5">
                <LayoutGrid className="w-5 h-5 text-emerald-600" />
                <h3 className="text-base font-bold text-slate-900">{drillTitle}</h3>
              </div>
              <button
                onClick={() => setIsDrillOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Busca interna do Modal */}
            <div className="p-4 bg-white border-b border-slate-100 flex items-center justify-between gap-4">
              <div className="relative flex-1 max-w-md">
                <input
                  type="text"
                  value={drillBusca}
                  onChange={(e) => setDrillBusca(e.target.value)}
                  placeholder="Filtrar pré-lista por chamado, loja, tarefa..."
                  className="w-full pl-9 pr-4 py-1.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-800 shadow-2xs focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 outline-none"
                />
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              </div>
              <span className="text-xs text-slate-500 font-semibold">
                {filteredDrillRows.length} chamados na lista
              </span>
            </div>

            {/* Tabela do Modal Pré-Lista com Rolagem Limpa */}
            {(() => {
              const showDtEmissaoInDrill = filteredDrillRows.some((r) => isSolicitacaoFinanceiroTarefa(r.tarefa)) || drillRows.some((r) => isSolicitacaoFinanceiroTarefa(r.tarefa));
              return (
            <div className="flex-1 overflow-y-auto overflow-x-auto px-4 sm:px-6 pb-6 pt-0">
              <table className="w-full text-left text-xs border-collapse min-w-[760px]">
                <thead className="sticky top-0 z-20 bg-slate-100 shadow-2xs">
                  <tr className="bg-slate-100">
                    <th className="sticky top-0 z-20 bg-slate-100 px-3 py-3 text-slate-700 font-bold uppercase tracking-wider text-[10px] border-b border-slate-200">Chamado</th>
                    <th className="sticky top-0 z-20 bg-slate-100 px-3 py-2 text-slate-700 font-bold uppercase tracking-wider text-[10px] border-b border-slate-200">Loja</th>
                    <th className="sticky top-0 z-20 bg-slate-100 px-3 py-2 text-center text-slate-700 font-bold uppercase tracking-wider text-[10px] border-b border-slate-200">Tipo Loja</th>
                    <th className="sticky top-0 z-20 bg-slate-100 px-3 py-2 text-slate-700 font-bold uppercase tracking-wider text-[10px] border-b border-slate-200">CD</th>
                    <th className="sticky top-0 z-20 bg-slate-100 px-3 py-2 text-slate-700 font-bold uppercase tracking-wider text-[10px] border-b border-slate-200">Dt Abertura</th>
                    {showDtEmissaoInDrill && (
                      <th className="sticky top-0 z-20 bg-slate-100 px-3 py-2 text-slate-700 font-bold uppercase tracking-wider text-[10px] border-b border-slate-200">Dt Emissão NF</th>
                    )}
                    <th className="sticky top-0 z-20 bg-slate-100 px-3 py-2 text-right text-slate-700 font-bold uppercase tracking-wider text-[10px] border-b border-slate-200">Dias Úteis</th>
                    <th className="sticky top-0 z-20 bg-slate-100 px-3 py-2 text-slate-700 font-bold uppercase tracking-wider text-[10px] border-b border-slate-200">Status</th>
                    <th className="sticky top-0 z-20 bg-slate-100 px-3 py-2 text-slate-700 font-bold uppercase tracking-wider text-[10px] border-b border-slate-200">Tarefa Atual</th>
                    <th className="sticky top-0 z-20 bg-slate-100 px-3 py-2 text-right text-slate-700 font-bold uppercase tracking-wider text-[10px] border-b border-slate-200">Valor</th>
                    <th className="sticky top-0 z-20 bg-slate-100 px-3 py-2 text-center text-slate-700 font-bold uppercase tracking-wider text-[10px] border-b border-slate-200">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {filteredDrillRows.length === 0 && (
                    <tr>
                      <td colSpan={showDtEmissaoInDrill ? 11 : 10} className="py-10 text-center text-slate-400">
                        Nenhum chamado encontrado para este filtro.
                      </td>
                    </tr>
                  )}

                  {filteredDrillRows.map((r, idx) => (
                    <tr key={`drill-${r.chamado}-${idx}`} className="hover:bg-slate-50 transition-colors">
                      <td className="px-3 py-2.5 font-bold text-slate-900">
                        {r.chamado}
                      </td>
                      <td className="px-3 py-2.5 font-medium text-slate-800">
                        {r.loja}
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          r.tipoLoja === "Franquia" ? "bg-cyan-50 text-cyan-700 border-cyan-200" : "bg-purple-50 text-purple-700 border-purple-200"
                        }`}>
                          {r.tipoLoja}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 font-semibold text-slate-600">
                        {r.cd || "—"}
                      </td>
                      <td className="px-3 py-2.5 text-slate-600 whitespace-nowrap">
                        {fmtBR(r.dtAbertura)}
                      </td>
                      {showDtEmissaoInDrill && (
                        <td className="px-3 py-2.5 text-slate-600 whitespace-nowrap">
                          {fmtBR(r.dtEmissao)}
                        </td>
                      )}
                      <td className="px-3 py-2.5 text-right font-mono font-bold text-slate-800">
                        {r.dias}d
                      </td>
                      <td className="px-3 py-2.5">
                        <StatusPill alerta={r.alerta} statusText={r.status} />
                      </td>
                      <td className="px-3 py-2.5 text-slate-700 font-medium">
                        {r.tarefa}
                      </td>
                      <td className="px-3 py-2.5 text-right font-bold text-emerald-700 font-mono whitespace-nowrap">
                        {formatarMoedaBR(r.valor, { showZero: true })}
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        <button
                          onClick={() => {
                            setIsDrillOpen(false);
                            if (r.id) setEditingId(String(r.id));
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs transition-colors cursor-pointer shadow-2xs"
                        >
                          <Pencil className="w-3 h-3" />
                          <span>Editar</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
              );
            })()}

            {/* Rodapé do Modal */}
            <div className="shrink-0 px-6 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-end">
              <button
                onClick={() => setIsDrillOpen(false)}
                className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-xl font-bold text-xs transition-colors cursor-pointer"
              >
                Fechar Pré-Lista
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 4. MODAL DE EDIÇÃO DE CHAMADO                                             */}
      {/* ========================================================================= */}
      {editingId && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div onClick={(e) => e.stopPropagation()} className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden border border-slate-200">
            <div className="shrink-0 flex items-center justify-between px-4 sm:px-6 py-3.5 border-b border-slate-200 bg-slate-50/80">
              <h2 className="text-base font-bold text-slate-900">Editar Chamado</h2>
              <button
                onClick={() => setEditingId(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
              <ErrorBoundary fallbackTitle="Erro ao carregar o formulário de edição">
                <ChamadoForm
                  mode="editar"
                  chamadoId={editingId}
                  compact
                  tabela={effectiveTabela}
                  onSaved={() => { handleAtualizar(); }}
                  onCancel={() => setEditingId(null)}
                  onDeleted={() => { setEditingId(null); handleAtualizar(); }}
                />
              </ErrorBoundary>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

// --- SUBCOMPONENTES DE STATUS E DURAÇÃO CONFORME DESIGN SYSTEM ---
function StatusPill({ alerta, statusText }: { alerta: "vencido" | "atencao" | "prazo"; statusText: string }) {
  if (alerta === "vencido") {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200/60">
        <span className="h-1.5 w-1.5 rounded-full bg-rose-500 shrink-0" />
        <span className="truncate max-w-[90px]">{statusText || "Vencido"}</span>
      </span>
    );
  }
  if (alerta === "atencao") {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200/60">
        <span className="h-1.5 w-1.5 rounded-full bg-amber-500 shrink-0" />
        <span className="truncate max-w-[90px]">{statusText || "Atenção"}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200/60">
      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 shrink-0" />
      <span className="truncate max-w-[90px]">{statusText || "No Prazo"}</span>
    </span>
  );
}

function DuracaoPill({ dias }: { dias: number }) {
  if (dias > SLA_LIMITE) {
    return <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-800">&gt; 60d (Atraso)</span>;
  }
  if (dias >= SLA_ATENCAO) {
    return <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800">45d a 60d</span>;
  }
  return <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">&lt; 45d</span>;
}


