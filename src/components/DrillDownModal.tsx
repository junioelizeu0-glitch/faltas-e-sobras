import React, { useEffect, useMemo, useState } from "react";
import {
  X,
  Download,
  Search,
  ChevronLeft,
  ChevronRight,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  FileText,
  Pencil,
} from "lucide-react";
import { getTarefaAtual, parseDataBR, formatarDataBR, parseValorNumeric, formatarMoedaBR } from "@/lib/data-processing";
import { exportToExcel } from "@/lib/excel-export";
import { getParceiroByLoja } from "@/lib/lojas.functions";
import ChamadoForm from "./ChamadoForm";
import ErrorBoundary from "./ErrorBoundary";

interface DrillDownModalProps {
  isOpen: boolean;
  onClose: () => void;
  data: any[];
  columns?: string[];
  title?: string;
  tabela?: "faltas" | "recall" | "gato";
  onSaved?: () => void;
}

function resolveParceiro(row: any): string {
  const explicit = row?.["Cód. Parceiro"] ?? row?.parceiro ?? row?.Parceiro;
  if (explicit !== undefined && explicit !== null && String(explicit).trim() !== "") {
    return String(explicit).trim();
  }
  const loja = row?.Loja ?? row?.loja;
  return loja ? String(getParceiroByLoja(loja) || "").trim() : "";
}

function isParceiroCol(col: string) {
  const k = col.trim().toLowerCase();
  return k === "cód. parceiro" || k === "cod. parceiro" || k === "parceiro";
}

export default function DrillDownModal({
  isOpen,
  onClose,
  data,
  columns,
  title,
  tabela,
  onSaved,
}: DrillDownModalProps) {
  const [searchTerm, setSearchTerm] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [sortColumn, setSortColumn] = useState<string | null>(null);
  const [sortDirection, setSortDirection] = useState<"asc" | "desc" | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTabela, setEditingTabela] = useState<"faltas" | "recall" | "gato">(tabela || "faltas");
  const itemsPerPage = 100;

  useEffect(() => {
    if (!isOpen) {
      setEditingId(null);
      setSearchTerm("");
      setCurrentPage(1);
    }
  }, [isOpen]);

  const activeColumns = useMemo(() => {
    const base = columns
      ? [...columns]
      : [
          "Chamado",
          "Loja",
          "Cód. Parceiro",
          "CD",
          "Tipo",
          "Transportadora",
          "Conferente",
          "Status",
          "Valor",
          "Dt Abertura",
          "Dt Finalização",
          "SLA",
        ];
    if (!base.some((c) => isParceiroCol(c))) {
      const lojaIdx = base.findIndex((c) => c.trim().toLowerCase() === "loja");
      if (lojaIdx >= 0) {
        base.splice(lojaIdx + 1, 0, "Cód. Parceiro");
      } else {
        const chamIdx = base.findIndex((c) => c.trim().toLowerCase() === "chamado");
        base.splice(chamIdx >= 0 ? chamIdx + 1 : 0, 0, "Cód. Parceiro");
      }
    }
    return base;
  }, [columns]);

  if (!isOpen) return null;

  const openEditRow = (row: any) => {
    const rawId =
      row?.id ||
      row?.Chamado ||
      row?.["Chamados"] ||
      row?.["Nº Chamado"] ||
      row?.chamadoId ||
      "";
    const idStr = String(rawId).trim();
    if (!idStr) return;
    const mod = row?.modulo || row?.tabela || tabela || "faltas";
    const resolvedTabela: "faltas" | "recall" | "gato" =
      mod === "recall" ? "recall" : mod === "gato" ? "gato" : "faltas";
    setEditingTabela(resolvedTabela);
    setEditingId(idStr);
  };

  let filtered = (data || []).filter((item: any) =>
    Object.values(item).some((val) =>
      String(val).toLowerCase().includes(searchTerm.toLowerCase()),
    ) || resolveParceiro(item).toLowerCase().includes(searchTerm.toLowerCase()),
  );

  if (sortColumn && sortDirection) {
    filtered.sort((a: any, b: any) => {
      const getVal = (row: any, col: string) => {
        if (isParceiroCol(col)) return resolveParceiro(row);
        if (col === "Chamado") {
          return (
            row["Chamados"] ||
            row["Chamado"] ||
            row["Chave"] ||
            row["Número"] ||
            row["Nº"] ||
            row["N° Chamado"] ||
            row["Nº Chamado"] ||
            row["chamadoId"] ||
            ""
          );
        }
        if (col === "Status") return row["Status Chamado"] || row["status"] || "";
        if (col === "Valor") return parseValorNumeric(row[" Valor "] || row["valor"] || row["Valor"] || row.valor);
        if (col === "SLA") return row["SLA por chamado (60dias)"] || row["sla"] || "";
        if (col === "Tarefa Atual") {
          return getTarefaAtual(row);
        }
        if (col === "NF" || col === "Numero da NF") return row["Nº Nfe"] || row["NF"] || row["nfe"] || "";
        if (col === "Dt Emissão NF") {
          const parsed = parseDataBR(row["Dt Emissão"] || row.dt_emissao);
          return parsed ? parsed.getTime() : 0;
        }
        if (col.startsWith("Dt ") || col.includes("Dt ") || col.includes("Data")) {
          const parsed = parseDataBR(row[col]);
          return parsed ? parsed.getTime() : 0;
        }
        const exactKey = Object.keys(row).find(
          (k) => k.trim().toLowerCase() === col.trim().toLowerCase(),
        );
        return exactKey ? row[exactKey] : row[col] || "";
      };

      const valA = getVal(a, sortColumn);
      const valB = getVal(b, sortColumn);

      if (typeof valA === "string" && typeof valB === "string") {
        return sortDirection === "asc" ? valA.localeCompare(valB) : valB.localeCompare(valA);
      }
      if (typeof valA === "number" && typeof valB === "number") {
        return sortDirection === "asc" ? valA - valB : valB - valA;
      }
      return 0;
    });
  }

  const handleSort = (col: string) => {
    if (sortColumn === col) {
      if (sortDirection === "asc") setSortDirection("desc");
      else if (sortDirection === "desc") {
        setSortColumn(null);
        setSortDirection(null);
      }
    } else {
      setSortColumn(col);
      setSortDirection("asc");
    }
  };

  const totalPages = Math.ceil(filtered.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const currentData = filtered.slice(startIndex, startIndex + itemsPerPage);

  const exportCSV = () => {
    if (!filtered.length) return;
    const rows = filtered.map((row: any) => {
      const out: Record<string, any> = {};
      activeColumns.forEach((col: string) => {
        let val: any = "";
        if (isParceiroCol(col)) {
          val = resolveParceiro(row);
        } else if (col === "Chamado") {
          val =
            row["Chamados"] || row["Chamado"] || row["Chave"] || row["Número"] ||
            row["Nº"] || row["N° Chamado"] || row["Nº Chamado"] || row["chamadoId"] || "";
          if (val && !isNaN(Number(val))) val = Math.trunc(Number(val)).toString();
        } else if (col === "Status") {
          val = row["Status Chamado"] || row["status"] || "";
        } else if (col === "Valor") {
          val = parseValorNumeric(row[" Valor "] || row["valor"] || row["Valor"] || row.valor);
        } else if (col === "SLA") {
          val = row["SLA por chamado (60dias)"] || row["sla"] || "";
        } else if (col === "Tarefa Atual") {
          val = getTarefaAtual(row) || "";
        } else if (col === "NF" || col === "Numero da NF") {
          val = row["Nº Nfe"] || row["NF"] || row["nfe"] || "";
        } else if (col === "Dt Emissão NF") {
          val = formatarDataBR(row["Dt Emissão"] || row.dt_emissao);
        } else if (col.startsWith("Dt ") || col.includes("Dt ") || col.includes("Data")) {
          const cellVal = row[col] ?? row[Object.keys(row).find(
            (k) => k.trim().toLowerCase() === col.trim().toLowerCase()) || ""];
          val = formatarDataBR(cellVal);
        } else {
          const exactKey = Object.keys(row).find(
            (k) => k.trim().toLowerCase() === col.trim().toLowerCase());
          val = exactKey ? row[exactKey] : (row[col] ?? "");
        }
        out[col] = val;
      });
      return out;
    });
    exportToExcel(rows, {
      filename: `detalhamento_chamados_${new Date().toISOString().slice(0, 10)}.xlsx`,
      sheetName: "Chamados",
      columns: activeColumns.map((c) => ({ key: c, header: c })),
    });
  };

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchTerm(e.target.value);
    setCurrentPage(1);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-2 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-[98vw] sm:max-w-6xl max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200 border border-slate-200">
        <div className="shrink-0 flex justify-between items-start p-4 sm:p-5 border-b border-slate-200 bg-white">
          <div>
            <div className="text-[10px] font-bold text-slate-400 mb-1 flex items-center gap-1 uppercase tracking-wider">
              <span>Dashboard</span>
              <span className="text-slate-300">/</span>
              <span className="text-emerald-700">
                {title?.replace("Detalhamento de Chamados - ", "")?.replace("Detalhamento de Chamados ", "") ||
                  "Indicador"}
              </span>
              <span className="text-slate-300">/</span>
              <span className="text-slate-600">Detalhamento</span>
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-800">
              {title || "Detalhamento de Chamados"}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 sm:p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="shrink-0 p-3 sm:p-4 border-b border-slate-100 flex flex-wrap gap-2.5 sm:gap-4 items-center justify-between bg-slate-50">
          <div className="relative w-full sm:flex-1 sm:max-w-md">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Pesquisar..."
              value={searchTerm}
              onChange={handleSearchChange}
              className="w-full pl-9 pr-4 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 focus:outline-none bg-white font-medium"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto justify-between sm:justify-end">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200/70 px-3 py-1.5 rounded-xl">
              <Pencil className="w-3.5 h-3.5 text-emerald-700" />
              Duplo clique no chamado para editar
            </span>
            <button
              onClick={exportCSV}
              className="flex items-center justify-center gap-2 bg-emerald-700 hover:bg-emerald-800 text-white px-4 py-2 rounded-xl text-sm font-semibold transition-colors cursor-pointer shadow-xs"
            >
              <Download className="w-4 h-4" /> Exportar Excel
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-x-auto overflow-y-auto bg-white px-2 sm:px-4">
          <table className="w-full text-left text-sm whitespace-nowrap relative border-collapse">
            <thead className="bg-slate-100 text-slate-600 sticky top-0 z-20 shadow-xs after:content-[''] after:absolute after:bottom-0 after:left-0 after:right-0 after:border-b after:border-slate-200">
              <tr>
                {activeColumns.map((col: string, idx: number) => (
                  <th
                    key={col}
                    onClick={() => handleSort(col)}
                    className={`p-3 font-semibold cursor-pointer hover:bg-slate-200 transition-colors select-none group ${idx === 0 ? "rounded-tl-lg" : ""
                      } ${idx === activeColumns.length - 1 ? "rounded-tr-lg" : ""}`}
                  >
                    <div className="flex items-center gap-1">
                      {col}
                      {sortColumn === col ? (
                        sortDirection === "asc" ? (
                          <ArrowUp className="w-3 h-3 text-blue-600" />
                        ) : (
                          <ArrowDown className="w-3 h-3 text-blue-600" />
                        )
                      ) : (
                        <ArrowUpDown className="w-3 h-3 text-slate-400 opacity-0 group-hover:opacity-100" />
                      )}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {currentData.map((row: any, i: number) => (
                <tr
                  key={row?.id || i}
                  onDoubleClick={() => openEditRow(row)}
                  title="Duplo clique para editar este chamado"
                  className="hover:bg-emerald-50/40 transition-colors cursor-pointer select-none"
                >
                  {activeColumns.map((col: string) => {
                    let val = "";
                    if (isParceiroCol(col)) {
                      val = resolveParceiro(row);
                      return (
                        <td key={col} className="p-3 whitespace-nowrap">
                          {val ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-mono font-bold bg-emerald-50 text-emerald-700 border border-emerald-200/60">
                              {val}
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                      );
                    }
                    if (col === "Chamado") {
                      val =
                        row["Chamados"] ||
                        row["Chamado"] ||
                        row["Chave"] ||
                        row["Número"] ||
                        row["Nº"] ||
                        row["N° Chamado"] ||
                        row["Nº Chamado"] ||
                        row["chamadoId"] ||
                        "";
                      if (!val) {
                        const k = Object.keys(row).find(
                          (key) =>
                            key.trim().toLowerCase() === "chamado" ||
                            key.trim().toLowerCase() === "chamados" ||
                            key.trim().toLowerCase() === "nº" ||
                            key.trim().toLowerCase() === "n° chamado" ||
                            key.trim().toLowerCase() === "nº chamado" ||
                            key.trim().toLowerCase() === "chamadoid",
                        );
                        if (k) val = row[k];
                      }
                      if (val && !isNaN(Number(val))) {
                        val = Math.trunc(Number(val)).toString();
                      }
                      if (!val) val = "Sem informação";
                      return (
                        <td key={col} className="p-3 text-slate-700 font-medium">
                          {val}
                        </td>
                      );
                    }
                    if (col === "Status") {
                      const statusVal = row["Status Chamado"] || row["status"] || "Sem informação";
                      return (
                        <td key={col} className="p-3">
                          <span
                            className={`px-2.5 py-1 rounded-md text-[10px] font-bold uppercase ${statusVal === "Aprovado"
                                ? "bg-emerald-100 text-emerald-700"
                                : statusVal === "Recusado"
                                  ? "bg-rose-100 text-rose-700"
                                  : "bg-amber-100 text-amber-700"
                              }`}
                          >
                            {statusVal}
                          </span>
                        </td>
                      );
                    }
                    if (col === "Valor") {
                      val = formatarMoedaBR(row[" Valor "] || row["valor"] || row["Valor"] || row.valor, { showZero: true });
                      return (
                        <td key={col} className="p-3 text-emerald-700 font-bold font-mono">
                          {val}
                        </td>
                      );
                    }
                    if (col === "Tarefa Atual") {
                      val = getTarefaAtual(row) || "Sem informação";
                      return (
                        <td key={col} className="p-3 text-slate-600 truncate max-w-[200px]" title={val}>
                          {val}
                        </td>
                      );
                    }
                    if (col === "Dt Emissão NF") {
                      val = formatarDataBR(row["Dt Emissão"] || row.dt_emissao);
                      return (
                        <td key={col} className="p-3 text-slate-500">
                          {val}
                        </td>
                      );
                    }
                    if (col.startsWith("Dt ") || col.includes("Dt ") || col.includes("Data")) {
                      const cellVal =
                        row[col] !== undefined
                          ? row[col]
                          : row[
                          Object.keys(row).find(
                            (k) => k.trim().toLowerCase() === col.trim().toLowerCase(),
                          ) || ""
                          ];
                      val = formatarDataBR(cellVal);
                      return (
                        <td key={col} className="p-3 text-slate-500">
                          {val}
                        </td>
                      );
                    }
                    if (col === "SLA") {
                      val = row["SLA por chamado (60dias)"] || row["sla"] || "Sem informação";
                      return (
                        <td key={col} className="p-3 text-slate-600">
                          {val}
                        </td>
                      );
                    }
                    if (col === "NF" || col === "Numero da NF") {
                      val = row["Nº Nfe"] || row["NF"] || row["nfe"] || "Sem informação";
                      return (
                        <td key={col} className="p-3 text-slate-600">
                          {val}
                        </td>
                      );
                    }
                    if (col === "Referência" || col === "referencia" || col === "SKU") {
                      const rawRef = row["referencia"] || row["Referencia"] || row["sku"] || row["SKU"] || "";
                      const isVazio = !rawRef || ["-", "—", "–", "n/a", "sem referencia"].includes(String(rawRef).trim().toLowerCase());
                      return (
                        <td key={col} className="p-3">
                          {isVazio ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200/60">
                              Sem SKU
                            </span>
                          ) : (
                            <span className="font-semibold text-slate-800">
                              {rawRef}
                            </span>
                          )}
                        </td>
                      );
                    }

                    const exactKey = Object.keys(row).find(
                      (k) => k.trim().toLowerCase() === col.trim().toLowerCase(),
                    );
                    val = exactKey ? row[exactKey] : row[col];
                    const bankCols = new Set([
                      'razão social',
                      'cnpj',
                      'banco',
                      'agência',
                      'dig agência',
                      'conta',
                      'dig conta',
                    ]);
                    if (val === undefined || val === null || String(val).trim() === '') {
                      val = bankCols.has(col.trim().toLowerCase()) ? '' : 'Sem informação';
                    }
                    const isBank = bankCols.has(col.trim().toLowerCase());
                    return (
                      <td
                        key={col}
                        className={`p-3 text-slate-600 ${isBank ? 'whitespace-normal! min-w-[120px] max-w-[220px] leading-snug' : 'truncate max-w-[150px]'}`}
                        title={isBank ? String(val || '') : undefined}
                      >
                        {val}
                      </td>
                    );
                  })}
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={activeColumns.length} className="p-8 text-center text-slate-400">
                    Nenhum registro encontrado.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {filtered.length > 0 && (
          <div className="shrink-0 border-t border-slate-200 bg-white p-4 flex items-center justify-between text-sm">
            <span className="text-slate-500">
              Mostrando de <span className="font-semibold text-slate-700">{startIndex + 1}</span> a{" "}
              <span className="font-semibold text-slate-700">
                {Math.min(startIndex + itemsPerPage, filtered.length)}
              </span>{" "}
              de <span className="font-semibold text-slate-700">{filtered.length}</span> registros
            </span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setCurrentPage((prev) => Math.max(prev - 1, 1))}
                disabled={currentPage === 1}
                className="p-1 rounded bg-slate-100 hover:bg-slate-200 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                title="Página Anterior"
              >
                <ChevronLeft className="w-5 h-5 text-slate-600" />
              </button>
              <span className="text-slate-600 font-medium px-2">
                Página {currentPage} de {totalPages}
              </span>
              <button
                onClick={() => setCurrentPage((prev) => Math.min(prev + 1, totalPages))}
                disabled={currentPage === totalPages}
                className="p-1 rounded bg-slate-100 hover:bg-slate-200 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                title="Próxima Página"
              >
                <ChevronRight className="w-5 h-5 text-slate-600" />
              </button>
            </div>
          </div>
        )}
      </div>

      {editingId && (
        <div className="fixed inset-0 z-[60] bg-black/50 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4" onClick={() => setEditingId(null)}>
          <div onClick={(e) => e.stopPropagation()} className="bg-white rounded-2xl shadow-2xl w-full max-w-[98vw] sm:max-w-5xl max-h-[94vh] h-full sm:h-[92vh] flex flex-col overflow-hidden border border-slate-200">
            <div className="flex items-center justify-between px-4 sm:px-6 py-3 border-b border-slate-200 bg-slate-50/80 shrink-0">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-emerald-700" />
                <h2 className="text-base font-bold text-slate-800">Editar Chamado</h2>
              </div>
              <button onClick={() => setEditingId(null)} className="text-slate-400 hover:text-slate-700 p-1.5 hover:bg-slate-200/60 rounded-xl transition-colors cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
              <ErrorBoundary fallbackTitle="Erro ao carregar o formulário de edição">
                <ChamadoForm
                  mode="editar"
                  chamadoId={editingId}
                  compact
                  tabela={editingTabela}
                  onSaved={() => { onSaved?.(); }}
                  onCancel={() => setEditingId(null)}
                  onDeleted={() => { setEditingId(null); onSaved?.(); }}
                />
              </ErrorBoundary>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
