 




import React, { useState, useRef, useMemo, useEffect } from 'react';
import {
  LineChart, Line, BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, ComposedChart, AreaChart, Area, LabelList
} from 'recharts';
import {
  Filter, Brain, Calendar, MapPin, Truck, Users, Activity, FileText, 
  AlertTriangle, Clock, CheckCircle2, XCircle, DollarSign, DownloadCloud, 
  ChevronDown, LayoutDashboard, Settings, History, Store, UserCheck, UserX, Target, AlertCircle, Banknote, ListTodo, PackageX, Search, Loader2, RefreshCcw, MoreVertical, Download, FileSpreadsheet,
  Plus, BarChart2, LayoutGrid, Menu, ChevronLeft, ChevronRight, Package, Tag
} from 'lucide-react';
import { useDashboardData, isValidField, getTarefaAtual, isSemRetorno, resolveChamadoMetricsFlags, extractFornecedoresFromItem, normalizeCodigoSeparador, parseDataBR, getBusinessDays, isMotivoErroConferente, parseValorNumeric, isValidRef, normalizeMotivoText, isSolicitacaoFinanceiroTarefa } from '@/lib/data-processing';
import NovoChamadoForm from '@/components/NovoChamadoForm';
import ChamadoForm from '@/components/ChamadoForm';
import PainelAbertos from '@/components/PainelAbertos';
import DashboardGerencial from '@/components/DashboardGerencial';
import ConsultaChamados from '@/components/ConsultaChamados';
import RelatorioRecall from '@/components/RelatorioRecall';
import CadastroProdutos from '@/components/CadastroProdutos';
import CadastroTarefas from '@/components/CadastroTarefas';
import CadastroEtapas from '@/components/CadastroEtapas';
import CadastroSimples from '@/components/CadastroSimples';
import CadastroLojas from '@/components/CadastroLojas';
import CadastroCDs from '@/components/CadastroCDs';
import AuditLogViewer from '@/components/AuditLogViewer';
import AIliana from '@/components/AIliana';
import {
  listTransportadoras, upsertTransportadora, deleteTransportadora,
  listConferentes, upsertConferente, deleteConferente,
  listMotivos, upsertMotivo, deleteMotivo,
  listCDs,
} from '@/lib/cadastros.functions';
import { listLojas, getParceiroByLoja } from '@/lib/lojas.functions';
import { useServerFn } from '@tanstack/react-start';
import { useQuery } from '@tanstack/react-query';

import DrillDownModal from '@/components/DrillDownModal';
import AppShell from '@/components/AppShell';
import ErrorBoundary from '@/components/ErrorBoundary';
import { toPng } from 'html-to-image';
import { exportToExcel } from '@/lib/excel-export';

function RecallContainer({ selectedSubmenu, setSelectedSubmenu, rawData, refetch }: { selectedSubmenu: string; setSelectedSubmenu: (val: string | null) => void; rawData: any[]; refetch: () => void }) {
  if (selectedSubmenu === "recall_novo") {
    return <NovoChamadoForm rawData={rawData} onCreated={() => refetch()} onClose={() => setSelectedSubmenu(null)} tabela="recall" />;
  }

  if (selectedSubmenu === "recall_consulta") {
    return <ConsultaChamados rawData={rawData} onChanged={() => refetch()} tabela="recall" />;
  }

  return null;
}

function GatoContainer({ selectedSubmenu, setSelectedSubmenu, rawData, refetch }: { selectedSubmenu: string; setSelectedSubmenu: (val: string | null) => void; rawData: any[]; refetch: () => void }) {
  if (selectedSubmenu === "gato_novo") {
    return <NovoChamadoForm rawData={rawData} onCreated={() => refetch()} onClose={() => setSelectedSubmenu(null)} tabela="gato" />;
  }

  if (selectedSubmenu === "gato_consulta") {
    return <ConsultaChamados rawData={rawData} onChanged={() => refetch()} tabela="gato" />;
  }

  return null;
}


// --- MOCK DATA ---
const evolucaoMensal = [
  { name: 'Jan', abertos: 420, aprovados: 180, recusados: 200, pendentes: 40, valAberto: 70000, valAprovado: 35000, valPago: 30000, valPendente: 5000, valRecusado: 25000, valPendenteAnalise: 10000 },
  { name: 'Fev', abertos: 450, aprovados: 200, recusados: 210, pendentes: 40, valAberto: 80000, valAprovado: 42000, valPago: 38000, valPendente: 4000, valRecusado: 28000, valPendenteAnalise: 10000 },
  { name: 'Mar', abertos: 380, aprovados: 160, recusados: 190, pendentes: 30, valAberto: 60000, valAprovado: 31000, valPago: 29000, valPendente: 2000, valRecusado: 20000, valPendenteAnalise: 9000 },
  { name: 'Abr', abertos: 520, aprovados: 240, recusados: 220, pendentes: 60, valAberto: 90000, valAprovado: 48000, valPago: 40000, valPendente: 8000, valRecusado: 30000, valPendenteAnalise: 12000 },
  { name: 'Mai', abertos: 610, aprovados: 280, recusados: 250, pendentes: 80, valAberto: 105000, valAprovado: 55000, valPago: 42000, valPendente: 13000, valRecusado: 35000, valPendenteAnalise: 15000 },
  { name: 'Jun', abertos: 580, aprovados: 260, recusados: 230, pendentes: 90, valAberto: 95000, valAprovado: 51000, valPago: 30000, valPendente: 21000, valRecusado: 32000, valPendenteAnalise: 12000 },
];

const backlogEtapas = [
  { name: 'Ag. Monitoramento', qtd: 45 },
  { name: 'Ag. NF Espelho', qtd: 28 },
  { name: 'Validação Fiscal', qtd: 15 },
  { name: 'Ag. NF Definitiva', qtd: 32 },
  { name: 'Importação Fiscal', qtd: 12 },
  { name: 'Pendente Financeiro', qtd: 85 },
];

const origemPagamentosData = [
  { name: 'Março', jan: 10000, fev: 5000, mar: 14000 },
  { name: 'Abril', jan: 2000, fev: 8000, mar: 12000, abr: 18000 },
  { name: 'Maio', fev: 1000, mar: 5000, abr: 15000, mai: 21000 },
  { name: 'Junho', mar: 2000, abr: 6000, mai: 10000, jun: 12000 },
];

const agingData = [
  { name: '0 a 30 dias', qtd: 145 },
  { name: '31 a 60 dias', qtd: 85 },
  { name: '61 a 90 dias', qtd: 42 },
  { name: '91 a 180 dias', qtd: 18 },
  { name: '> 180 dias', qtd: 7 },
];

const slaData = [
  { name: 'No Prazo', value: 78, color: '#16a34a' },
  { name: 'Em Risco', value: 12, color: '#d97706' },
  { name: 'Atrasado', value: 10, color: '#dc2626' },
];

const topTranspData = [
  { name: 'Metta Brasil', ocorrencias: 145, recusados: 85, aprovados: 60, taxaRecusa: 58 },
  { name: 'Ampla SLJ', ocorrencias: 120, recusados: 50, aprovados: 70, taxaRecusa: 41 },
  { name: 'Expresso Rio', ocorrencias: 95, recusados: 65, aprovados: 30, taxaRecusa: 68 },
  { name: 'Movvi', ocorrencias: 88, recusados: 40, aprovados: 48, taxaRecusa: 45 },
  { name: 'Rapido Pan.', ocorrencias: 62, recusados: 22, aprovados: 40, taxaRecusa: 35 },
];

const topConferentesData = [
  { name: 'Maria Hora', analisados: 450, aprovados: 210, recusados: 240, score: 96 },
  { name: 'Melyssa', analisados: 410, aprovados: 190, recusados: 220, score: 92 },
  { name: 'Yendielly', analisados: 380, aprovados: 160, recusados: 220, score: 88 },
  { name: 'Alexandra', analisados: 320, aprovados: 180, recusados: 140, score: 85 },
  { name: 'Ester Cout.', analisados: 290, aprovados: 120, recusados: 170, score: 81 },
];

const lojasData = [
  { name: 'Loja Paulista', chamados: 112, valAprovado: 12500, valPago: 10000 },
  { name: 'Loja Morumbi', chamados: 98, valAprovado: 9800, valPago: 8000 },
  { name: 'Loja Ibirapuera', chamados: 85, valAprovado: 8500, valPago: 6000 },
  { name: 'Loja Berrini', chamados: 74, valAprovado: 7200, valPago: 7200 },
  { name: 'Loja Tatuapé', chamados: 65, valAprovado: 5400, valPago: 4000 },
];

const cdsData = [
  { name: 'CD ES', valAprovado: 45000, valPago: 32000, pendente: 13000 },
  { name: 'CD PB', valAprovado: 22000, valPago: 18000, pendente: 4000 },
  { name: 'CD MG', valAprovado: 18000, valPago: 15000, pendente: 3000 },
  { name: 'CD SP', valAprovado: 15000, valPago: 12000, pendente: 3000 },
  { name: 'CD RJ', valAprovado: 9000,  valPago: 5000,  pendente: 4000 },
];

// --- COMPONENTS BASE ---
const formatCurrency = (val: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(val);
const formatCurrencyCompact = (val: number) => {
  const absVal = Math.abs(val);
  if (absVal >= 1000000) return `R$ ${(val / 1000000).toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 2 })} mi`;
  if (absVal >= 1000) return `R$ ${(val / 1000).toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 2 })} mil`;
  return formatCurrency(val);
};

const formatNum = (val: number) => new Intl.NumberFormat('pt-BR').format(val);

const getDynamicCeiling = (data: any[], key: string, fallback: number = 10) => {
  if (!data || !data.length) return fallback;
  const values = data
    .map(item => Number(item[key]))
    .filter(val => Number.isFinite(val));
  if (!values.length) return fallback;
  const maxVal = Math.max(...values);
  return Math.ceil(maxVal * 1.2) || fallback;
};

const getDynamicCeilingMulti = (data: any[], keys: string[], fallback: number = 10) => {
  if (!data || !data.length) return fallback;
  const values: number[] = [];
  data.forEach(item => {
    keys.forEach(k => {
      const val = Number(item[k]);
      if (Number.isFinite(val)) {
        values.push(val);
      }
    });
  });
  if (!values.length) return fallback;
  const maxVal = Math.max(...values);
  return Math.ceil(maxVal * 1.2) || fallback;
};

const getDynamicCeilingStacked = (data: any[], keys: string[], fallback: number = 10) => {
  if (!data || !data.length) return fallback;
  const values = data.map(item => {
    let sum = 0;
    keys.forEach(k => {
      const val = Number(item[k]);
      if (Number.isFinite(val)) {
        sum += val;
      }
    });
    return sum;
  });
  const maxVal = Math.max(...values);
  return Math.ceil(maxVal * 1.2) || fallback;
};

const KpiCard = ({ title, value, subtitle, icon: Icon, colorClass = "blue", onClick, disableTruncate }: any) => {
  const colorMap: Record<string, string> = {
    blue: "text-blue-600 bg-blue-50 border-blue-100",
    emerald: "text-emerald-600 bg-emerald-50 border-emerald-100",
    rose: "text-rose-600 bg-rose-50 border-rose-100",
    amber: "text-amber-600 bg-amber-50 border-amber-100",
    slate: "text-slate-600 bg-slate-50 border-slate-200",
    indigo: "text-indigo-600 bg-indigo-50 border-indigo-100",
  };

  const valSizeClass = String(value).length > 6 ? 'text-base sm:text-lg' : 'text-lg sm:text-xl';

  return (
    <div onClick={onClick} className={`bg-white p-3 sm:p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col justify-between transition-all h-full min-h-[120px] w-full overflow-visible relative ${onClick ? 'cursor-pointer hover:border-blue-300 hover:shadow-md' : ''}`} title={`${title} - ${subtitle} (${value})`}>
      <div className="flex justify-between items-start mb-2 gap-2 w-full min-w-0">
        <h3 className="text-[10px] sm:text-xs uppercase font-semibold text-slate-500 tracking-wide leading-tight break-words flex-1 min-w-0 pr-1">{title}</h3>
        {Icon && (
          <div className={`w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center rounded-lg flex-shrink-0 ${colorMap[colorClass] || colorMap.blue}`}>
            <Icon className="w-4 h-4 sm:w-5 sm:h-5 flex-shrink-0" />
          </div>
        )}
      </div>
      <div className="min-w-0 w-full mt-auto">
        <div className={`${valSizeClass} font-bold text-slate-800 leading-tight break-words`}>{value}</div>
        <div className="text-[10px] sm:text-xs text-slate-400 font-medium mt-1 leading-snug break-words">{subtitle}</div>
      </div>
    </div>
  );
};

const ChartCard = ({ title, children, span = 1, desc, onClick, onDownloadExcel }: any) => {
  const cardRef = useRef<HTMLDivElement>(null);

  const generateImageFromNode = async (originalNode: HTMLDivElement, filename: string) => {
    // 1. Criar cópia temporária
    const clone = originalNode.cloneNode(true) as HTMLDivElement;
    
    // Anexar no DOM oculto
    const container = document.createElement('div');
    container.style.position = 'absolute';
    container.style.top = '-9999px';
    container.style.left = '-9999px';
    // Garantir que não afeta o layout da página
    container.style.width = `${originalNode.offsetWidth}px`;
    container.style.height = `${originalNode.offsetHeight}px`;
    document.body.appendChild(container);
    container.appendChild(clone);
    
    // 2. Converter cores para rgb (resolvendo problemas com oklch)
    const origEls = [originalNode, ...Array.from(originalNode.querySelectorAll('*'))] as HTMLElement[];
    const cloneEls = [clone, ...Array.from(clone.querySelectorAll('*'))] as HTMLElement[];
    
    for (let i = 0; i < origEls.length; i++) {
        const o = origEls[i];
        const c = cloneEls[i];
        const computed = window.getComputedStyle(o);
        
        // Ocultar elementos com data-html2canvas-ignore (ex: menus dropdown)
        if (o.hasAttribute('data-html2canvas-ignore')) {
            c.style.display = 'none';
        }
        
        // Atribuir inline styles para converter variaveis e oklch para rgb real resolvido no browser
        c.style.color = computed.color;
        c.style.backgroundColor = computed.backgroundColor;
        c.style.borderColor = computed.borderColor;
        c.style.fill = computed.fill;
        c.style.stroke = computed.stroke;
    }
    
    try {
       
      const dataUrl = await toPng(clone, { 
          cacheBust: true, 
          backgroundColor: '#f8fafc', 
          pixelRatio: 2,
          style: { transform: 'scale(1)', transformOrigin: 'top left' }
      });
      const link = document.createElement('a');
      link.download = filename;
      link.href = dataUrl;
      link.click();
    } catch (err) {
      console.error("Erro na exportação", err);
    } finally {
      // 3. Remover cópia temporária
      document.body.removeChild(container);
    }
  };

  const handleExport = async (e: any) => {
    e.stopPropagation();
    if (onDownloadExcel) {
      onDownloadExcel();
      return;
    }
    if (!cardRef.current) return;
    await generateImageFromNode(cardRef.current, `grafico-${title.replace(/[^a-z0-9]/gi, '-').toLowerCase()}.png`);
  };

  return (
    <div ref={cardRef} className={`bg-white p-5 md:p-6 rounded-xl border border-slate-200 shadow-sm flex flex-col ${onClick ? 'cursor-pointer hover:border-blue-300 hover:shadow-md transition-all' : ''} ${span === 1 ? 'col-span-1' : span === 2 ? 'col-span-1 lg:col-span-2' : span === 3 ? 'col-span-1 lg:col-span-3' : ''}`}>
      <div className="mb-5 flex justify-between items-start relative">
        <div onClick={onClick}>
          <h3 className="text-[15px] font-semibold text-slate-800">{title}</h3>
          {desc && <p className="text-[13px] text-slate-500 mt-1">{desc}</p>}
        </div>
        <div className="relative">
          {onDownloadExcel ? (
            <button
              data-html2canvas-ignore
              onClick={handleExport}
              title="Baixar Planilha Excel (.xlsx)"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200/80 text-xs font-semibold transition-all shadow-xs cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              <span>Baixar Planilha (.xlsx)</span>
            </button>
          ) : (
            <button data-html2canvas-ignore onClick={handleExport} title="Baixar Gráfico (PNG)" className="p-1.5 rounded-md hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition-colors">
              <Download className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
      <div onClick={onClick} className="w-full min-h-[320px] relative">
        {children}
      </div>
    </div>
  );
};

const AgingTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
     let desc = "";
     if(label === '0-10 dias') desc = "Chamados abertos há até 10 dias.";
     else if(label === '11-20 dias') desc = "Chamados abertos entre 11 e 20 dias.";
     else if(label === '21-30 dias') desc = "Chamados abertos entre 21 e 30 dias.";
     else desc = "Chamados críticos com mais de 30 dias em aberto.";

     return (
        <div className="bg-white border border-slate-200 p-3 rounded-lg shadow-xl text-xs">
          <p className="font-bold text-slate-800 mb-1">{label}</p>
          <p className="text-amber-600 mb-2 font-medium">{desc}</p>
          <p className="text-slate-600">Qtd Chamados: <span className="font-bold text-slate-900">{payload[0].value}</span></p>
        </div>
     );
  }
  return null;
};

const CustomSlaGreenLabel = (props: any) => {
  const { x, y, width, height, value, payload, rowData: explicitRow } = props;
  const rowData = explicitRow || payload || {};
  const noPrazo = Number(value ?? rowData['No Prazo'] ?? 0);
  const foraPrazo = Number(rowData['Fora do Prazo'] ?? 0);
  const total = Number(rowData['Total'] ?? (noPrazo + foraPrazo));

  if (noPrazo <= 0 || total <= 0 || width == null || width < 12) return null;

  const pct = Math.round((noPrazo / total) * 100);

  let text = `${noPrazo} (${pct}%)`;
  if (width < 46 && width >= 28) {
    text = `${pct}%`;
  } else if (width < 28) {
    text = `${noPrazo}`;
  }

  return (
    <text
      x={x + width / 2}
      y={y + height / 2 + 4}
      fill="#ffffff"
      textAnchor="middle"
      fontSize={width < 60 ? 10 : 11}
      fontWeight="bold"
      className="select-none pointer-events-none"
    >
      {text}
    </text>
  );
};

const CustomSlaRedLabel = (props: any) => {
  const { x, y, width, height, value, payload, rowData: explicitRow } = props;
  const rowData = explicitRow || payload || {};
  const foraPrazo = Number(value ?? rowData['Fora do Prazo'] ?? 0);
  const noPrazo = Number(rowData['No Prazo'] ?? 0);
  const total = Number(rowData['Total'] ?? (noPrazo + foraPrazo));

  if (foraPrazo <= 0 || total <= 0 || width == null) return null;

  const pctGreen = Math.round((noPrazo / total) * 100);
  const pctRed = 100 - pctGreen;

  if (width < 32) {
    return (
      <text
        x={x + width + 4}
        y={y + height / 2 + 4}
        fill="#e11d48"
        textAnchor="start"
        fontSize={10}
        fontWeight="bold"
        className="select-none pointer-events-none"
      >
        {foraPrazo} ({pctRed}%)
      </text>
    );
  }

  let text = `${foraPrazo} (${pctRed}%)`;
  if (width < 46 && width >= 28) {
    text = `${pctRed}%`;
  } else if (width < 28) {
    text = `${foraPrazo}`;
  }

  return (
    <text
      x={x + width / 2}
      y={y + height / 2 + 4}
      fill="#ffffff"
      textAnchor="middle"
      fontSize={width < 60 ? 10 : 11}
      fontWeight="bold"
      className="select-none pointer-events-none"
    >
      {text}
    </text>
  );
};

const CustomSlaTotalLabel = (props: any) => {
  const { x, y, width, height, payload, rowData: explicitRow } = props;
  const rowData = explicitRow || payload || {};
  const total = Number(rowData['Total'] ?? 0);

  if (total <= 0 || x == null || width == null) return null;

  const foraPrazo = Number(rowData['Fora do Prazo'] ?? 0);
  const labelOffset = foraPrazo > 0 && width < 32 ? 64 : 10;

  return (
    <text
      x={x + width + labelOffset}
      y={y + height / 2 + 4}
      fill="#334155"
      fontSize={11}
      fontWeight="bold"
      className="select-none pointer-events-none"
    >
      Total: {total}
    </text>
  );
};

function SlaComparativoChart({ rawSlaData, totalChamados, totalPagosQtd, onOpenModal }: any) {
  const chartData = useMemo(() => {
    return (rawSlaData || []).map((item: any) => {
      const noPrazo = item['No Prazo'] || 0;
      const foraPrazo = item['Fora do Prazo'] || 0;
      const total = item['Total'] || (noPrazo + foraPrazo);

      return {
        ...item,
        'No Prazo': noPrazo,
        'Fora do Prazo': foraPrazo,
        Total: total,
      };
    });
  }, [rawSlaData]);

  return (
    <ChartCard title="Comparativo SLA (Prazo de 60 dias úteis)">
      <div className="flex flex-wrap items-center gap-4 mb-3 text-xs justify-between w-full px-2">
        <div className="flex gap-3 items-center flex-wrap">
          <div className="flex flex-col bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-200/70 shadow-xs">
            <span className="text-[10px] text-slate-500 font-semibold uppercase tracking-wider">Total de Chamados</span>
            <span className="font-bold text-slate-900 text-sm">{formatNum(totalChamados || 0)}</span>
          </div>
          <div className="flex flex-col bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-200/70 shadow-xs">
            <span className="text-[10px] text-slate-500 font-semibold uppercase tracking-wider">Total Pagos</span>
            <span className="font-bold text-slate-900 text-sm">{formatNum(totalPagosQtd || 0)}</span>
          </div>
        </div>

        <div className="flex gap-4 items-center">
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-md bg-[#059669] inline-block shadow-xs" />
            <span className="font-semibold text-slate-700">No Prazo (Qtd / %)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-md bg-[#e11d48] inline-block shadow-xs" />
            <span className="font-semibold text-slate-700">Fora do Prazo (Qtd / %)</span>
          </div>
        </div>
      </div>

      <ResponsiveContainer width="100%" height={320}>
        <BarChart
          layout="vertical"
          data={chartData}
          margin={{ top: 10, right: 115, left: 10, bottom: 0 }}
          onClick={(e: any) => {
            if (!e || !e.activeLabel) return;
            if (e.activeLabel === 'SLA do Chamado') onOpenModal('SLA DO CHAMADO');
            else if (e.activeLabel === 'SLA de Pagamento') onOpenModal('SLA DE PAGAMENTO');
          }}
        >
          <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e2e8f0" />
          <XAxis
            type="number"
            axisLine={false}
            tickLine={false}
            tick={{ fontSize: 10, fill: '#64748b' }}
          />
          <YAxis
            dataKey="name"
            type="category"
            axisLine={false}
            tickLine={false}
            tick={{ fontSize: 11, fill: '#334155', fontWeight: 'bold' }}
            width={115}
            style={{ cursor: 'pointer' }}
          />
          <Tooltip content={<SlaTooltip />} cursor={{ fill: '#f8fafc' }} />
          <Bar
            dataKey="No Prazo"
            stackId="a"
            fill="#059669"
            barSize={34}
            style={{ cursor: 'pointer' }}
          >
            <LabelList
              dataKey="No Prazo"
              content={(props: any) => (
                <CustomSlaGreenLabel {...props} rowData={chartData[props.index]} />
              )}
            />
          </Bar>
          <Bar
            dataKey="Fora do Prazo"
            stackId="a"
            fill="#e11d48"
            barSize={34}
            radius={[0, 6, 6, 0]}
            style={{ cursor: 'pointer' }}
          >
            <LabelList
              dataKey="Fora do Prazo"
              content={(props: any) => (
                <CustomSlaRedLabel {...props} rowData={chartData[props.index]} />
              )}
            />
            <LabelList
              dataKey="Total"
              content={(props: any) => (
                <CustomSlaTotalLabel {...props} rowData={chartData[props.index]} />
              )}
            />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

const SlaTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload || !payload.length) return null;
  const d = payload[0]?.payload || {};
  const noPrazo = d['No Prazo'] || 0;
  const foraPrazo = d['Fora do Prazo'] || 0;
  const total = noPrazo + foraPrazo;
  const pctGreen = total > 0 ? Math.round((noPrazo / total) * 100) : 0;
  const pctRed = total > 0 ? 100 - pctGreen : 0;

  return (
    <div className="bg-slate-900/95 text-white p-3 rounded-xl shadow-xl text-xs backdrop-blur-md border border-slate-700/60 min-w-[180px]">
      <p className="font-bold text-slate-200 border-b border-slate-700/80 pb-1.5 mb-2 flex items-center justify-between">
        <span>{label}</span>
        <span className="text-[10px] text-slate-400 font-normal">Prazo: 60d úteis</span>
      </p>
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-emerald-400 font-medium">
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            No Prazo:
          </span>
          <span className="font-bold">{noPrazo} <span className="text-emerald-300">({pctGreen}%)</span></span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-rose-400 font-medium">
            <span className="w-2 h-2 rounded-full bg-rose-400" />
            Fora do Prazo:
          </span>
          <span className="font-bold">{foraPrazo} <span className="text-rose-300">({pctRed}%)</span></span>
        </div>
        <div className="flex items-center justify-between gap-4 border-t border-slate-700/80 pt-1.5 mt-1.5">
          <span className="text-slate-400 font-semibold uppercase text-[10px]">Total:</span>
          <span className="font-bold text-white text-sm">{total} chamados</span>
        </div>
      </div>
    </div>
  );
};

const CustomCDTick = ({ x, y, payload, data }: any) => {
  const cdData = (data || []).find((d:any) => d.name === payload.value);
  if(!cdData) return null;
  return (
      <g transform={`translate(${x},${y})`}>
        <text x={0} y={-10} dy={0} textAnchor="end" fill="#475569" fontSize={11} fontWeight="bold">{payload.value}</text>
        <text x={0} y={4} dy={0} textAnchor="end" fill="#64748b" fontSize={10}>{formatCurrencyCompact(cdData.valAprovado)}</text>
        <text x={0} y={18} dy={0} textAnchor="end" fill="#94a3b8" fontSize={9}>{cdData.aprovados || cdData.chamados || 0} chamados</text>
      </g>
  );
};

const CustomLojaTick = ({ x, y, payload, data }: any) => {
  const lojaData = (data || []).find((d:any) => d.name === payload.value);
  if(!lojaData) return null;
  return (
      <g transform={`translate(${x},${y})`}>
        <text x={0} y={-10} dy={0} textAnchor="end" fill="#475569" fontSize={11} fontWeight="bold">{payload.value}</text>
        <text x={0} y={4} dy={0} textAnchor="end" fill="#64748b" fontSize={10}>{formatCurrencyCompact(lojaData.valAprovado)}</text>
        <text x={0} y={18} dy={0} textAnchor="end" fill="#94a3b8" fontSize={9}>{lojaData.chamados || 0} chamados</text>
      </g>
  );
};

// --- TAB SUB-COMPONENTS ---

const CustomEvolucaoTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    const data = payload[0].payload;
    const taxaPagamento = data.valAprovado ? ((data.valPago / data.valAprovado) * 100).toFixed(0) : 0;

    return (
      <div className="bg-white p-3 border border-slate-200 shadow-lg rounded-lg text-xs font-sans">
        <p className="font-semibold text-slate-800 mb-2 border-b border-slate-100 pb-1">Mês: {label}</p>
        <p className="text-emerald-600 mb-1 font-medium">✓ Valor Aprovado: {formatCurrency(data.valAprovado || 0)}</p>
        <p className="text-blue-600 mb-1">✓ Valor Pago: {formatCurrency(data.valPago || 0)}</p>
        <p className="text-amber-500 mb-2 border-b border-slate-100 pb-2">✓ Valor Pendente: {formatCurrency(data.valPendente || 0)}</p>
        <p className="text-slate-600 font-semibold">Taxa de Pagamento: {taxaPagamento}%</p>
      </div>
    );
  }
  return null;
};

const formatShortValueNoSpace = (val: number) => {
  const absVal = Math.abs(val);
  if (absVal === 0) return 'R$0';
  if (absVal >= 1000000) {
    const num = val / 1000000;
    const formatted = num % 1 === 0 ? num.toFixed(0) : num.toFixed(1).replace('.', ',');
    return `R$${formatted}M`;
  }
  if (absVal >= 1000) {
    const num = val / 1000;
    const formatted = num % 1 === 0 ? num.toFixed(0) : num.toFixed(1).replace('.', ',');
    return `R$${formatted}k`;
  }
  return `R$${val}`;
};

const CustomHorizontalBarLabel = (props: any) => {
  const { x, y, width, height, value } = props;
  if (value === undefined || value === null || value === 0) return null;

  const labelText = formatCurrency(value);
  const posX = x + width + 6;
  const posY = y + height / 2;

  return (
    <g>
      <text
        x={posX}
        y={posY}
        dy={4}
        fill="#334155"
        className="text-[10px] sm:text-[11px] font-bold"
        textAnchor="start"
      >
        {labelText}
      </text>
    </g>
  );
};

const formatTaxa = (valor: number, total: number): string => {
  if (total === 0) return "0,0%";
  return ((valor / total) * 100).toFixed(1).replace('.', ',') + '%';
};

const AbaVisaoExecutiva = ({ data, onOpenModal, onEditChamado, tabela = 'faltas' }: any) => {
  const isRecall = tabela === 'recall';
  const isGato = tabela === 'gato';
  const hideMonitoramentoKpis = isRecall || isGato;

  return (
    <div className="flex flex-col gap-6">
      <div id="executivo-cards-grid" className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-4 p-2 bg-slate-100">
        <KpiCard onClick={() => onOpenModal('TOTAL CHAMADOS')} title="Total Chamados" value={formatNum(data.kpis?.totalChamados || 0)} subtitle="Volume Geral do período" icon={FileText} colorClass="blue" />
        
        {!hideMonitoramentoKpis && (
          <>
            <KpiCard onClick={() => onOpenModal('APROVADOS')} title="Aprovados" value={formatNum(data.kpis?.aprovados || 0)} subtitle="Ressarcimentos devidos" icon={CheckCircle2} colorClass="emerald" />
            <KpiCard onClick={() => onOpenModal('RECUSADOS')} title="Recusados" value={formatNum(data.kpis?.recusados || 0)} subtitle="Improcedentes" icon={XCircle} colorClass="rose" />
            <KpiCard onClick={() => onOpenModal('PENDENTE MONITORAMENTO')} title="Pendente Monitoramento" value={formatNum(data.kpis?.pendentes || 0)} subtitle="Aguardando análise" icon={Clock} colorClass="amber" />
          </>
        )}

        <KpiCard onClick={() => onOpenModal('VALORES APROVADOS')} title="Valores Aprovados" value={formatCurrency(data.kpis?.valAprovado || 0)} subtitle="Acumulado" icon={Banknote} colorClass="indigo" />
        <KpiCard onClick={() => onOpenModal('VALORES PAGOS')} title="Valores Pagos" value={formatCurrency(data.kpis?.valPago || 0)} subtitle="Quitados" icon={CheckCircle2} colorClass="emerald" />
        <KpiCard onClick={() => onOpenModal('VALOR PENDENTE')} title="Valor Pendente" value={formatCurrency(data.kpis?.valPendente || 0)} subtitle="Aguardando fin." icon={AlertCircle} colorClass="amber" />
        
        {!hideMonitoramentoKpis && (
          <>
            <KpiCard title="Taxa Aprovação" value={formatTaxa(data.kpis?.aprovados || 0, data.kpis?.totalChamados || 0)} subtitle="Efetividade (%)" icon={Activity} colorClass="indigo" />
            <KpiCard title="Taxa Recusa" value={formatTaxa(data.kpis?.recusados || 0, data.kpis?.totalChamados || 0)} subtitle="Improcedentes (%)" icon={XCircle} colorClass="rose" />
          </>
        )}

        <KpiCard onClick={() => onOpenModal('SLA DO CHAMADO')} title="SLA Cumprido" value={`${data.kpis?.slaCumprido || 0}%`} subtitle="Chamados no prazo (60d úteis)" icon={CheckCircle2} colorClass="emerald" />
        <KpiCard title="Ticket Médio" value={formatCurrency(data.kpis?.ticketMedio || 0)} subtitle="Por chamado aprovado" icon={Target} colorClass="slate" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mt-6">
        <ChartCard title="Evolução Mensal de Valores" span={2} desc="Valores em R$ (Aprovados, Pagos e Pendentes)">
          <ResponsiveContainer width="100%" height={320}>
            <BarChart
              layout="vertical"
              data={(data.charts?.evolucaoMensal || evolucaoMensal).slice(-3)}
              barCategoryGap="35%"
              barGap={3}
              margin={{ top: 15, right: 105, left: 10, bottom: 5 }}
            >
              <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e2e8f0" />
              <XAxis
                type="number"
                tickFormatter={formatShortValueNoSpace}
                axisLine={false}
                tickLine={false}
                tick={{ fontSize: 11, fill: '#64748b' }}
              />
              <YAxis
                dataKey="name"
                type="category"
                axisLine={false}
                tickLine={false}
                tick={{ fontSize: 11, fill: '#475569', fontWeight: 500 }}
                width={55}
              />
              <Tooltip content={<CustomEvolucaoTooltip />} cursor={{ fill: "#e2e8f0", opacity: 0.4 }} />
              <Legend
                iconType="square"
                iconSize={10}
                align="center"
                verticalAlign="bottom"
                wrapperStyle={{ fontSize: '11px', paddingTop: '15px' }}
              />
              <Bar
                dataKey="valAprovado"
                name="Valor Aprovado"
                fill="#16a34a"
                radius={[0, 4, 4, 0]}
                barSize={12}
              >
                <LabelList dataKey="valAprovado" content={<CustomHorizontalBarLabel />} />
              </Bar>
              <Bar
                dataKey="valPago"
                name="Valor Pago"
                fill="#2563eb"
                radius={[0, 4, 4, 0]}
                barSize={12}
              >
                <LabelList dataKey="valPago" content={<CustomHorizontalBarLabel />} />
              </Bar>
              <Bar
                dataKey="valPendente"
                name="Valor Pendente Pag."
                fill="#d97706"
                radius={[0, 4, 4, 0]}
                barSize={12}
              >
                <LabelList dataKey="valPendente" content={<CustomHorizontalBarLabel />} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <SlaComparativoChart
          rawSlaData={data.charts?.slaComparativoData || data.kpis?.slaComparativoData || []}
          totalChamados={data.kpis?.totalChamados}
          totalPagosQtd={data.kpis?.totalPagosQtd}
          onOpenModal={onOpenModal}
        />
      </div>

      {!isRecall && (
        <div className={`grid grid-cols-1 ${!hideMonitoramentoKpis ? 'lg:grid-cols-2' : ''} gap-6 mt-6`}>
          {!hideMonitoramentoKpis && (
            <ChartCard title="Taxa de Aprovação por CD" desc="Aprovados / Abertos (%)">
              <ResponsiveContainer width="100%" height={320}>
                <BarChart layout="vertical" onClick={(e: any) => { if(e && e.activeLabel) onOpenModal(`TAXA APROVAÇÃO CD - ${e.activeLabel}`) }} data={data.charts?.taxaAprovacaoCdData?.slice(0,10) || []} margin={{ top: 0, right: 30, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e2e8f0" />
                  <XAxis type="number" hide domain={[0, 100]} />
                  <YAxis dataKey="name" type="category" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#475569' }} width={120} />
                  <Tooltip cursor={{ fill: '#f8fafc' }} formatter={(val: any) => `${val}%`} contentStyle={{ fontSize: '12px', borderRadius: '8px' }} />
                  <Bar dataKey="taxaAprovacao" name="Aprovação (%)" fill="#2563eb" radius={[0, 4, 4, 0]} barSize={20} minPointSize={2} label={{ position: 'right', fontSize: 10, fill: '#64748b', formatter: (val: any) => `${val || 0}%` }} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>
          )}

          <ChartCard title={isGato ? "Aging Geral (Chamados Pendentes)" : "Aging Geral (Aprovados Pendentes)"}>
            <ResponsiveContainer width="100%" height={320}>
              <BarChart onClick={(e: any) => { if (e && e.activeLabel) onOpenModal(`AGING - ${e.activeLabel}`) }} data={data.charts?.agingData || agingData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#64748b' }} dy={10} style={{ cursor: 'pointer' }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#64748b' }} />
                <Tooltip content={<AgingTooltip />} cursor={{ fill: '#f8fafc' }} />
                <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '10px' }} iconType="circle" />
                <Bar dataKey="qtd" name="Qtd Chamados" radius={[4, 4, 0, 0]} maxBarSize={40} label={{ position: 'top', fontSize: 10, fill: '#64748b' }} style={{ cursor: 'pointer' }}>
                  {(data.charts?.agingData || agingData || []).map((entry: any, index: number) => {
                    const n = String(entry.name || '');
                    const color = n.includes('0 a 30') ? '#16a34a'
                      : n.includes('31 a 60') ? '#65a30d'
                      : n.includes('61 a 90') ? '#d97706'
                      : n.includes('91 a 180') ? '#ea580c'
                      : '#dc2626';
                    return <Cell key={`aging-${index}`} fill={color} />;
                  })}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 mt-6">
        <ChartCard title="Valores por CD" desc="Valores em R$ por Centro de Distribuição (Aprovados, Pagos e Pendentes)">
          <ResponsiveContainer width="100%" height={320}>
            <BarChart data={data.charts?.valoresCdData || []} margin={{ top: 15, right: 30, left: 10, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
              <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#475569', fontWeight: 600 }} />
              <YAxis tickFormatter={formatShortValueNoSpace} axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#64748b' }} />
              <Tooltip formatter={(val: any, name: string) => [formatCurrency(Number(val)), name]} contentStyle={{ fontSize: '12px', borderRadius: '8px' }} />
              <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '10px' }} />
              <Bar dataKey="valAprovado" name="Valor Aprovado" fill="#16a34a" radius={[4, 4, 0, 0]} barSize={24} />
              <Bar dataKey="valPago" name="Valor Pago" fill="#2563eb" radius={[4, 4, 0, 0]} barSize={24} />
              <Bar dataKey="pendente" name="Valor Pendente" fill="#d97706" radius={[4, 4, 0, 0]} barSize={24} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      <div className="grid grid-cols-1 gap-6 mt-6">
        <ChartCard title="Valores: Top Lojas" desc="Lojas com maior passivo aprovado">
          <ResponsiveContainer width="100%" height={320}>
             <BarChart layout="vertical" data={data.charts?.lojasData || []} margin={{ top: 0, right: 90, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e2e8f0" />
              <XAxis type="number" hide />
              <YAxis dataKey="name" type="category" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#475569' }} width={90} />
              <Tooltip cursor={{ fill: '#f8fafc' }} formatter={(val: any) => formatCurrency(val)} contentStyle={{ fontSize: '12px', borderRadius: '8px' }} />
              <Bar dataKey="valAprovado" name="Valor Aprovado" fill="#4f46e5" radius={[0, 4, 4, 0]} barSize={16} label={{ position: 'right', fontSize: 11, fill: '#64748b', formatter: (val: any) => formatCurrencyCompact(val) }} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      {tabela !== 'recall' && tabela !== 'gato' && (
        <div className="mt-6">
          <AbaMotivos data={data} onOpenModal={onOpenModal} />
        </div>
      )}

      {tabela === 'gato' && (
        <div className="mt-6">
          <AbaGatoIndicadores data={data} onOpenModal={onOpenModal} />
        </div>
      )}

    <div className="grid grid-cols-1 gap-6 mt-6">
      <ChartCard
        title="Detalhes: SLA do Chamado (Todos os Chamados) — Duplo clique na linha para editar"
        onDownloadExcel={() => {
          const list = data.kpis?.slaChamadoList || [];
          const dateStr = new Date().toISOString().slice(0, 10);
          const rows = list.map((item: any) => ({
            "Chamado": item.chamadoId,
            "Loja": item.loja || "",
            "Cód. Parceiro": item.parceiro || getParceiroByLoja(item.loja) || "",
            "Data Abertura": item.dtAbertura,
            "Data Finalização": item.dtFinalizacao,
            "Status": item.status,
            "SLA (Dias)": item.slaDias,
            "Dias Decorridos": item.diasDemorou,
            "Dentro do SLA": item.dentroSla,
          }));
          exportToExcel(rows, {
            filename: `SLA_do_Chamado_${dateStr}.xlsx`,
            sheetName: "SLA do Chamado",
          });
        }}
      >
        <div className="overflow-x-auto w-full max-h-[400px]">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-500 uppercase sticky top-0 z-10 shadow-sm">
              <tr>
                <th className="px-4 py-3 font-semibold whitespace-nowrap">Chamado</th>
                <th className="px-4 py-3 font-semibold whitespace-nowrap">Loja</th>
                <th className="px-4 py-3 font-semibold whitespace-nowrap">Cód. Parceiro</th>
                <th className="px-4 py-3 font-semibold whitespace-nowrap">Dt Abertura</th>
                <th className="px-4 py-3 font-semibold whitespace-nowrap">Dt Finalização</th>
                <th className="px-4 py-3 font-semibold whitespace-nowrap">Status</th>
                <th className="px-4 py-3 font-semibold whitespace-nowrap">SLA (dias)</th>
                <th className="px-4 py-3 font-semibold whitespace-nowrap">Demorou (dias)</th>
                <th className="px-4 py-3 font-semibold whitespace-nowrap">Dentro do SLA</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(data.kpis?.slaChamadoList || []).map((item: any, i: number) => {
                const parc = item.parceiro || getParceiroByLoja(item.loja) || '—';
                return (
                <tr
                  key={i}
                  onDoubleClick={() => onEditChamado?.(String(item.id || item.chamadoId || ""))}
                  title="Duplo clique para editar este chamado"
                  className="hover:bg-emerald-50/40 text-slate-700 transition-colors cursor-pointer select-none"
                >
                  <td className="px-4 py-2.5 font-medium whitespace-nowrap">{item.chamadoId}</td>
                  <td className="px-4 py-2.5 whitespace-nowrap">{item.loja || '—'}</td>
                  <td className="px-4 py-2.5 whitespace-nowrap">
                    {parc !== '—' ? (
                      <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200/60 font-medium">{parc}</span>
                    ) : '—'}
                  </td>
                  <td className="px-4 py-2.5 whitespace-nowrap">{item.dtAbertura}</td>
                  <td className="px-4 py-2.5 whitespace-nowrap">{item.dtFinalizacao}</td>
                  <td className="px-4 py-2.5 whitespace-nowrap">{item.status}</td>
                  <td className="px-4 py-2.5">{item.slaDias}</td>
                  <td className="px-4 py-2.5 font-semibold text-slate-800">{item.diasDemorou}</td>
                  <td className="px-4 py-2.5 whitespace-nowrap">
                    <span className={`px-2 py-1 rounded text-[10px] font-bold ${item.dentroSla === 'Sim' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>
                      {item.dentroSla}
                    </span>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </ChartCard>
    </div>

    <div className="grid grid-cols-1 gap-6 mt-6">
      <ChartCard
        title="Detalhes: SLA de Pagamento (Apenas Pagos) — Duplo clique na linha para editar"
        onDownloadExcel={() => {
          const list = data.kpis?.slaPagamentoList || [];
          const dateStr = new Date().toISOString().slice(0, 10);
          const rows = list.map((item: any) => ({
            "Chamado": item.chamadoId,
            "Loja": item.loja || "",
            "Cód. Parceiro": item.parceiro || getParceiroByLoja(item.loja) || "",
            "NF": item.nfe,
            "Data Abertura": item.dtAbertura,
            "Data Pagamento": item.dtPagamento,
            "Valor": item.valor,
            "Status": item.status,
            "SLA (Dias)": item.slaDias,
            "Dias Decorridos": item.diasDemorou,
            "Dentro do SLA": item.dentroSla,
          }));
          exportToExcel(rows, {
            filename: `SLA_de_Pagamento_${dateStr}.xlsx`,
            sheetName: "SLA de Pagamento",
          });
        }}
      >
        <div className="overflow-x-auto w-full max-h-[400px]">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-500 uppercase sticky top-0 z-10 shadow-sm">
              <tr>
                <th className="px-4 py-3 font-semibold whitespace-nowrap">Chamado</th>
                <th className="px-4 py-3 font-semibold whitespace-nowrap">Loja</th>
                <th className="px-4 py-3 font-semibold whitespace-nowrap">Cód. Parceiro</th>
                <th className="px-4 py-3 font-semibold whitespace-nowrap">NF</th>
                <th className="px-4 py-3 font-semibold whitespace-nowrap">Dt Abertura</th>
                <th className="px-4 py-3 font-semibold whitespace-nowrap">Dt Pagamento</th>
                <th className="px-4 py-3 font-semibold whitespace-nowrap">Valor</th>
                <th className="px-4 py-3 font-semibold whitespace-nowrap">Status</th>
                <th className="px-4 py-3 font-semibold whitespace-nowrap">SLA (dias)</th>
                <th className="px-4 py-3 font-semibold whitespace-nowrap">Demorou (dias)</th>
                <th className="px-4 py-3 font-semibold whitespace-nowrap">Dentro do SLA</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(data.kpis?.slaPagamentoList || []).map((item: any, i: number) => {
                const parc = item.parceiro || getParceiroByLoja(item.loja) || '—';
                return (
                <tr
                  key={i}
                  onDoubleClick={() => onEditChamado?.(String(item.id || item.chamadoId || ""))}
                  title="Duplo clique para editar este chamado"
                  className="hover:bg-emerald-50/40 text-slate-700 transition-colors cursor-pointer select-none"
                >
                  <td className="px-4 py-2.5 font-medium whitespace-nowrap">{item.chamadoId}</td>
                  <td className="px-4 py-2.5 whitespace-nowrap">{item.loja || '—'}</td>
                  <td className="px-4 py-2.5 whitespace-nowrap">
                    {parc !== '—' ? (
                      <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200/60 font-medium">{parc}</span>
                    ) : '—'}
                  </td>
                  <td className="px-4 py-2.5 whitespace-nowrap">{item.nfe}</td>
                  <td className="px-4 py-2.5 whitespace-nowrap">{item.dtAbertura}</td>
                  <td className="px-4 py-2.5 whitespace-nowrap">{item.dtPagamento}</td>
                  <td className="px-4 py-2.5 font-semibold whitespace-nowrap">{formatCurrency(item.valor)}</td>
                  <td className="px-4 py-2.5 whitespace-nowrap">{item.status}</td>
                  <td className="px-4 py-2.5">{item.slaDias}</td>
                  <td className="px-4 py-2.5 font-semibold text-slate-800">{item.diasDemorou}</td>
                  <td className="px-4 py-2.5 whitespace-nowrap">
                    <span className={`px-2 py-1 rounded text-[10px] font-bold ${item.dentroSla === 'Sim' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>
                      {item.dentroSla}
                    </span>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </ChartCard>
    </div>
  </div>
);
};

const CustomTooltipEtapa = ({ active, payload, totalAbertos }: any) => {
  if (active && payload && payload.length) {
    const data = payload[0].payload;
    const count = data.qtd;
    const percent = totalAbertos > 0 ? ((count / totalAbertos) * 100).toFixed(1) : '0.0';
    return (
      <div className="bg-white px-3 py-2 border border-slate-200 shadow-md rounded-lg text-xs">
        <p className="font-bold text-slate-700 mb-1">{data.name}</p>
        <div className="flex gap-4">
          <span className="text-slate-500">Chamados: <span className="font-medium text-blue-600">{count}</span></span>
          <span className="text-slate-500">Share: <span className="font-medium text-emerald-600">{percent}%</span></span>
        </div>
        <p className="text-[10px] text-slate-400 mt-1 italic">Clique para detalhar chamados aprovados nesta etapa.</p>
      </div>
    );
  }
  return null;
};

const AbaOperacao = ({ data, onOpenModal }: any) => {
  const raw = data.kpis?.filteredData || [];
  
  const { 
    slaChamadoDentro = 0, slaChamadoFora = 0, 
    slaPagamentoDentro = 0, slaPagamentoFora = 0, 
    totalChamados = 0 
  } = data.kpis || {};
  
  const totalSlaChamado = slaChamadoDentro + slaChamadoFora;
  const percSlaChamado = totalSlaChamado > 0 ? Math.round((slaChamadoDentro / totalSlaChamado) * 100) : 0;
  
  const totalSlaPagamento = slaPagamentoDentro + slaPagamentoFora;
  const percSlaPagamento = totalSlaPagamento > 0 ? Math.round((slaPagamentoDentro / totalSlaPagamento) * 100) : 0;
  
  const activeChamados = raw.filter((d: any) => {
    const dtFin = String(d['Dt Finalização'] || '');
    return !dtFin.trim();
  });

  const qtdAbertos = activeChamados.length;
  
  const getDiffDays = (abertura: any) => {
     if (!abertura) return NaN;
     const aberto = parseDataBR(abertura);
     if (!aberto) return NaN;
     return Math.floor((new Date().getTime() - aberto.getTime()) / (1000 * 3600 * 24));
  };

  let oldestDays = 0;
  let totalDays = 0;
  let validDaysCount = 0;
  activeChamados.forEach((d:any) => {
      const diffDays = getDiffDays(d['Dt Abertura']);
      if(isNaN(diffDays)) return;
      if(diffDays > oldestDays) oldestDays = diffDays;
      totalDays += diffDays;
      validDaysCount++;
  });
  const avgDays = validDaysCount > 0 ? Math.round(totalDays / validDaysCount) : 0;

  const cdCount: Record<string, number> = {};
  activeChamados.forEach((d:any) => {
     const cd = d['CD'] || 'Sem CD';
     cdCount[cd] = (cdCount[cd] || 0) + 1;
  });
  const cdCriticoEntry = Object.entries(cdCount).sort((a,b) => b[1] - a[1])[0];
  const cdCritico = cdCriticoEntry ? cdCriticoEntry[0] : 'N/A';

  const etapaCount: Record<string, number> = {};
  activeChamados.forEach((d:any) => {
     const key = Object.keys(d).find(k => k.trim().toLowerCase() === 'situação' || k.trim().toLowerCase() === 'tarefa atual');
     let etapa = key ? d[key] || 'Não identificada' : 'Não identificada';
     etapaCount[etapa] = (etapaCount[etapa] || 0) + 1;
  });
  const backlogEtapasCalc = Object.entries(etapaCount)
    .map(([name, qtd]) => ({ name, qtd }))
    .sort((a, b) => b.qtd - a.qtd);
    
  const etapaCritica = backlogEtapasCalc[0]?.name || 'N/A';

  const faixas = {
     '0-7 dias': 0,
     '8-15 dias': 0,
     '16-30 dias': 0,
     '31-60 dias': 0,
     'Acima de 60 dias': 0
  };
  activeChamados.forEach((d:any) => {
     const diffDays = getDiffDays(d['Dt Abertura']);
     if(isNaN(diffDays)) return;
     if(diffDays <= 7) faixas['0-7 dias']++;
     else if(diffDays <= 15) faixas['8-15 dias']++;
     else if(diffDays <= 30) faixas['16-30 dias']++;
     else if(diffDays <= 60) faixas['31-60 dias']++;
     else faixas['Acima de 60 dias']++;
  });
  const idadeBacklog = Object.entries(faixas).map(([name, qtd]) => ({ name, qtd }));

  const handleEtapaClick = (target: any) => {
    let etapa = target;
    if (typeof target === 'object' && target !== null) {
      etapa = target.name || target.value || target.activeLabel || target.payload?.name;
    }
    if (!etapa) return;
    onOpenModal(`ETAPA - ${etapa}`);
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-4">
        <KpiCard onClick={() => onOpenModal('CHAMADOS EM ABERTO')} title="Chamados em Aberto" value={qtdAbertos} subtitle="Chamados ativos" icon={ListTodo} colorClass="blue" />
        <KpiCard title="Tempo Médio em Aberto" value={`${avgDays} dias`} subtitle="Média geral" icon={Activity} colorClass="indigo" />
        <KpiCard title="Pend. Mais Antiga" value={`${oldestDays} dias`} subtitle="Maior retenção" icon={Clock} colorClass="slate" />
        <KpiCard title="CD Crítico" value={cdCritico} subtitle="Maior backlog" icon={AlertCircle} colorClass="rose" />
        <KpiCard title="Etapa Crítica" value={etapaCritica} subtitle="Maior gargalo" icon={Settings} colorClass="amber" disableTruncate={true} />
        <KpiCard onClick={() => onOpenModal('SLA DO CHAMADO')} title="SLA DO CHAMADO" value={`${percSlaChamado}%`} subtitle={`${slaChamadoDentro} de ${totalSlaChamado} no prazo (SLA 60 dias úteis)`} icon={CheckCircle2} colorClass="emerald" />
        <KpiCard onClick={() => onOpenModal('SLA DE PAGAMENTO')} title="SLA DE PAGAMENTO" value={`${percSlaPagamento}%`} subtitle={`${slaPagamentoDentro} de ${totalSlaPagamento} pagos em até 60 dias úteis`} icon={DollarSign} colorClass="indigo" />
      </div>
      
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
         <ChartCard title="Backlog Operacional por Etapa">
          <ResponsiveContainer width="100%" height={320}>
            <BarChart layout="vertical" data={backlogEtapasCalc} margin={{ top: 0, right: 30, left: 10, bottom: 0 }} onClick={(e:any) => handleEtapaClick(e)}>
              <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e2e8f0" />
              <XAxis type="number" hide />
              <YAxis dataKey="name" type="category" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#475569' }} width={120} onClick={(val) => handleEtapaClick(val)} style={{ cursor: 'pointer' }} />
              <Tooltip cursor={{ fill: "#e2e8f0" }} content={<CustomTooltipEtapa totalAbertos={qtdAbertos} />} />
              <Bar dataKey="qtd" name="Chamados ativos" fill="#2563eb" radius={[0, 4, 4, 0]} barSize={24} onClick={(data) => handleEtapaClick(data)} style={{ cursor: 'pointer' }}>
                <LabelList dataKey="qtd" position="right" fill="#64748b" fontSize={11} formatter={(val:any) => val > 0 ? val : ''} />
                {backlogEtapasCalc.map((entry, index) => <Cell key={`cell-${index}`} fill={entry.qtd > 50 ? '#dc2626' : entry.qtd > 30 ? '#d97706' : '#16a34a'} className="hover:opacity-80 transition-opacity" />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
        
        <ChartCard title="Idade do Backlog">
          <ResponsiveContainer width="100%" height={320}>
            <BarChart onClick={(e: any) => { if (e && e.activeLabel) onOpenModal(`IDADE BACKLOG - ${e.activeLabel}`) }} data={idadeBacklog} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
               <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
               <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 9, fill: '#64748b' }} dy={10} interval={0} angle={-30} textAnchor="end" height={60} style={{ cursor: 'pointer' }} />
               <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#64748b' }} domain={[0, getDynamicCeiling(idadeBacklog, 'qtd', 10)]} />
               <Tooltip cursor={{ fill: '#f8fafc' }} contentStyle={{ fontSize: '12px', borderRadius: '8px' }} />
               <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '10px' }} iconType="circle" />
               <Bar dataKey="qtd" name="Chamados" radius={[4, 4, 0, 0]} maxBarSize={40} label={{ position: 'top', fontSize: 10, fill: '#64748b' }} style={{ cursor: 'pointer' }} onClick={(d:any) => { const n = d?.name || d?.payload?.name; if (n) onOpenModal(`IDADE BACKLOG - ${n}`); }}>
                 {idadeBacklog.map((entry: any, index: number) => {
                   const n = String(entry.name || '');
                   const color = n.includes('0-10') ? '#16a34a'
                     : n.includes('11-20') ? '#65a30d'
                     : n.includes('21-30') ? '#d97706'
                     : '#dc2626';
                   return <Cell key={`idade-${index}`} fill={color} />;
                 })}
               </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>
      
    </div>
  );
};

const AbaFinanceiro = ({ data, onOpenModal, filters }: any) => {
  let rawChartData = data.charts?.origemPagamentosData || origemPagamentosData;
  if (filters && !filters.dataInicio && !filters.dataFim) {
    rawChartData = rawChartData.slice(-6);
  }

  const aggregatedMap: Record<string, number> = {};
  rawChartData.forEach((row: any) => {
     Object.keys(row).forEach(k => {
        if (k !== 'name' && k !== 'sortObj') {
           const val = Number(row[k]);
           if (Number.isFinite(val)) {
             aggregatedMap[k] = (aggregatedMap[k] || 0) + val;
           }
        }
     });
  });

  const allMonths = [
    { key: 'jan', name: 'Janeiro', color: '#0284c7' },
    { key: 'fev', name: 'Fevereiro', color: '#be123c' },
    { key: 'mar', name: 'Março', color: '#2563eb' },
    { key: 'abr', name: 'Abril', color: '#7c3aed' },
    { key: 'mai', name: 'Maio', color: '#16a34a' },
    { key: 'jun', name: 'Junho', color: '#4f46e5' },
    { key: 'jul', name: 'Julho', color: '#06b6d4' },
    { key: 'ago', name: 'Agosto', color: '#eab308' },
    { key: 'set', name: 'Setembro', color: '#84cc16' },
    { key: 'out', name: 'Outubro', color: '#6366f1' },
    { key: 'nov', name: 'Novembro', color: '#14b8a6' },
    { key: 'dez', name: 'Dezembro', color: '#d946ef' }
  ];

  const chartDataPivot = allMonths
    .filter(m => aggregatedMap[m.key] > 0)
    .map(m => ({
       name: m.name,
       valor: aggregatedMap[m.key],
       qtd: aggregatedMap[m.key + '_qtd'] || 0,
       fill: m.color
    }));

  const ceilingOrigem = getDynamicCeiling(chartDataPivot, 'valor', 10000);
  const ceilingEvolucao = getDynamicCeilingMulti(data.charts?.evolucaoMensal || evolucaoMensal, ['valAprovado', 'valPago'], 10000);

  return (
  <div className="flex flex-col gap-6">
     <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
      <KpiCard onClick={() => onOpenModal('VALORES PAGOS')} title="Total Pago" value={formatCurrency(data.kpis?.valPago || 0)} subtitle="Quitados" icon={CheckCircle2} colorClass="emerald" />
      <KpiCard onClick={() => onOpenModal('VALORES PAGOS')} title="Chamados Pagos" value={formatNum(data.kpis?.totalPagosQtd || 0)} subtitle="Quantidade de quitados" icon={FileText} colorClass="blue" />
      <KpiCard title="Ticket Médio" value={formatCurrency(data.kpis?.ticketMedio || 0)} subtitle="Por chamado aprovado" icon={Target} colorClass="indigo" />
    </div>

    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <ChartCard title="Evolução Financeira Mensal (Aprovado vs Pago)">
        <ResponsiveContainer width="100%" height={320}>
          <AreaChart data={data.charts?.evolucaoMensal || evolucaoMensal} margin={{ top: 10, right: 10, left: 10, bottom: 0 }}>
            <defs>
              <linearGradient id="colorAprov" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#7c3aed" stopOpacity={0.8}/>
                <stop offset="95%" stopColor="#7c3aed" stopOpacity={0}/>
              </linearGradient>
              <linearGradient id="colorPago" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#16a34a" stopOpacity={0.8}/>
                <stop offset="95%" stopColor="#16a34a" stopOpacity={0}/>
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
            <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#64748b' }} dy={10} />
            <YAxis tickFormatter={(val) => formatCurrencyCompact(val)} axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#64748b' }} dx={-10} domain={[0, ceilingEvolucao]} />
            <Tooltip formatter={(value: any) => formatCurrency(value)} contentStyle={{ fontSize: '12px', borderRadius: '8px' }} />
            <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '10px' }} iconType="circle" />
            <Area type="monotone" dataKey="valAprovado" name="Valor Aprovado" stroke="#7c3aed" fillOpacity={1} fill="url(#colorAprov)" />
            <Area type="monotone" dataKey="valPago" name="Valor Pago" stroke="#16a34a" fillOpacity={1} fill="url(#colorPago)" />
          </AreaChart>
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard title="Origem dos Pagamentos de acordo com Abertura (Mensal)">
         <div className="w-full h-full overflow-hidden">
         <ResponsiveContainer width="100%" height={320}>
          <BarChart data={chartDataPivot} margin={{ top: 30, right: 10, left: 20, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
            <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#64748b' }} dy={10} name="Mês de Abertura" />
            <YAxis tickFormatter={(val) => formatCurrencyCompact(val)} axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#64748b' }} dx={-10} domain={[0, ceilingOrigem]} />
            <Tooltip formatter={(value: any) => formatCurrency(value)} contentStyle={{ fontSize: '12px', borderRadius: '8px' }} />
            <Bar dataKey="valor" name="Valor Pago (Abertura no Mês)" radius={[4, 4, 0, 0]} maxBarSize={50}>
               <LabelList dataKey="qtd" position="top" fill="#64748b" fontSize={12} offset={10} formatter={(v: any) => v > 0 ? `${v}` : ''} />
               {chartDataPivot.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={entry.fill} />
               ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
        </div>
      </ChartCard>
    </div>
  </div>
  );
};

// Plugin customizado do Chart.js especificado para renderização de labels (mantido para compatibilidade e referência técnica)
const centerLabelPlugin = {
  id: 'centerLabel',
  afterDatasetsDraw(chart: any) {
    const ctx = chart.ctx;
    chart.data.datasets.forEach((dataset: any, i: number) => {
      const meta = chart.getDatasetMeta(i);
      meta.data.forEach((bar: any, index: number) => {
        const data = dataset.data[index];
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 12px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(data, bar.x, bar.y + bar.height / 2);
      });
    });
  }
};

const AbaTransportadoras = ({ mode, data, onOpenModal }: { mode: 'geral', data: any, onOpenModal?: any }) => (
  <div className="flex flex-col gap-6">
    <div className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-4">
      <KpiCard title="Total Ocorrências" value={data.kpis?.totalChamados || 0} subtitle="No período selecionado" icon={Truck} colorClass="slate" />
      <KpiCard title="Valor Aprovado" value={formatCurrency(data.kpis?.valAprovado || 0)} subtitle="Passivo gerado" icon={CheckCircle2} colorClass="emerald" />
      <KpiCard title="Valor Recusado" value={formatCurrency(data.kpis?.valRecusado || 0)} subtitle="Economia" icon={XCircle} colorClass="rose" />
      <KpiCard title="Taxa de Recusa Média" value={formatTaxa(data.kpis?.recusados || 0, data.kpis?.totalChamados || 0)} subtitle="Geral da Transportadora (%)" icon={Activity} colorClass="amber" />
    </div>

    <div className="grid grid-cols-1 gap-6">
      <ChartCard title="Top 5 Transportadoras (Volume)">
        <div className="flex items-center gap-4 mb-2 text-xs justify-end w-full px-2">
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-[#16a34a] inline-block" />
            <span className="font-semibold text-[#898781]">Aprovados</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-[#dc2626] inline-block" />
            <span className="font-semibold text-[#898781]">Recusados</span>
          </div>
        </div>
        <ResponsiveContainer width="100%" height={320}>
          <BarChart onClick={(e: any) => { if(e && e.activeLabel) onOpenModal(`TRANSP - ${e.activeLabel}`) }} data={data.charts?.topTranspData || []} margin={{ top: 15, right: 10, left: -20, bottom: 60 }}>
            <CartesianGrid vertical={false} stroke="#e2e8f0" />
            <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#898781' }} dy={10} interval={0} angle={-25} textAnchor="end" height={80} />
            <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#898781' }} domain={[0, getDynamicCeilingMulti(data.charts?.topTranspData || [], ['aprovados', 'recusados'], 10)]} />
            <Tooltip cursor={{ fill: '#f8fafc' }} contentStyle={{ fontSize: '12px', borderRadius: '8px' }} />
            <Bar dataKey="aprovados" name="Aprovados" fill="#16a34a" radius={[4, 4, 0, 0]} maxBarSize={40}>
              <LabelList dataKey="aprovados" position="center" fill="#ffffff" style={{ fontWeight: 'bold', fontSize: 12, fontFamily: 'sans-serif' }} />
            </Bar>
            <Bar dataKey="recusados" name="Recusados" fill="#dc2626" radius={[4, 4, 0, 0]} maxBarSize={40}>
              <LabelList dataKey="recusados" position="center" fill="#ffffff" style={{ fontWeight: 'bold', fontSize: 12, fontFamily: 'sans-serif' }} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard title="Taxa de Aprovação x Recusa (Top 5 Transportadoras)">
         <div className="flex items-center gap-4 mb-2 text-xs justify-end w-full px-2">
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-[#16a34a] inline-block" />
            <span className="font-semibold text-[#898781]">Aprovados (%)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-[#dc2626] inline-block" />
            <span className="font-semibold text-[#898781]">Recusados (%)</span>
          </div>
        </div>
         <ResponsiveContainer width="100%" height={320}>
          <BarChart onClick={(e: any) => { if(e && e.activeLabel) onOpenModal(`TRANSP - ${e.activeLabel}`) }} data={data.charts?.topTranspData || []} margin={{ top: 15, right: 10, left: -20, bottom: 60 }}>
             <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
             <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#898781' }} dy={10} interval={0} angle={-25} textAnchor="end" height={80} />
             <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#64748b' }} tickFormatter={(val) => `${String(val).replace('.', ',')}%`} domain={[0, 100]} />
             <Tooltip cursor={{ fill: '#f8fafc' }} contentStyle={{ fontSize: '12px', borderRadius: '8px' }} formatter={(val) => `${String(val).replace('.', ',')}%`} />
             <Bar dataKey="percAprovados" name="Aprovados (%)" fill="#16a34a" radius={[4, 4, 0, 0]} maxBarSize={40}>
                 <LabelList dataKey="percAprovados" position="top" fill="#64748b" formatter={(val: any) => `${String(val).replace('.', ',')}%`} style={{ fontSize: 10 }} />
             </Bar>
             <Bar dataKey="percRecusados" name="Recusados (%)" fill="#dc2626" radius={[4, 4, 0, 0]} maxBarSize={40}>
                 <LabelList dataKey="percRecusados" position="top" fill="#64748b" formatter={(val: any) => `${String(val).replace('.', ',')}%`} style={{ fontSize: 10 }} />
             </Bar>
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>
    </div>
  </div>
);

const ConferenteTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    const aprovados = payload.find((p: any) => p.dataKey === 'aprovados')?.value || 0;
    const recusados = payload.find((p: any) => p.dataKey === 'recusados')?.value || 0;
    const total = aprovados + recusados;
    const taxa = total > 0 ? ((aprovados / total) * 100).toFixed(0) : '0';
    return (
      <div className="bg-white px-3 py-2 border border-slate-200 shadow-md rounded-lg text-xs min-w-[160px]">
        <p className="font-bold text-slate-700 mb-1.5">{label}</p>
        <p className="text-emerald-600 mb-0.5">Aprovados: <span className="font-semibold">{aprovados}</span></p>
        <p className="text-rose-600 mb-1.5">Recusados: <span className="font-semibold">{recusados}</span></p>
        <div className="border-t border-slate-100 pt-1.5 flex justify-between gap-4">
          <span className="text-slate-500">Total: <span className="font-semibold text-slate-700">{total}</span></span>
          <span className="text-slate-500">Aprovação: <span className="font-semibold text-blue-600">{taxa}%</span></span>
        </div>
      </div>
    );
  }
  return null;
};

// Gráfico horizontal reutilizável: nomes completos sempre visíveis (sem
// cortar/pular rótulos), altura cresce com a quantidade de conferentes,
// mostra a quantidade dentro de cada segmento e a taxa de aprovação ao final.
const ConferenteBarChart = ({ items, limit, onOpenModal }: { items: any[]; limit: number; onOpenModal?: any }) => {
  const sorted = [...items]
    .map((d: any) => {
      const aprovados = Number(d.aprovados) || 0;
      const recusados = Number(d.recusados) || 0;
      const total = aprovados + recusados;
      const pct = total > 0 ? Math.round((aprovados / total) * 100) : 0;
      return { ...d, aprovados, recusados, total, pct };
    })
    .sort((a, b) => b.total - a.total)
    .slice(0, limit);

  const chartHeight = Math.max(220, sorted.length * 34);

  if (sorted.length === 0) {
    return <div className="flex items-center justify-center h-[220px] text-sm text-slate-400 font-medium">Sem dados para o período selecionado</div>;
  }

  return (
    <ResponsiveContainer width="100%" height={chartHeight}>
      <BarChart
        layout="vertical"
        onClick={(e: any) => { if (e && e.activeLabel) onOpenModal?.(`CONF - ${e.activeLabel}`); }}
        data={sorted}
        margin={{ top: 0, right: 70, left: 0, bottom: 0 }}
      >
        <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e2e8f0" />
        <XAxis type="number" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#64748b' }} allowDecimals={false} />
        <YAxis
          dataKey="name"
          type="category"
          axisLine={false}
          tickLine={false}
          tick={{ fontSize: 11, fill: '#475569', fontWeight: 600 }}
          width={150}
          interval={0}
        />
        <Tooltip cursor={{ fill: '#f8fafc' }} content={<ConferenteTooltip />} />
        <Bar dataKey="aprovados" name="Aprovados" stackId="a" fill="#16a34a" barSize={18} style={{ cursor: onOpenModal ? 'pointer' : 'default' }}>
          <LabelList dataKey="aprovados" position="center" fill="#ffffff" fontSize={11} style={{ fontWeight: 'bold' }} formatter={(v: any) => v > 0 ? v : ''} />
        </Bar>
        <Bar dataKey="recusados" name="Recusados" stackId="a" fill="#dc2626" barSize={18} radius={[0, 4, 4, 0]} style={{ cursor: onOpenModal ? 'pointer' : 'default' }}>
          <LabelList dataKey="recusados" position="center" fill="#ffffff" fontSize={11} style={{ fontWeight: 'bold' }} formatter={(v: any) => v > 0 ? v : ''} />
          <LabelList dataKey="pct" position="right" fill="#64748b" fontSize={11} style={{ fontWeight: 500 }} formatter={(v: any) => `${v}% aprov.`} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
};

const PodioRankingConferentes = ({ data, onOpenModal }: { data: any; onOpenModal?: any }) => {
  const [statusFilter, setStatusFilter] = useState<'aprovados' | 'recusados' | 'todos'>('aprovados');
  const [cdFilter, setCdFilter] = useState<'geral' | 'es' | 'pb' | 'to'>('geral');
  const [searchQuery, setSearchQuery] = useState('');

  // 1. Obter lista base de conferentes pelo CD selecionado
  const baseList = useMemo(() => {
    if (cdFilter === 'es') return data.charts?.conferentesES || [];
    if (cdFilter === 'pb') return data.charts?.conferentesPB || [];
    if (cdFilter === 'to') return data.charts?.conferentesTO || [];
    return data.charts?.conferentesGeral || [];
  }, [cdFilter, data]);

  // 2. Mapear e calcular quantidades de acordo com o status selecionado
  const rankedConferentes = useMemo(() => {
    return (baseList || [])
      .map((c: any) => {
        let qtd = 0;
        let subtitulo = '';

        if (statusFilter === 'aprovados') {
          // Nos chamados APROVADOS: apenas motivos específicos de erro de conferência
          qtd = Number(c.aprovadosMotivoConferente) || 0;
          subtitulo = 'Erros de Conferência';
        } else if (statusFilter === 'recusados') {
          // Nos chamados RECUSADOS: chamados recusados/improcedentes
          qtd = Number(c.recusados) || 0;
          subtitulo = 'Chamados Recusados';
        } else {
          // TODOS
          qtd = (Number(c.aprovados) || 0) + (Number(c.recusados) || 0);
          subtitulo = 'Total Auditados';
        }

        return {
          ...c,
          qtd,
          subtitulo,
          valAprovadoMotivo: Number(c.valAprovadoMotivo) || 0,
        };
      })
      .filter((c: any) => {
        if (c.qtd <= 0) return false;
        if (searchQuery.trim()) {
          return c.name.toLowerCase().includes(searchQuery.toLowerCase());
        }
        return true;
      })
      .sort((a: any, b: any) => b.qtd - a.qtd);
  }, [baseList, statusFilter, searchQuery]);

  // Total da métrica atual
  const totalQtdRanking = useMemo(() => {
    return rankedConferentes.reduce((acc: number, item: any) => acc + item.qtd, 0);
  }, [rankedConferentes]);

  // Pódio: 1º, 2º e 3º Lugar
  const first = rankedConferentes[0] || null;
  const second = rankedConferentes[1] || null;
  const third = rankedConferentes[2] || null;
  const leaderboard = rankedConferentes.slice(3);

  const handleConferenteClick = (confName: string) => {
    if (!onOpenModal) return;
    if (statusFilter === 'aprovados') {
      onOpenModal(`CONF_APROVADOS - ${confName}`);
    } else if (statusFilter === 'recusados') {
      onOpenModal(`CONF_RECUSADOS - ${confName}`);
    } else {
      onOpenModal(`CONF - ${confName}`);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {/* BARRA DE CONTROLES E FILTROS */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200/70 shadow-[0_2px_10px_rgba(0,0,0,0.03)] flex flex-wrap items-center justify-between gap-4">
        {/* Filtro de Status (Aprovados vs Recusados vs Todos) */}
        <div className="flex items-center gap-1.5 bg-slate-100/80 p-1 rounded-xl border border-slate-200/60">
          <button
            onClick={() => setStatusFilter('aprovados')}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              statusFilter === 'aprovados'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Aprovados (Erros de Conferência)</span>
          </button>
          <button
            onClick={() => setStatusFilter('recusados')}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              statusFilter === 'recusados'
                ? 'bg-rose-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
            }`}
          >
            <XCircle className="w-3.5 h-3.5" />
            <span>Recusados (Improcedentes)</span>
          </button>
          <button
            onClick={() => setStatusFilter('todos')}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              statusFilter === 'todos'
                ? 'bg-slate-800 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/50'
            }`}
          >
            <UserCheck className="w-3.5 h-3.5" />
            <span>Todos</span>
          </button>
        </div>

        {/* Filtro de CD */}
        <div className="flex items-center gap-1.5 bg-slate-100/80 p-1 rounded-xl border border-slate-200/60">
          <button
            onClick={() => setCdFilter('geral')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              cdFilter === 'geral'
                ? 'bg-white text-emerald-800 shadow-xs border border-slate-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Visão Geral
          </button>
          <button
            onClick={() => setCdFilter('es')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              cdFilter === 'es'
                ? 'bg-white text-emerald-800 shadow-xs border border-slate-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            CD Espírito Santo
          </button>
          <button
            onClick={() => setCdFilter('pb')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              cdFilter === 'pb'
                ? 'bg-white text-emerald-800 shadow-xs border border-slate-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            CD Paraíba
          </button>
          <button
            onClick={() => setCdFilter('to')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              cdFilter === 'to'
                ? 'bg-white text-emerald-800 shadow-xs border border-slate-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            CD Tocantins
          </button>
        </div>

        {/* Campo de Busca */}
        <div className="relative min-w-[220px]">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Buscar conferente..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 outline-none"
          />
        </div>
      </div>

      {/* REGRAS EXPLICATIVAS DO FILTRO SELECIONADO */}
      {statusFilter === 'aprovados' && (
        <div className="bg-emerald-50/70 border border-emerald-200/80 rounded-xl p-3.5 text-xs text-emerald-900 flex items-start gap-2.5">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          <div>
            <span className="font-bold">Regra de Filtro (Chamados Aprovados):</span>
            <span className="ml-1 text-emerald-800">
              Contabilizando apenas os chamados aprovados com motivos de erro de conferência (<i>"Conferente não inseriu o produto"</i>, <i>"Conferente não estava na mesa"</i>, <i>"Etiqueta diferente do produto físico"</i>, <i>"Mesma ref / numeração diferente"</i>).
            </span>
          </div>
        </div>
      )}

      {/* CARDS DE PÓDIO VISUAL */}
      <div className="bg-gradient-to-b from-slate-50/80 to-slate-100/60 p-6 rounded-2xl border border-slate-200/80 shadow-[0_2px_10px_rgba(0,0,0,0.03)]">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              🏆 Ranking de Conferentes (Pódio)
            </h3>
            <p className="text-xs text-slate-500">
              Conferentes com maior volume no critério selecionado
            </p>
          </div>
          <div className="px-3 py-1 bg-white rounded-full border border-slate-200 text-xs font-semibold text-slate-700 shadow-2xs">
            Total no Ranking: <span className="font-extrabold text-emerald-700">{totalQtdRanking}</span>
          </div>
        </div>

        {rankedConferentes.length === 0 ? (
          <div className="flex items-center justify-center h-48 text-sm text-slate-400 font-medium">
            Nenhum conferente encontrado para o filtro selecionado.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-end max-w-4xl mx-auto pt-4 pb-2">
            {/* 🥈 2º LUGAR (ESQUERDA) */}
            <div className="order-2 md:order-1 flex flex-col items-center">
              {second ? (
                <div
                  onClick={() => handleConferenteClick(second.name)}
                  className="w-full bg-white rounded-2xl border border-slate-200/90 shadow-sm p-4 flex flex-col items-center hover:border-slate-400 hover:shadow-md transition-all cursor-pointer group relative pt-7"
                >
                  <span className="absolute -top-3.5 px-3 py-0.5 bg-gradient-to-r from-slate-400 to-slate-500 text-white font-black text-xs rounded-full shadow-xs uppercase tracking-wider flex items-center gap-1">
                    🥈 2º Lugar
                  </span>
                  <div className="w-14 h-14 rounded-full bg-slate-100 border-2 border-slate-300 text-slate-700 font-black text-lg flex items-center justify-center shadow-xs group-hover:scale-105 transition-transform mb-2">
                    {second.name.slice(0, 2).toUpperCase()}
                  </div>
                  <h4 className="font-bold text-slate-800 text-sm text-center truncate max-w-[160px]" title={second.name}>
                    {second.name}
                  </h4>
                  <p className="text-[11px] text-slate-500 mb-3">{second.subtitulo}</p>
                  
                  <div className="w-full bg-slate-100/80 rounded-xl p-2.5 flex flex-col items-center">
                    <span className="text-xl font-extrabold text-slate-800">{second.qtd}</span>
                    <span className="text-[10px] text-slate-500 font-medium">chamados ({totalQtdRanking > 0 ? Math.round((second.qtd / totalQtdRanking) * 100) : 0}%)</span>
                  </div>
                </div>
              ) : (
                <div className="w-full h-44 bg-slate-100/50 rounded-2xl border border-dashed border-slate-200 flex items-center justify-center text-xs text-slate-400">
                  Sem 2º Lugar
                </div>
              )}
              <div className="w-full h-16 bg-gradient-to-t from-slate-200/80 to-slate-100 rounded-b-2xl mt-1 border-t border-slate-300/60 flex items-center justify-center font-black text-slate-400 text-sm">
                2º
              </div>
            </div>

            {/* 🥇 1º LUGAR (CENTRO - MAIS ALTO) */}
            <div className="order-1 md:order-2 flex flex-col items-center">
              {first ? (
                <div
                  onClick={() => handleConferenteClick(first.name)}
                  className="w-full bg-gradient-to-b from-amber-50/90 via-white to-emerald-50/40 rounded-2xl border-2 border-amber-400/80 shadow-md p-5 flex flex-col items-center hover:border-amber-500 hover:shadow-lg transition-all cursor-pointer group relative pt-8"
                >
                  <span className="absolute -top-4 px-4 py-1 bg-gradient-to-r from-amber-500 via-yellow-500 to-amber-500 text-white font-black text-xs rounded-full shadow-md uppercase tracking-wider flex items-center gap-1">
                    👑 1º LUGAR
                  </span>
                  <div className="w-16 h-16 rounded-full bg-gradient-to-tr from-amber-400 to-yellow-300 text-amber-950 font-black text-xl flex items-center justify-center shadow-md ring-4 ring-amber-300/50 group-hover:scale-105 transition-transform mb-2">
                    {first.name.slice(0, 2).toUpperCase()}
                  </div>
                  <h4 className="font-extrabold text-slate-900 text-base text-center truncate max-w-[180px]" title={first.name}>
                    {first.name}
                  </h4>
                  <p className="text-[11px] text-amber-700 font-semibold mb-3">{first.subtitulo}</p>
                  
                  <div className="w-full bg-emerald-600 text-white rounded-xl p-3 flex flex-col items-center shadow-xs">
                    <span className="text-2xl font-black">{first.qtd}</span>
                    <span className="text-[11px] text-emerald-100 font-bold">chamados ({totalQtdRanking > 0 ? Math.round((first.qtd / totalQtdRanking) * 100) : 0}%)</span>
                  </div>
                </div>
              ) : (
                <div className="w-full h-52 bg-slate-100/50 rounded-2xl border border-dashed border-slate-200 flex items-center justify-center text-xs text-slate-400">
                  Sem 1º Lugar
                </div>
              )}
              <div className="w-full h-24 bg-gradient-to-t from-amber-200/80 to-amber-100 rounded-b-2xl mt-1 border-t border-amber-300 flex items-center justify-center font-black text-amber-700/80 text-lg">
                1º
              </div>
            </div>

            {/* 🥉 3º LUGAR (DIREITA) */}
            <div className="order-3 flex flex-col items-center">
              {third ? (
                <div
                  onClick={() => handleConferenteClick(third.name)}
                  className="w-full bg-white rounded-2xl border border-slate-200/90 shadow-sm p-4 flex flex-col items-center hover:border-amber-600/50 hover:shadow-md transition-all cursor-pointer group relative pt-7"
                >
                  <span className="absolute -top-3.5 px-3 py-0.5 bg-gradient-to-r from-amber-700 to-amber-800 text-white font-black text-xs rounded-full shadow-xs uppercase tracking-wider flex items-center gap-1">
                    🥉 3º Lugar
                  </span>
                  <div className="w-14 h-14 rounded-full bg-amber-100 text-amber-900 font-black text-lg flex items-center justify-center shadow-xs group-hover:scale-105 transition-transform mb-2">
                    {third.name.slice(0, 2).toUpperCase()}
                  </div>
                  <h4 className="font-bold text-slate-800 text-sm text-center truncate max-w-[160px]" title={third.name}>
                    {third.name}
                  </h4>
                  <p className="text-[11px] text-slate-500 mb-3">{third.subtitulo}</p>
                  
                  <div className="w-full bg-slate-100/80 rounded-xl p-2.5 flex flex-col items-center">
                    <span className="text-xl font-extrabold text-slate-800">{third.qtd}</span>
                    <span className="text-[10px] text-slate-500 font-medium">chamados ({totalQtdRanking > 0 ? Math.round((third.qtd / totalQtdRanking) * 100) : 0}%)</span>
                  </div>
                </div>
              ) : (
                <div className="w-full h-44 bg-slate-100/50 rounded-2xl border border-dashed border-slate-200 flex items-center justify-center text-xs text-slate-400">
                  Sem 3º Lugar
                </div>
              )}
              <div className="w-full h-12 bg-gradient-to-t from-amber-100/80 to-slate-100 rounded-b-2xl mt-1 border-t border-amber-200 flex items-center justify-center font-black text-amber-800/60 text-sm">
                3º
              </div>
            </div>
          </div>
        )}
      </div>

      {/* LEADERBOARD DAS DEMAIS POSIÇÕES (4º LUGAR EM DIANTE) */}
      {leaderboard.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200/70 shadow-[0_2px_10px_rgba(0,0,0,0.03)] p-5">
          <h4 className="text-sm font-bold text-slate-800 mb-3 pb-2 border-b border-slate-100 flex items-center justify-between">
            <span>Demais Conferentes no Ranking</span>
            <span className="text-xs font-normal text-slate-400">Clique para ver os chamados</span>
          </h4>
          <div className="divide-y divide-slate-100">
            {leaderboard.map((item: any, idx: number) => {
              const pos = idx + 4;
              const maxQtd = first?.qtd || 1;
              const pctBar = Math.min(100, Math.round((item.qtd / maxQtd) * 100));

              return (
                <div
                  key={item.name || idx}
                  onClick={() => handleConferenteClick(item.name)}
                  className="py-3 px-3 hover:bg-slate-50 rounded-xl transition-colors cursor-pointer flex items-center justify-between gap-4 group"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <span className="w-7 h-7 rounded-lg bg-slate-100 font-bold text-slate-600 text-xs flex items-center justify-center shrink-0">
                      #{pos}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-slate-800 text-xs truncate group-hover:text-emerald-700 transition-colors">
                        {item.name}
                      </p>
                      <div className="w-full max-w-[200px] h-1.5 bg-slate-100 rounded-full mt-1 overflow-hidden">
                        <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${pctBar}%` }} />
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span className="px-3 py-1 bg-emerald-50 text-emerald-800 border border-emerald-200/60 rounded-full font-extrabold text-xs">
                      {item.qtd} chamados
                    </span>
                    <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-emerald-600 transition-colors" />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

const AbaConferentes = ({ mode, data, onOpenModal }: { mode: 'geral'; data: any; onOpenModal?: any }) => {
  return <PodioRankingConferentes data={data} onOpenModal={onOpenModal} />;
};

const CustomTooltipMotivo = ({ active, payload, totalChamados }: any) => {
  if (!active || !payload || !payload.length) return null;
  const item = payload[0]?.payload;
  if (!item) return null;
  const pct = totalChamados > 0 ? ((item.qtd / totalChamados) * 100).toFixed(1).replace('.', ',') : '0,0';

  return (
    <div className="bg-slate-900/95 text-white p-3 rounded-xl shadow-xl text-xs border border-slate-700/60 max-w-xs">
      <p className="font-bold text-emerald-300 border-b border-slate-700/80 pb-1.5 mb-2 break-words">
        {item.name}
      </p>
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-300">Total de chamados:</span>
          <span className="font-bold text-white">{formatNum(item.qtd)} ({pct}%)</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-emerald-400">Aprovados:</span>
          <span className="font-semibold">{formatNum(item.aprovados || 0)}</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-rose-400">Recusados:</span>
          <span className="font-semibold">{formatNum(item.recusados || 0)}</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-300">Valor aprovado:</span>
          <span className="font-semibold text-emerald-300">{formatCurrency(item.valAprovado || 0)}</span>
        </div>
      </div>
      <p className="text-[10px] text-slate-400 mt-2 italic">Clique para ver os chamados deste motivo.</p>
    </div>
  );
};

const AbaMotivos = ({ data, onOpenModal }: { data: any; onOpenModal: (type: string, customData?: any[]) => void }) => {
  const [buscaMotivo, setBuscaMotivo] = useState('');
  const motivosAll: any[] = data?.charts?.motivosData || [];
  const totalChamados = Number(data?.kpis?.totalChamados || 0);
  const semMotivoQtd = Number(data?.kpis?.semMotivoQtd || 0);
  const totalComMotivoQtd = Number(data?.kpis?.totalComMotivoQtd || 0);

  const motivosFiltrados = useMemo(() => {
    const q = buscaMotivo.trim().toLowerCase();
    if (!q) return motivosAll;
    return motivosAll.filter((m) => String(m.name || '').toLowerCase().includes(q));
  }, [motivosAll, buscaMotivo]);

  const topChartData = useMemo(() => {
    return motivosAll.slice(0, 10).map((m) => ({
      ...m,
      shortName: m.name.length > 34 ? `${m.name.slice(0, 32)}...` : m.name,
    }));
  }, [motivosAll]);

  const principalMotivo = motivosAll[0];

  const abrirMotivo = (motivoNome: string) => {
    if (!motivoNome) return;
    onOpenModal(`MOTIVO - ${motivoNome}`);
  };

  return (
    <div className="flex flex-col gap-5">
      {/* KPIs de Motivos */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          title="Chamados com Motivo"
          value={formatNum(totalComMotivoQtd)}
          subtitle={totalChamados > 0 ? `${((totalComMotivoQtd / totalChamados) * 100).toFixed(1).replace('.', ',')}% do total filtrado` : 'No período'}
          icon={Tag}
          colorClass="emerald"
        />
        <KpiCard
          title="Motivos Distintos"
          value={formatNum(motivosAll.length)}
          subtitle="Motivos registrados no filtro"
          icon={ListTodo}
          colorClass="indigo"
        />
        <KpiCard
          onClick={principalMotivo ? () => abrirMotivo(principalMotivo.name) : undefined}
          title="Motivo Mais Frequente"
          value={principalMotivo ? formatNum(principalMotivo.qtd) : '0'}
          subtitle={principalMotivo ? principalMotivo.name : 'Sem motivo registrado'}
          icon={Activity}
          colorClass="amber"
        />
        <KpiCard
          onClick={semMotivoQtd > 0 ? () => abrirMotivo('Sem motivo informado') : undefined}
          title="Sem Motivo Informado"
          value={formatNum(semMotivoQtd)}
          subtitle={semMotivoQtd > 0 ? 'Clique para visualizar chamados' : 'Todos preenchidos'}
          icon={AlertCircle}
          colorClass="slate"
        />
      </div>

      {/* Gráfico + Tabela Clicável */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <ChartCard
          title="Top 10 Motivos (Total de Chamados)"
          desc="Clique na barra ou no motivo para abrir os chamados relacionados"
        >
          {topChartData.length === 0 ? (
            <div className="flex items-center justify-center h-[320px] text-xs text-slate-400">
              Nenhum chamado com motivo informado no filtro atual.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={Math.max(300, topChartData.length * 36 + 30)}>
              <BarChart
                layout="vertical"
                data={topChartData}
                margin={{ top: 8, right: 68, left: 8, bottom: 8 }}
                onClick={(e: any) => {
                  const idx = e?.activeTooltipIndex;
                  const clicked =
                    (typeof idx === 'number' && topChartData[idx]?.name) ||
                    e?.activePayload?.[0]?.payload?.name;
                  if (clicked) abrirMotivo(clicked);
                }}
              >
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e2e8f0" />
                <XAxis type="number" hide />
                <YAxis
                  dataKey="shortName"
                  type="category"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 11, fill: '#334155', fontWeight: 600 }}
                  width={180}
                  style={{ cursor: 'pointer' }}
                  onClick={(val: any) => {
                    const row = topChartData.find((m) => m.shortName === val?.value || m.name === val?.value);
                    if (row?.name) abrirMotivo(row.name);
                  }}
                />
                <Tooltip
                  cursor={{ fill: '#f0fdf4' }}
                  content={<CustomTooltipMotivo totalChamados={totalChamados} />}
                />
                <Bar
                  dataKey="qtd"
                  name="Chamados"
                  fill="#059669"
                  radius={[0, 6, 6, 0]}
                  barSize={22}
                  style={{ cursor: 'pointer' }}
                  onClick={(barData: any) => {
                    const nome = barData?.name || barData?.payload?.name;
                    if (nome) abrirMotivo(nome);
                  }}
                >
                  <LabelList
                    dataKey="qtd"
                    position="right"
                    fill="#334155"
                    fontSize={11}
                    fontWeight="bold"
                    formatter={(val: any) => {
                      const n = Number(val || 0);
                      const pct = totalChamados > 0 ? Math.round((n / totalChamados) * 100) : 0;
                      return `${n} (${pct}%)`;
                    }}
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        <ChartCard
          title="Chamados por Motivo (Detalhamento Completo)"
          desc="Clique em qualquer motivo abaixo para abrir os chamados relacionados"
          onDownloadExcel={() => {
            const rows = [
              ...motivosAll.map((m) => ({
                Motivo: m.name,
                'Total de Chamados': m.qtd,
                '% do Total': totalChamados > 0 ? Number(((m.qtd / totalChamados) * 100).toFixed(1)) : 0,
                Aprovados: m.aprovados || 0,
                Recusados: m.recusados || 0,
                Pendentes: m.pendentes || 0,
                'Valor Aprovado': m.valAprovado || 0,
              })),
              ...(semMotivoQtd > 0
                ? [{
                    Motivo: 'Sem motivo informado',
                    'Total de Chamados': semMotivoQtd,
                    '% do Total': totalChamados > 0 ? Number(((semMotivoQtd / totalChamados) * 100).toFixed(1)) : 0,
                    Aprovados: '',
                    Recusados: '',
                    Pendentes: '',
                    'Valor Aprovado': '',
                  }]
                : []),
            ];
            exportToExcel(rows, {
              filename: `Chamados_por_Motivo_${new Date().toISOString().slice(0, 10)}.xlsx`,
              sheetName: 'Motivos',
            });
          }}
        >
          <div className="space-y-3">
            <div className="relative">
              <input
                type="text"
                value={buscaMotivo}
                onChange={(e) => setBuscaMotivo(e.target.value)}
                placeholder="Filtrar motivo..."
                className="w-full rounded-xl border border-slate-200 bg-white pl-3.5 pr-9 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>

            <div className="overflow-x-auto max-h-[360px] rounded-xl border border-slate-200/70">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50/90 text-slate-500 uppercase text-[10px] font-semibold tracking-wider sticky top-0 z-10 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3">Motivo</th>
                    <th className="px-3 py-3 text-center whitespace-nowrap">Total</th>
                    <th className="px-3 py-3 text-center whitespace-nowrap">%</th>
                    <th className="px-3 py-3 text-center whitespace-nowrap">Aprov.</th>
                    <th className="px-3 py-3 text-center whitespace-nowrap">Recus.</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">Val. Aprovado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {motivosFiltrados.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                        Nenhum motivo encontrado para o filtro informado.
                      </td>
                    </tr>
                  ) : (
                    motivosFiltrados.map((m, idx) => {
                      const pct = totalChamados > 0 ? ((m.qtd / totalChamados) * 100).toFixed(1).replace('.', ',') : '0,0';
                      return (
                        <tr
                          key={`${m.name}-${idx}`}
                          onClick={() => abrirMotivo(m.name)}
                          title="Clique para ver os chamados deste motivo"
                          className="hover:bg-emerald-50/50 transition-colors cursor-pointer"
                        >
                          <td className="px-4 py-3 font-medium text-slate-800">
                            <span className="line-clamp-2" title={m.name}>{m.name}</span>
                          </td>
                          <td className="px-3 py-3 text-center whitespace-nowrap">
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200/60">
                              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                              {formatNum(m.qtd)}
                            </span>
                          </td>
                          <td className="px-3 py-3 text-center text-slate-600 font-semibold whitespace-nowrap">{pct}%</td>
                          <td className="px-3 py-3 text-center text-emerald-700 font-semibold whitespace-nowrap">{formatNum(m.aprovados || 0)}</td>
                          <td className="px-3 py-3 text-center text-rose-600 font-semibold whitespace-nowrap">{formatNum(m.recusados || 0)}</td>
                          <td className="px-4 py-3 text-right font-semibold text-slate-700 whitespace-nowrap">{formatCurrency(m.valAprovado || 0)}</td>
                        </tr>
                      );
                    })
                  )}
                  {semMotivoQtd > 0 && (!buscaMotivo.trim() || 'sem motivo informado'.includes(buscaMotivo.trim().toLowerCase())) && (
                    <tr
                      onClick={() => abrirMotivo('Sem motivo informado')}
                      title="Clique para ver chamados sem motivo informado"
                      className="hover:bg-slate-100/70 transition-colors cursor-pointer bg-slate-50/50"
                    >
                      <td className="px-4 py-3 font-medium text-slate-500 italic">Sem motivo informado</td>
                      <td className="px-3 py-3 text-center whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                          {formatNum(semMotivoQtd)}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-center text-slate-500 font-semibold whitespace-nowrap">
                        {totalChamados > 0 ? `${((semMotivoQtd / totalChamados) * 100).toFixed(1).replace('.', ',')}%` : '0,0%'}
                      </td>
                      <td className="px-3 py-3 text-center text-slate-400">—</td>
                      <td className="px-3 py-3 text-center text-slate-400">—</td>
                      <td className="px-4 py-3 text-right text-slate-400">—</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </ChartCard>
      </div>
    </div>
  );
};

const CustomTooltipGatoContagem = ({ active, payload, totalChamados, itemLabel }: any) => {
  if (!active || !payload || !payload.length) return null;
  const item = payload[0]?.payload;
  if (!item) return null;
  const pct = totalChamados > 0 ? ((item.qtd / totalChamados) * 100).toFixed(1).replace('.', ',') : '0,0';

  return (
    <div className="bg-slate-900/95 text-white p-3 rounded-xl shadow-xl text-xs border border-slate-700/60 max-w-xs">
      <p className="font-bold text-emerald-300 border-b border-slate-700/80 pb-1.5 mb-2 break-words">
        {item.name}
      </p>
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-300">Qtd. de gatos:</span>
          <span className="font-bold text-white">{formatNum(item.qtd)} ({pct}%)</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-300">Valor acumulado:</span>
          <span className="font-semibold text-emerald-300">{formatCurrency(item.valorTotal || 0)}</span>
        </div>
      </div>
      <p className="text-[10px] text-slate-400 mt-2 italic">Clique para abrir os chamados deste {itemLabel}.</p>
    </div>
  );
};

const GatoRankingSection = ({
  tituloChart,
  descChart,
  tituloTabela,
  colHeader,
  placeholderBusca,
  emptyLabel,
  itemLabel,
  barColor,
  items,
  semQtd,
  semValor,
  semLabel,
  totalChamados,
  onSelectItem,
  excelFilename,
}: {
  tituloChart: string;
  descChart: string;
  tituloTabela: string;
  colHeader: string;
  placeholderBusca: string;
  emptyLabel: string;
  itemLabel: string;
  barColor: string;
  items: Array<{ name: string; qtd: number; valorTotal: number }>;
  semQtd: number;
  semValor: number;
  semLabel: string;
  totalChamados: number;
  onSelectItem: (name: string) => void;
  excelFilename: string;
}) => {
  const [busca, setBusca] = useState('');
  const top10 = items.slice(0, 10);

  const filtrados = useMemo(() => {
    const q = busca.trim().toLowerCase();
    if (!q) return items;
    return items.filter((it) => it.name.toLowerCase().includes(q));
  }, [items, busca]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <ChartCard
        title={tituloChart}
        desc={descChart}
        span={1}
      >
        {top10.length === 0 ? (
          <div className="h-72 flex items-center justify-center text-xs text-slate-400 font-medium">
            {emptyLabel}
          </div>
        ) : (
          <ResponsiveContainer width="100%" height={Math.max(300, top10.length * 36)}>
            <BarChart
              layout="vertical"
              data={top10}
              margin={{ top: 5, right: 65, left: 10, bottom: 5 }}
              onClick={(state: any) => {
                const nome = state?.activePayload?.[0]?.payload?.name;
                if (nome) onSelectItem(nome);
              }}
            >
              <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e2e8f0" />
              <XAxis type="number" hide domain={[0, (dataMax: number) => Math.max(1, Math.ceil(dataMax * 1.18))]} />
              <YAxis
                dataKey="name"
                type="category"
                axisLine={false}
                tickLine={false}
                width={175}
                tick={{ fontSize: 11, fill: '#334155', fontWeight: 500 }}
                tickFormatter={(val: any) => {
                  const s = String(val || '');
                  return s.length > 26 ? `${s.slice(0, 26)}...` : s;
                }}
              />
              <Tooltip
                cursor={{ fill: '#f1f5f9' }}
                content={<CustomTooltipGatoContagem totalChamados={totalChamados} itemLabel={itemLabel} />}
              />
              <Bar
                dataKey="qtd"
                name="Qtd. Gatos"
                fill={barColor}
                radius={[0, 6, 6, 0]}
                barSize={22}
                style={{ cursor: 'pointer' }}
                onClick={(barData: any) => {
                  const nome = barData?.name || barData?.payload?.name;
                  if (nome) onSelectItem(nome);
                }}
              >
                <LabelList
                  dataKey="qtd"
                  position="right"
                  fill="#334155"
                  fontSize={11}
                  fontWeight="bold"
                  formatter={(val: any) => {
                    const n = Number(val || 0);
                    const pct = totalChamados > 0 ? Math.round((n / totalChamados) * 100) : 0;
                    return `${n} (${pct}%)`;
                  }}
                />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        )}
      </ChartCard>

      <ChartCard
        title={tituloTabela}
        desc={`Clique em qualquer linha para abrir os chamados por ${itemLabel}`}
        onDownloadExcel={() => {
          const rows = [
            ...items.map((it) => ({
              [colHeader]: it.name,
              'Quantidade de Gatos': it.qtd,
              '% do Total': totalChamados > 0 ? Number(((it.qtd / totalChamados) * 100).toFixed(1)) : 0,
              'Valor Total': it.valorTotal || 0,
            })),
            ...(semQtd > 0
              ? [{
                  [colHeader]: semLabel,
                  'Quantidade de Gatos': semQtd,
                  '% do Total': totalChamados > 0 ? Number(((semQtd / totalChamados) * 100).toFixed(1)) : 0,
                  'Valor Total': semValor || 0,
                }]
              : []),
          ];
          exportToExcel(rows, {
            filename: `${excelFilename}_${new Date().toISOString().slice(0, 10)}.xlsx`,
            sheetName: colHeader,
          });
        }}
      >
        <div className="space-y-3">
          <div className="relative">
            <input
              type="text"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder={placeholderBusca}
              className="w-full rounded-xl border border-slate-200 bg-white pl-3.5 pr-9 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            />
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          <div className="overflow-x-auto max-h-[360px] rounded-xl border border-slate-200/70">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50/90 text-slate-500 uppercase text-[10px] font-semibold tracking-wider sticky top-0 z-10 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">{colHeader}</th>
                  <th className="px-3 py-3 text-center whitespace-nowrap">Qtd. Gatos</th>
                  <th className="px-3 py-3 text-center whitespace-nowrap">%</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">Valor Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {filtrados.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-slate-400">
                      {emptyLabel}
                    </td>
                  </tr>
                ) : (
                  filtrados.map((it, idx) => {
                    const pct = totalChamados > 0 ? ((it.qtd / totalChamados) * 100).toFixed(1).replace('.', ',') : '0,0';
                    return (
                      <tr
                        key={`${it.name}-${idx}`}
                        onClick={() => onSelectItem(it.name)}
                        title={`Clique para ver os chamados de ${it.name}`}
                        className="hover:bg-emerald-50/50 transition-colors cursor-pointer"
                      >
                        <td className="px-4 py-3 font-medium text-slate-800">
                          <span className="line-clamp-2" title={it.name}>{it.name}</span>
                        </td>
                        <td className="px-3 py-3 text-center whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200/60">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                            {formatNum(it.qtd)}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-center text-slate-600 font-semibold whitespace-nowrap">{pct}%</td>
                        <td className="px-4 py-3 text-right font-semibold text-slate-700 whitespace-nowrap">{formatCurrency(it.valorTotal || 0)}</td>
                      </tr>
                    );
                  })
                )}
                {semQtd > 0 && (!busca.trim() || semLabel.toLowerCase().includes(busca.trim().toLowerCase())) && (
                  <tr
                    onClick={() => onSelectItem(semLabel)}
                    title={`Clique para ver chamados em "${semLabel}"`}
                    className="hover:bg-slate-100/70 transition-colors cursor-pointer bg-slate-50/50"
                  >
                    <td className="px-4 py-3 font-medium text-slate-500 italic">{semLabel}</td>
                    <td className="px-3 py-3 text-center whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                        {formatNum(semQtd)}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-center text-slate-500 font-semibold whitespace-nowrap">
                      {totalChamados > 0 ? `${((semQtd / totalChamados) * 100).toFixed(1).replace('.', ',')}%` : '0,0%'}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-500 whitespace-nowrap">{formatCurrency(semValor || 0)}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </ChartCard>
    </div>
  );
};

const AbaGatoIndicadores = ({ data, onOpenModal }: { data: any; onOpenModal: (type: string, customData?: any[]) => void }) => {
  const fornecedoresAll: any[] = data?.charts?.gatoFornecedoresData || [];
  const separadoresAll: any[] = data?.charts?.gatoSeparadoresData || [];
  const totalChamados = Number(data?.kpis?.totalChamados || 0);
  const semFornecedorQtd = Number(data?.kpis?.semFornecedorQtd || 0);
  const semFornecedorValor = Number(data?.kpis?.semFornecedorValor || 0);
  const totalComFornecedorQtd = Number(data?.kpis?.totalComFornecedorQtd || 0);
  const semSeparadorQtd = Number(data?.kpis?.semSeparadorQtd || 0);
  const semSeparadorValor = Number(data?.kpis?.semSeparadorValor || 0);
  const totalComSeparadorQtd = Number(data?.kpis?.totalComSeparadorQtd || 0);

  const fornecedorLider = fornecedoresAll[0];
  const separadorLider = separadoresAll[0];

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          title="Com Fornecedor"
          value={formatNum(totalComFornecedorQtd)}
          subtitle={`${fornecedoresAll.length} fornecedor(es) distinto(s)`}
          icon={Package}
          colorClass="emerald"
        />
        <KpiCard
          title="Sem Fornecedor"
          value={formatNum(semFornecedorQtd)}
          subtitle="Clique para consultar chamados"
          icon={AlertCircle}
          colorClass="amber"
          onClick={() => onOpenModal('GATO_FORNECEDOR - Sem fornecedor informado')}
        />
        <KpiCard
          title="Com Cód. Separador"
          value={formatNum(totalComSeparadorQtd)}
          subtitle={`${separadoresAll.length} código(s) distinto(s)`}
          icon={Tag}
          colorClass="blue"
        />
        <KpiCard
          title="Líder (Fornecedor / Separador)"
          value={fornecedorLider ? `${fornecedorLider.qtd} gatos` : (separadorLider ? `${separadorLider.qtd} gatos` : '0 gatos')}
          subtitle={fornecedorLider?.name || separadorLider?.name || 'Sem registros no período'}
          icon={Target}
          colorClass="indigo"
          disableTruncate={false}
          onClick={fornecedorLider ? () => onOpenModal(`GATO_FORNECEDOR - ${fornecedorLider.name}`) : undefined}
        />
      </div>

      <GatoRankingSection
        tituloChart="Quantidade de Gatos por Fornecedor (Top 10)"
        descChart="Clique em uma barra para abrir os chamados daquele fornecedor"
        tituloTabela="Gatos por Fornecedor (Detalhamento Completo)"
        colHeader="Fornecedor"
        placeholderBusca="Filtrar fornecedor..."
        emptyLabel="Nenhum fornecedor localizado para os filtros aplicados."
        itemLabel="fornecedor"
        barColor="#059669"
        items={fornecedoresAll}
        semQtd={semFornecedorQtd}
        semValor={semFornecedorValor}
        semLabel="Sem fornecedor informado"
        totalChamados={totalChamados}
        onSelectItem={(nome) => onOpenModal(`GATO_FORNECEDOR - ${nome}`)}
        excelFilename="Gatos_por_Fornecedor"
      />

      <GatoRankingSection
        tituloChart="Quantidade de Gatos por Código do Separador (Top 10)"
        descChart="Clique em uma barra para abrir os chamados daquele código separador"
        tituloTabela="Gatos por Código do Separador (Detalhamento Completo)"
        colHeader="Código do Separador"
        placeholderBusca="Filtrar código separador..."
        emptyLabel="Nenhum código do separador localizado para os filtros aplicados."
        itemLabel="código separador"
        barColor="#0284c7"
        items={separadoresAll}
        semQtd={semSeparadorQtd}
        semValor={semSeparadorValor}
        semLabel="Sem código separador"
        totalChamados={totalChamados}
        onSelectItem={(codigo) => onOpenModal(`GATO_SEPARADOR - ${codigo}`)}
        excelFilename="Gatos_por_Codigo_Separador"
      />
    </div>
  );
};

const AbaReferenciasFornecedores = ({
  rawData,
  onOpenModal,
  tabela = 'faltas',
}: {
  rawData: any[];
  onOpenModal: (type: string, customData?: any[]) => void;
  tabela?: 'faltas' | 'recall' | 'gato';
}) => {
  const [searchTerm, setSearchTerm] = useState('');

  // 1) Filtro por Natureza:
  // No dashboard de recall, considera APENAS chamados cuja natureza seja "Recall".
  // Chamados de outras naturezas (Falta, Sobra, etc.) não entram em nenhum cálculo ou indicador.
  const isRecallContext = tabela === 'recall';

  const chamadosFiltradosPorNatureza = useMemo(() => {
    if (!rawData || !Array.isArray(rawData)) return [];

    return rawData.filter((item) => {
      if (!item) return false;
      const tipo = String(item.Tipo || item.tipo || '').trim().toUpperCase();
      const nat = String(item.natureza || item.Natureza || '').trim().toUpperCase();
      const aba = String(item.aba || item.Aba || '').trim().toUpperCase();

      const mentionsRecall = tipo.includes('RECALL') || nat.includes('RECALL') || aba.includes('RECALL');
      const mentionsFaltaOuSobra = (
        tipo.includes('FALTA') || tipo.includes('SOBRA') ||
        nat.includes('FALTA') || nat.includes('SOBRA') ||
        aba.includes('FALTA') || aba.includes('SOBRA')
      );

      if (isRecallContext) {
        // Se expressamente rotulado como Falta ou Sobra e não for Recall, descartar
        if (mentionsFaltaOuSobra && !mentionsRecall) return false;
        // No contexto de recall, aceita registros de recall
        return true;
      } else {
        // Se for contexto de faltas e sobras, descartar recalls puros
        if (mentionsRecall && !mentionsFaltaOuSobra) return false;
        return true;
      }
    });
  }, [rawData, isRecallContext]);

  // 2) Normalização do SKU:
  // Antes de agrupar, padroniza o código: trim, maiúsculas, remover espaços internos/extras.
  const normalizeSku = (val: any): string => {
    if (val === null || val === undefined) return '';
    return String(val)
      .trim()
      .toUpperCase()
      .replace(/\s+/g, '');
  };

  // 3) Validação de SKU:
  // Se for vazio, null, "-", "N/A" etc., NÃO é considerado referência válida.
  const isInvalidSku = (sku: string): boolean => {
    if (!sku) return true;
    const s = sku.trim().toUpperCase();
    if (!s) return true;

    const invalidSet = new Set([
      "-", "—", "–", "−", ".", "..", "...", "/", "\\",
      "N/A", "NA", "NULL", "UNDEFINED", "NONE",
      "SEMREFERENCIA", "SEMREFERÊNCIA", "SEMREFERENCIAESPECIFICADA", "SEMREFERÊNCIAESPECIFICADA",
      "OUTROS", "OUTRO", "SEMREF", "NÃOIDENTIFICADO", "NAOIDENTIFICADO",
      "0", "00", "000"
    ]);

    if (invalidSet.has(s)) return true;
    if (/^[-—–−_./\\\s]+$/.test(s)) return true;
    return false;
  };

  // Extrai referências únicas normalizadas de um chamado
  const extractSkusFromItem = (item: any): string[] => {
    const skus: string[] = [];

    // 1. Array de referências associadas
    const subRefs = item.chamados_gato_referencias || item.chamados_recall_referencias || item.chamados_referencias || item.referencias;
    if (Array.isArray(subRefs) && subRefs.length > 0) {
      subRefs.forEach((r: any) => {
        const raw = typeof r === 'object' && r !== null ? (r.referencia || r.Referencia || r.sku || r.SKU) : r;
        const norm = normalizeSku(raw);
        if (!isInvalidSku(norm) && !skus.includes(norm)) {
          skus.push(norm);
        }
      });
    }

    // 2. Se não encontrou nas subRefs, tentar campo texto 'referencia'/'Referencia'
    if (skus.length === 0) {
      const rawRef = String(item.referencia || item.Referencia || item.sku || item.SKU || '').trim();
      if (rawRef) {
        const parts = rawRef.split(/[,;\n/]+/);
        parts.forEach((p) => {
          const norm = normalizeSku(p);
          if (!isInvalidSku(norm) && !skus.includes(norm)) {
            skus.push(norm);
          }
        });
      }
    }

    return skus;
  };

  const refData = useMemo(() => {
    const map: Record<string, {
      refName: string;
      qtd: number;
      valorTotal: number;
      valorAprovado: number;
      valorPendente: number;
      valorRecusado: number;
      chamados: any[];
    }> = {};

    let totalChamadosGeral = 0;
    let totalValorGeral = 0;

    const semSkuChamados: any[] = [];
    let semSkuValor = 0;

    let comSkuValor = 0;

    chamadosFiltradosPorNatureza.forEach((item) => {
      totalChamadosGeral += 1;
      const val = parseValorNumeric(item[' Valor '] ?? item.valor ?? item['Valor']);
      totalValorGeral += val;

      const validSkus = extractSkusFromItem(item);

      // 3) Chamados sem SKU:
      // Se o chamado de recall não tiver SKU (vazio, null ou "-"), NÃO crie uma referência "-".
      // Exclua esses chamados do gráfico e dos indicadores de referência.
      if (validSkus.length === 0) {
        semSkuChamados.push(item);
        semSkuValor += val;
        return;
      }

      // Chamado com SKU válido:
      comSkuValor += val;
      const st = String(item['Status Chamado'] || item['Situação '] || item.status_chamado || '').toUpperCase();
      const splitVal = validSkus.length > 1 ? val / validSkus.length : val;

      validSkus.forEach((sku) => {
        if (!map[sku]) {
          map[sku] = {
            refName: sku,
            qtd: 0,
            valorTotal: 0,
            valorAprovado: 0,
            valorPendente: 0,
            valorRecusado: 0,
            chamados: [],
          };
        }

        map[sku].qtd += 1;
        map[sku].valorTotal += splitVal;
        map[sku].chamados.push(item);

        if (st.includes('APROVADO')) {
          map[sku].valorAprovado += splitVal;
        } else if (st.includes('RECUSADO')) {
          map[sku].valorRecusado += splitVal;
        } else {
          map[sku].valorPendente += splitVal;
        }
      });
    });

    const list = Object.values(map).sort((a, b) => b.valorTotal - a.valorTotal);
    const totalRefs = list.length;
    const top1 = list[0] || null;

    // Concentração Top 5: % que as 5 maiores referências representam sobre o montante válido
    const top5Val = list.slice(0, 5).reduce((acc, curr) => acc + curr.valorTotal, 0);
    const abcPercentage = comSkuValor > 0 ? Math.round((top5Val / comSkuValor) * 100) : 0;

    return {
      list,
      totalRefs,
      grandTotalValue: comSkuValor, // Apenas referências com SKU válido
      top1,
      abcPercentage,
      // Chamados sem SKU (à parte)
      semSkuChamados,
      semSkuCount: semSkuChamados.length,
      semSkuValor,
      // Totais gerais auditados (Recall Geral)
      totalChamadosGeral,
      totalValorGeral,
    };
  }, [chamadosFiltradosPorNatureza]);

  const filteredList = useMemo(() => {
    if (!searchTerm.trim()) return refData.list;
    const term = searchTerm.trim().toLowerCase();
    return refData.list.filter(item => item.refName.toLowerCase().includes(term));
  }, [refData.list, searchTerm]);

  return (
    <div className="space-y-6">
      {/* Header da Aba */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200/70 shadow-[0_2px_10px_rgba(0,0,0,0.03)] flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base font-bold text-slate-900 tracking-tight">
              Análise por Referência {isRecallContext ? '(Recall)' : '& Fornecedor'}
            </h2>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/60">
              <Package className="w-3.5 h-3.5" /> {refData.totalRefs} Referências Válidas
            </span>
          </div>
          <p className="text-xs text-slate-500 font-medium mt-1">
            Indicadores de volume, impacto financeiro acumulado e detalhamento por produto/lote (SKU normalizado)
          </p>
        </div>

        <div className="relative">
          <input
            type="text"
            placeholder="Buscar Referência exata..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-64 rounded-xl border border-slate-200 bg-white pl-3 pr-8 py-2 text-xs font-medium text-slate-700 focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 outline-none shadow-xs"
          />
          <Search className="w-4 h-4 text-slate-400 absolute right-2.5 top-2.5 pointer-events-none" />
        </div>
      </div>

      {/* 3) Aviso / Card de Chamados sem SKU (Mostrados à parte para correção na origem) */}
      {refData.semSkuCount > 0 && (
        <div className="bg-amber-50/80 border border-amber-200/90 rounded-2xl p-4 shadow-[0_2px_10px_rgba(0,0,0,0.03)] flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0 mt-0.5">
              <AlertTriangle className="w-5 h-5 text-amber-700" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h4 className="text-sm font-bold text-amber-900">
                  {isRecallContext ? 'Recall sem SKU Cadastrado' : 'Chamados sem Referência Cadastrada'}: {refData.semSkuCount} chamado(s) / {formatCurrency(refData.semSkuValor)}
                </h4>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-200/80 text-amber-900 uppercase tracking-wider">
                  Correção na Origem
                </span>
              </div>
              <p className="text-xs text-amber-800 font-medium mt-0.5">
                Estes chamados foram excluídos dos rankings e gráficos de produto para não gerar referência &quot;-&quot;. Clique no botão ao lado para consultar a lista e regularizar o SKU.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onOpenModal('RECALL SEM SKU', refData.semSkuChamados)}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition-all shadow-xs cursor-pointer"
            title="Abrir detalhamento de chamados sem SKU para correção"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Ver Chamados sem SKU ({refData.semSkuCount})</span>
          </button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-slate-200/70 shadow-[0_2px_10px_rgba(0,0,0,0.03)]">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Total de Refs</span>
            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <Package className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900 tracking-tight">{refData.totalRefs}</div>
          <div className="text-[11px] text-slate-400 font-medium mt-1">SKUs únicos válidos normalizados</div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/70 shadow-[0_2px_10px_rgba(0,0,0,0.03)]">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Valor Bruto em Refs</span>
            <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center">
              <Banknote className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900 tracking-tight">{formatCurrency(refData.grandTotalValue)}</div>
          <div className="text-[11px] text-slate-400 font-medium mt-1">Acumulado das referências válidas</div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/70 shadow-[0_2px_10px_rgba(0,0,0,0.03)]">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Ref Líder em Valor</span>
            <div className="w-8 h-8 rounded-xl bg-purple-50 text-purple-700 flex items-center justify-center">
              <Target className="w-4 h-4" />
            </div>
          </div>
          <div className="text-lg font-bold text-slate-900 truncate" title={refData.top1?.refName || 'N/A'}>
            {refData.top1?.refName || 'N/A'}
          </div>
          <div className="text-[11px] text-emerald-700 font-semibold mt-1">
            {formatCurrency(refData.top1?.valorTotal || 0)} ({refData.top1?.qtd || 0} chamados)
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/70 shadow-[0_2px_10px_rgba(0,0,0,0.03)]">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Concentração Top 5</span>
            <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
              <BarChart2 className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-bold text-slate-900 tracking-tight">{refData.abcPercentage}%</div>
          <div className="text-[11px] text-slate-400 font-medium mt-1">Curva ABC das 5 maiores refs</div>
        </div>
      </div>

      {/* 5) Validação e Conciliação Financeira Auditada */}
      <div className="bg-emerald-50/70 border border-emerald-200/70 rounded-2xl px-5 py-3.5 shadow-[0_2px_10px_rgba(0,0,0,0.03)] flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2.5">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <div>
            <span className="font-bold text-slate-800">Conciliação Financeira Auditada: </span>
            <span className="text-slate-600">
              Refs com SKU ({formatCurrency(refData.grandTotalValue)}) + {isRecallContext ? 'Recall sem SKU' : 'Sem Ref'} ({formatCurrency(refData.semSkuValor)}) = 
            </span>
            <span className="font-extrabold text-emerald-800"> {formatCurrency(refData.totalValorGeral)} (Total Geral do Período)</span>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
          100% Conciliado ({refData.totalChamadosGeral} chamados)
        </span>
      </div>

      {/* Gráficos de Referências (Sem referências '-' ou inválidas) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white p-5 rounded-2xl border border-slate-200/70 shadow-[0_2px_10px_rgba(0,0,0,0.03)] flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Top 10 Referências por Valor Acumulado</h3>
              <p className="text-xs text-slate-500">Clique na barra para abrir o relatório detalhado da referência</p>
            </div>
          </div>
          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart layout="vertical" data={refData.list.slice(0, 10)} margin={{ top: 0, right: 20, left: 30, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f1f5f9" />
                <XAxis type="number" tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                <YAxis dataKey="refName" type="category" tick={{ fontSize: 11, fill: "#334155" }} width={120} axisLine={false} tickLine={false} />
                <Tooltip
                  formatter={(val: any) => [formatCurrency(Number(val)), "Valor Total"]}
                  contentStyle={{ borderRadius: "12px", border: "1px solid #e2e8f0" }}
                />
                <Bar
                  dataKey="valorTotal"
                  fill="#047857"
                  radius={[0, 6, 6, 0]}
                  barSize={18}
                  className="cursor-pointer hover:opacity-80 transition-opacity"
                  onClick={(data: any) => {
                    if (data && data.refName) {
                      const it = refData.list.find((r) => r.refName === data.refName);
                      onOpenModal('REF - ' + data.refName, it?.chamados);
                    }
                  }}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/70 shadow-[0_2px_10px_rgba(0,0,0,0.03)] flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Status por Referência (Aprovado vs Pendente)</h3>
              <p className="text-xs text-slate-500">Distribuição financeira entre status nas principais refs</p>
            </div>
          </div>
          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={refData.list.slice(0, 6)}
                margin={{ top: 10, right: 10, left: -10, bottom: 0 }}
                onClick={(state: any) => {
                  const refName = state?.activePayload?.[0]?.payload?.refName;
                  if (refName) {
                    const it = refData.list.find((r) => r.refName === refName);
                    onOpenModal('REF - ' + refName, it?.chamados);
                  }
                }}
                className="cursor-pointer"
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="refName" tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: "#64748b" }} axisLine={false} tickLine={false} />
                <Tooltip
                  formatter={(val: any, name: string) => [formatCurrency(Number(val)), name]}
                  contentStyle={{ borderRadius: "12px", border: "1px solid #e2e8f0" }}
                />
                <Legend wrapperStyle={{ fontSize: "11px", paddingTop: "10px" }} />
                <Bar dataKey="valorAprovado" name="Valor Aprovado" fill="#047857" stackId="a" barSize={26} />
                <Bar dataKey="valorPendente" name="Valor Pendente" fill="#d97706" stackId="a" barSize={26} />
                <Bar dataKey="valorRecusado" name="Valor Recusado" fill="#e11d48" stackId="a" radius={[6, 6, 0, 0]} barSize={26} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Tabela Completa de Referências */}
      <div className="bg-white rounded-2xl border border-slate-200/70 shadow-[0_2px_10px_rgba(0,0,0,0.03)] overflow-hidden">
        <div className="p-4 border-b border-slate-200/80 flex items-center justify-between bg-slate-50/50">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Tabela de Referências & Fornecedores</h3>
            <p className="text-xs text-slate-500">Clique na linha ou botão para abrir o detalhamento e exportar relatório Excel</p>
          </div>
          <span className="text-xs font-semibold text-slate-600 bg-white px-3 py-1 rounded-xl border border-slate-200">
            {filteredList.length} Referências encontradas
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200/80 text-slate-500 font-semibold uppercase tracking-wider text-[10px]">
                <th className="px-4 py-3"># Pos</th>
                <th className="px-4 py-3">Código / Referência (SKU)</th>
                <th className="px-4 py-3 text-center">Chamados (Qtd)</th>
                <th className="px-4 py-3">Valor Total (R$)</th>
                <th className="px-4 py-3">Valor Aprovado</th>
                <th className="px-4 py-3">Valor Pendente</th>
                <th className="px-4 py-3">% do Montante</th>
                <th className="px-4 py-3 text-center">Ação / Relatório</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredList.map((item, idx) => {
                const pctShare = refData.grandTotalValue > 0 ? ((item.valorTotal / refData.grandTotalValue) * 100).toFixed(1) : '0';
                return (
                  <tr
                    key={item.refName}
                    onClick={() => onOpenModal('REF - ' + item.refName, item.chamados)}
                    className="hover:bg-emerald-50/40 transition-colors cursor-pointer group"
                  >
                    <td className="px-4 py-3 font-bold text-slate-400 group-hover:text-emerald-700">#{idx + 1}</td>
                    <td className="px-4 py-3 font-bold text-slate-800 group-hover:text-emerald-700 flex items-center gap-2">
                      <Package className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>{item.refName}</span>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700">
                        {item.qtd}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-bold text-slate-900">{formatCurrency(item.valorTotal)}</td>
                    <td className="px-4 py-3 font-semibold text-emerald-700">{formatCurrency(item.valorAprovado)}</td>
                    <td className="px-4 py-3 font-semibold text-amber-700">{formatCurrency(item.valorPendente)}</td>
                    <td className="px-4 py-3 font-semibold text-slate-600">{pctShare}%</td>
                    <td className="px-4 py-3 text-center">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenModal('REF - ' + item.refName, item.chamados);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200/80 text-xs font-semibold transition-all cursor-pointer"
                        title="Ver detalhamento e exportar relatório Excel da Referência"
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5" />
                        Relatório
                      </button>
                    </td>
                  </tr>
                );
              })}
              {filteredList.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-400 font-medium">
                    Nenhuma referência válida localizada com o termo pesquisado.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

// --- MAIN COMPONENT ---
export default function Dashboard() {
  const [selectedSubmenu, setSelectedSubmenu] = useState<string | null>(() => {
    if (typeof window !== "undefined") {
      const s = new URLSearchParams(window.location.search).get("submenu");
      if (s) return s;
    }
    return null;
  });
  const [activeTab, setActiveTab] = useState('executivo');
  const dashboardRef = useRef<HTMLDivElement>(null);
  const [isDrillDownOpen, setIsDrillDownOpen] = useState(false);
  const [drillDownData, setDrillDownData] = useState<any[]>([]);
  const [drillDownCols, setDrillDownCols] = useState<string[]>([]);
  const [drillDownTitle, setDrillDownTitle] = useState('');
  const [editingReportChamadoId, setEditingReportChamadoId] = useState<string | null>(null);

  const formatDate = (d: Date) => {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const getDefaultMonthFilter = () => {
    const today = new Date();
    const dStart = new Date(today.getFullYear(), today.getMonth(), 1);
    return {
      dateRef: 'Ref: Data de Abertura',
      periodo: 'Mês Atual',
      dataInicio: formatDate(dStart),
      dataFim: formatDate(today),
      cd: 'Todos',
      transp: 'Todas',
      status: 'Todos',
      tipo: 'Todos',
      ref: ''
    };
  };

  const [filterSelections, setFilterSelections] = useState(getDefaultMonthFilter);
  const [activeFilters, setActiveFilters] = useState(getDefaultMonthFilter);

  const handlePeriodoChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const p = e.target.value;
    let start = '';
    let end = '';

    if (p !== 'Todos') {
      const today = new Date();

      if (p === 'Últimos 7 dias') {
        const dStart = new Date();
        dStart.setDate(today.getDate() - 7);
        start = formatDate(dStart);
        end = formatDate(today);
      } else if (p === 'Últimos 30 dias') {
        const dStart = new Date();
        dStart.setDate(today.getDate() - 30);
        start = formatDate(dStart);
        end = formatDate(today);
      } else if (p === 'Mês Atual') {
        const dStart = new Date(today.getFullYear(), today.getMonth(), 1);
        start = formatDate(dStart);
        end = formatDate(today);
      }
    }

    setFilterSelections(prev => ({
      ...prev,
      periodo: p,
      dataInicio: start,
      dataFim: end
    }));
  };

  const tabelaAtual: "faltas" | "recall" | "gato" = selectedSubmenu && selectedSubmenu.startsWith("recall_") ? "recall" : (selectedSubmenu && selectedSubmenu.startsWith("gato_") ? "gato" : "faltas");
  const { kpis, filterOptions, isLoading, isRefetching, error, refetch, rawData } = useDashboardData(activeFilters, tabelaAtual);
  
  useEffect(() => {
    if ((tabelaAtual === 'recall' || tabelaAtual === 'gato') && (activeTab === 'transp_geral' || activeTab === 'conf_geral' || activeTab === 'motivos')) {
      setActiveTab('executivo');
    }
    if (tabelaAtual !== 'gato' && activeTab === 'gato_fornecedores') {
      setActiveTab('executivo');
    }
  }, [tabelaAtual, activeTab]);

  useEffect(() => {
    const validStatuses =
      tabelaAtual === 'gato'
        ? ['Todos', 'Em Aberto', 'Finalizado']
        : ['Todos', 'Aprovado', 'Recusado', 'Pendente'];
    setFilterSelections((prev) =>
      validStatuses.includes(prev.status) ? prev : { ...prev, status: 'Todos', transp: 'Todas' }
    );
    setActiveFilters((prev) =>
      validStatuses.includes(prev.status) ? prev : { ...prev, status: 'Todos', transp: 'Todas' }
    );
  }, [tabelaAtual]);
  const charts = kpis?.charts;

  const fetchCDs = useServerFn(listCDs);
  const { data: cdsRes } = useQuery({
    queryKey: ['dashboard-cds'],
    queryFn: () => fetchCDs(),
    staleTime: 60 * 1000,
  });
  const cdsOptions = useMemo(() => {
    const arr = (cdsRes as any)?.rows;
    if (Array.isArray(arr) && arr.length > 0) {
      return arr.map((x: any) => String(x.nome || "").trim().toUpperCase()).filter(Boolean);
    }
    return ["ES", "PB", "TO"];
  }, [cdsRes]);

  const fetchLojas = useServerFn(listLojas);
  const { data: lojasData } = useQuery({
    queryKey: ['dashboard-lojas'],
    queryFn: () => fetchLojas(),
    staleTime: 5 * 60 * 1000,
  });
  const lojasMap = useMemo(() => {
    const map = new Map<string, any>();
    (lojasData || []).forEach((l: any) => {
      if (l?.numero) map.set(String(l.numero).trim(), l);
    });
    return map;
  }, [lojasData]);

  const cdsMap = useMemo(() => {
    const map = new Map<string, any>();
    const arr = (cdsRes as any)?.rows;
    if (Array.isArray(arr)) {
      arr.forEach((c: any) => {
        const key = String(c?.nome || "").trim().toUpperCase();
        if (key) {
          map.set(key, c);
          map.set(key.replace(/^CD\s+/i, "").trim(), c);
        }
      });
    }
    return map;
  }, [cdsRes]);

  const enrichCdData = (rows: any[]) => rows.map((d) => {
    const cdRaw = String(d['CD'] || d.cd || '').trim().toUpperCase();
    const cdKey = cdRaw.replace(/^CD\s+/i, '').trim();
    const cdObj = (cdRaw && cdsMap.get(cdRaw)) || (cdKey && cdsMap.get(cdKey)) || null;
    return {
      ...d,
      'CD': d['CD'] || d.cd || '',
      'Endereço': cdObj?.endereco || '',
      'Bairro': cdObj?.bairro || '',
      'CEP': cdObj?.cep || '',
      'Município': cdObj?.municipio || '',
      'UF': cdObj?.uf || '',
      'Inscrição Estadual': cdObj?.inscricao_estadual || '',
      'CNPJ': cdObj?.cnpj || '',
    };
  });

  const enrichBankData = (rows: any[]) => rows.map((d) => {
    const lojaNum = String(d['Loja'] || d.loja || '').trim();
    const loja = lojaNum ? lojasMap.get(lojaNum) : null;
    return {
      ...d,
      'Razão Social': loja?.razao_social || '',
      'CNPJ': loja?.cnpj || '',
      'Banco': loja?.banco || '',
      'Agência': loja?.agencia || '',
      'Dig Agência': loja?.agencia_dig || '',
      'Conta': loja?.conta || '',
      'Dig Conta': loja?.conta_dig || '',
    };
  });

  const executiveSummaryRef = useRef<HTMLDivElement>(null);
  const [isExportingSummary, setIsExportingSummary] = useState(false);

  const handleExportExecutiveSummary = async () => {
    let targetNode: HTMLElement | null = dashboardRef.current;
    if (activeTab === 'executivo') {
       const cardsGrid = document.getElementById('executivo-cards-grid');
       if (cardsGrid) targetNode = cardsGrid;
    }
    
    if (!targetNode) return;
    setIsExportingSummary(true);
    let container: HTMLDivElement | null = null;
    try {
      const originalNode = targetNode as HTMLElement;
      const clone = originalNode.cloneNode(true) as HTMLDivElement;
      
      container = document.createElement('div');
      container.style.position = 'absolute';
      container.style.top = '-9999px';
      container.style.left = '-9999px';
      container.style.width = `${originalNode.offsetWidth || 1200}px`;
      document.body.appendChild(container);
      container.appendChild(clone);
      
      const origEls = [originalNode, ...Array.from(originalNode.querySelectorAll('*'))] as HTMLElement[];
      const cloneEls = [clone, ...Array.from(clone.querySelectorAll('*'))] as HTMLElement[];
      
      for (let i = 0; i < origEls.length; i++) {
          const o = origEls[i];
          const c = cloneEls[i];
          const computed = window.getComputedStyle(o);
          
          if (o.hasAttribute('data-html2canvas-ignore')) {
              c.style.display = 'none';
          }
          
          c.style.color = computed.color;
          c.style.backgroundColor = computed.backgroundColor;
          c.style.borderColor = computed.borderColor;
          c.style.fill = computed.fill;
          c.style.stroke = computed.stroke;
      }

      const today = new Date().toISOString().split('T')[0];
       
      const dataUrl = await toPng(clone, { cacheBust: true, backgroundColor: '#f8fafc', pixelRatio: 2 });
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = `dashboard-${activeTab}-${today}.png`;
      link.click();
    } catch (err: any) {
      console.error("Erro ao exportar dashboard", err);
      if (err?.name === 'ChunkLoadError' || err?.message?.includes('Loading chunk')) {
          alert("Uma nova versão do painel está disponível. A página será recarregada.");
          window.location.reload();
      } else {
          alert("Ocorreu um erro ao exportar o relatório. Por favor, recarregue a página e tente novamente.");
      }
    } finally {
      if (container) document.body.removeChild(container);
      setIsExportingSummary(false);
    }
  };

  const handleSearch = () => {
    if (filterSelections.dataInicio && filterSelections.dataFim) {
      const dStart = parseDataBR(filterSelections.dataInicio);
      const dEnd = parseDataBR(filterSelections.dataFim);
      if (dStart && dEnd && dStart > dEnd) {
        alert('Período inválido.\nA data inicial não pode ser maior que a data final.\nCorrija os filtros para continuar.');
        return;
      }
    }
    setActiveFilters(filterSelections);
  };

  const handleOpenModal = (type: string, customData?: any[]) => {
    const isGato = tabelaAtual === 'gato';
    let raw = customData || kpis?.filteredData || [];
    let cols = ['Chamado', 'Loja', 'CD', 'Tipo', 'Tarefa Atual', 'Status', 'Valor', 'Dt Abertura', 'Dt Finalização', 'SLA'];
    let title = `Detalhamento de Chamados - ${type}`;

    if (type.startsWith('TAXA APROVAÇÃO CD - ')) {
      const cdInfo = type.replace('TAXA APROVAÇÃO CD - ', '');
      raw = raw.filter((d:any) => (d['CD']||'') === cdInfo);
      cols = ['Chamado', 'Loja', 'CD', 'Status', 'Dt Abertura'];
      title = `Detalhamento de Chamados - CD ${cdInfo}`;
    } else if (type.startsWith('MOTIVO - ')) {
      const motivoInfo = type.replace('MOTIVO - ', '').trim();
      const isSemMotivo = motivoInfo.toLowerCase() === 'sem motivo informado';
      raw = raw.filter((d: any) => {
        const m = normalizeMotivoText(d['Motivo'] || d['motivo']);
        if (isSemMotivo) return !m;
        return m.toLowerCase() === motivoInfo.toLowerCase();
      });
      cols = ['Chamado', 'Loja', 'CD', 'Motivo', 'Valor', 'Status Chamado', 'Tarefa Atual', 'Dt Abertura', 'Dt Finalização'];
      title = `Detalhamento - Motivo: ${motivoInfo}`;
    } else if (type.startsWith('GATO_FORNECEDOR - ')) {
      const fornInfo = type.replace('GATO_FORNECEDOR - ', '').trim();
      const isSemFornecedor = fornInfo.toLowerCase() === 'sem fornecedor informado';
      raw = raw.filter((d: any) => {
        const list = extractFornecedoresFromItem(d);
        if (isSemFornecedor) return list.length === 0;
        return list.some((f) => f.toLowerCase() === fornInfo.toLowerCase());
      });
      cols = ['Chamado', 'Loja', 'CD', 'Referência', 'Fornecedor', 'Código Separador', 'NF', 'Valor', 'Tarefa Atual', 'Status', 'Dt Abertura', 'Dt Finalização'];
      title = `Detalhamento Gato - Fornecedor: ${fornInfo}`;
    } else if (type.startsWith('GATO_SEPARADOR - ')) {
      const sepInfo = type.replace('GATO_SEPARADOR - ', '').trim();
      const isSemSep = sepInfo.toLowerCase() === 'sem código separador';
      raw = raw.filter((d: any) => {
        const sep = normalizeCodigoSeparador(d.codigo_separador ?? d['Código Separador']);
        if (isSemSep) return !sep;
        return sep.toLowerCase() === sepInfo.toLowerCase();
      });
      cols = ['Chamado', 'Loja', 'CD', 'Código Separador', 'Referência', 'Fornecedor', 'NF', 'Valor', 'Tarefa Atual', 'Status', 'Dt Abertura', 'Dt Finalização'];
      title = `Detalhamento Gato - Cód. Separador: ${sepInfo}`;
    } else if (type.startsWith('ETAPA - ')) {
      const etapaInfo = type.replace('ETAPA - ', '');
      raw = raw.filter((d:any) => {
        // Only consider open items
        const dtFin = String(d['Dt Finalização'] || '');
        if (dtFin.trim() !== '') return false;
        
        // Only target Etapa
        const key = Object.keys(d).find(k => k.trim().toLowerCase() === 'situação' || k.trim().toLowerCase() === 'tarefa atual');
        const dEtapa = key ? d[key] || 'Não identificada' : 'Não identificada';
        if (dEtapa !== etapaInfo) return false;

        return true;
      });
      {
        const etapaNorm = etapaInfo
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase();
        if (etapaNorm.includes('emitir codigo de postagem') || etapaNorm.includes('codigo de postagem')) {
          raw = enrichCdData(raw);
          cols = [
            'Chamado',
            'Loja',
            'Cód. Parceiro',
            'NF',
            'Valor',
            'CD',
            'Endereço',
            'Bairro',
            'CEP',
            'Município',
            'UF',
            'Inscrição Estadual',
            'CNPJ',
          ];
        } else {
          if (isSolicitacaoFinanceiroTarefa(etapaInfo)) {
            cols = ['Chamado', 'Loja', 'Tipo', 'CD', 'NF', 'Dt Emissão NF', 'Valor', 'Dt Abertura', 'SLA', 'Tarefa Atual'];
          } else {
            cols = ['Chamado', 'Loja', 'CD', 'NF', 'Tarefa Atual', 'Status', 'Valor', 'Dt Abertura', 'SLA'];
          }
          raw = enrichBankData(raw);
          cols = [...cols, 'Razão Social', 'CNPJ', 'Banco', 'Agência', 'Dig Agência', 'Conta', 'Dig Conta'];
        }
      }
      title = `Detalhamento - Etapa: ${etapaInfo}`;
    } else if (type.startsWith('TRANSP - ')) {
      const transpInfo = type.replace('TRANSP - ', '');
      raw = raw.filter((d:any) => {
        if ((d['Transportadora']||'') !== transpInfo) return false;
        const st = d['Status Chamado'];
        if (st !== 'Aprovado' && st !== 'Recusado') return false;
        return true;
      });
      cols = ['Chamado', 'CD', 'NF', 'Valor', 'Tarefa Atual', 'Status', 'Dt Abertura'];
      title = `Detalhamento - Transportadora: ${transpInfo}`;
    } else if (type.startsWith('CONF_APROVADOS - ')) {
      const confInfo = type.replace('CONF_APROVADOS - ', '');
      raw = raw.filter((d: any) => {
        if ((d['Conferente'] || '') !== confInfo) return false;
        if (d['Status Chamado'] !== 'Aprovado') return false;
        return isMotivoErroConferente(d['Motivo'] || d['motivo']);
      });
      cols = ['Chamado', 'Loja', 'CD', 'Motivo', 'Valor', 'Tarefa Atual', 'Status', 'Dt Abertura'];
      title = `Detalhamento - Erros de Conferência: ${confInfo}`;
    } else if (type.startsWith('CONF_RECUSADOS - ')) {
      const confInfo = type.replace('CONF_RECUSADOS - ', '');
      raw = raw.filter((d: any) => {
        if ((d['Conferente'] || '') !== confInfo) return false;
        return d['Status Chamado'] === 'Recusado';
      });
      cols = ['Chamado', 'Loja', 'CD', 'Motivo', 'Valor', 'Tarefa Atual', 'Status', 'Dt Abertura'];
      title = `Detalhamento - Chamados Recusados: ${confInfo}`;
    } else if (type.startsWith('CONF - ')) {
      const confInfo = type.replace('CONF - ', '');
      raw = raw.filter((d: any) => {
        if ((d['Conferente'] || '') !== confInfo) return false;
        const st = d['Status Chamado'];
        return st === 'Aprovado' || st === 'Recusado';
      });
      cols = ['Chamado', 'Loja', 'CD', 'Motivo', 'Valor', 'Tarefa Atual', 'Status', 'Dt Abertura'];
      title = `Detalhamento - Conferente: ${confInfo}`;
    } else if (type.startsWith('VALORES TOP CDS - ')) {
      const cdInfo = type.replace('VALORES TOP CDS - ', '');
      raw = raw.filter((d:any) => {
        if ((d['CD']||'') !== cdInfo) return false;
        if (!resolveChamadoMetricsFlags(d, isGato).isValorEligible) return false;
        const nf = d['Nº Nfe'] || d['NF'];
        if (nf === null || nf === undefined || String(nf).trim() === '') return false;
        const v = Number(d[' Valor ']) || 0;
        if (v <= 0) return false;
        return true;
      });
      cols = ['Chamado', 'Loja', 'CD', 'NF', 'Valor', 'Dt Abertura', 'Dt Finalização', 'Tarefa Atual'];
      title = `Detalhamento - CD ${cdInfo}`;
    } else if (type.startsWith('AGING - ')) {
      const range = type.replace('AGING - ', '');
      raw = raw.filter((d:any) => {
        const statusNorm = (d['Status Chamado'] || '').toString().toLowerCase().trim();
        const statusChamadoRaw = (d['Status Chamado'] || '').toString().toLowerCase().trim();
        const isPendente = statusChamadoRaw.includes('pendente') || statusNorm === 'pendente';
        const dtOpen = parseDataBR(d['Dt Abertura']);
        const dtFin = parseDataBR(d['Dt Finalização']);
        
        if (!(statusNorm === 'aprovado' || isPendente) || dtFin || !dtOpen || isNaN(dtOpen.getTime())) {
          return false;
        }
        
        const daysInfo = Math.floor((new Date().getTime() - dtOpen.getTime()) / (1000 * 3600 * 24));
        if (range === '0-10 dias') return daysInfo <= 10;
        if (range === '11-20 dias') return daysInfo > 10 && daysInfo <= 20;
        if (range === '21-30 dias') return daysInfo > 20 && daysInfo <= 30;
        if (range === 'Mais de 30 dias') return daysInfo > 30;
        return false;
      }).map((d: any) => {
        const dtOpen = parseDataBR(d['Dt Abertura']);
        const daysInfo = dtOpen ? Math.floor((new Date().getTime() - dtOpen.getTime()) / (1000 * 3600 * 24)) : 0;
        return {
          ...d,
          'Idade (Dias)': daysInfo
        };
      });
      cols = ['Chamado', 'Loja', 'CD', 'Tipo', 'Tarefa Atual', 'Status', 'Dt Abertura', 'Idade (Dias)'];
      title = `Idade do Backlog - ${range}`;
    } else if (type.startsWith('IDADE BACKLOG - ')) {
      const range = type.replace('IDADE BACKLOG - ', '');
      raw = raw.filter((d:any) => {
        // Only active/open items (no "Dt Finalização")
        const dtFin = String(d['Dt Finalização'] || '');
        if (dtFin.trim() !== '') return false;

        const dtOpen = parseDataBR(d['Dt Abertura']);
        if (!dtOpen || isNaN(dtOpen.getTime())) return false;
        
        const daysInfo = Math.floor((new Date().getTime() - dtOpen.getTime()) / (1000 * 3600 * 24));
        if (range === '0-7 dias') return daysInfo <= 7;
        if (range === '8-15 dias') return daysInfo > 7 && daysInfo <= 15;
        if (range === '16-30 dias') return daysInfo > 15 && daysInfo <= 30;
        if (range === '31-60 dias') return daysInfo > 30 && daysInfo <= 60;
        if (range === 'Acima de 60 dias') return daysInfo > 60;
        return false;
      }).map((d: any) => {
        const dtOpen = parseDataBR(d['Dt Abertura']);
        const daysInfo = dtOpen ? Math.floor((new Date().getTime() - dtOpen.getTime()) / (1000 * 3600 * 24)) : 0;
        return {
          ...d,
          'Idade (Dias)': daysInfo
        };
      });
      cols = ['Chamado', 'Loja', 'CD', 'Tarefa Atual', 'Dt Abertura', 'Idade (Dias)'];
      title = `Idade do Backlog - ${range}`;
    } else {
      switch (type) {
        case 'SLA DO CHAMADO':
          raw = raw.filter((d:any) => {
            const dtOpen = parseDataBR(d['Dt Abertura']);
            return dtOpen && !isNaN(dtOpen.getTime());
          }).map((d: any) => {
            const dtOpen = parseDataBR(d['Dt Abertura']);
            const dtFin = parseDataBR(d['Dt Finalização']);
            const targetDate = dtFin && !isNaN(dtFin.getTime()) ? dtFin : new Date();
            const diasUteis = dtOpen ? getBusinessDays(dtOpen, targetDate) : 0;
            return {
              ...d,
              'Dias Decorridos': diasUteis,
              'SLA': diasUteis <= 60 ? 'No Prazo' : 'Fora do Prazo'
            };
          });
          cols = ['Chamado', 'Loja', 'CD', 'Dt Abertura', 'Dt Finalização', 'Dias Decorridos', 'SLA'];
          title = 'Detalhes: SLA do Chamado';
          break;
        case 'SLA DE PAGAMENTO':
          raw = raw.filter((d:any) => {
            const statusChamadoRaw = (d['Status Chamado'] || '').toString().toLowerCase().trim();
            const dtOpen = parseDataBR(d['Dt Abertura']);
            const dtPag = parseDataBR(d['Dt Pagamento']);
            return statusChamadoRaw !== 'recusado' && dtOpen && dtPag && !isNaN(dtOpen.getTime()) && !isNaN(dtPag.getTime());
          }).map((d: any) => {
            const dtOpen = parseDataBR(d['Dt Abertura']);
            const dtPag = parseDataBR(d['Dt Pagamento']);
            const diasUteis = (dtOpen && dtPag) ? getBusinessDays(dtOpen, dtPag) : 0;
            return {
              ...d,
              'Dias Decorridos': diasUteis,
              'SLA': diasUteis <= 60 ? 'No Prazo' : 'Fora do Prazo'
            };
          });
          cols = ['Chamado', 'Loja', 'CD', 'NF', 'Valor', 'Dt Abertura', 'Dt Pagamento', 'Dias Decorridos', 'SLA'];
          title = 'Detalhes: SLA de Pagamento (Apenas Pagos)';
          break;
        case 'TOTAL CHAMADOS':
          cols = ['Chamado', 'Loja', 'CD', 'Tipo', 'Tarefa Atual', 'Status', 'Dt Abertura', 'Dt Finalização', 'SLA'];
          break;
        case 'APROVADOS':
          raw = raw.filter((d:any) => d['Status Chamado'] === 'Aprovado');
          cols = ['Chamado', 'Loja', 'CD', 'Tipo', 'Tarefa Atual', 'Dt Abertura'];
          break;
        case 'RECUSADOS':
        case 'VALORES RECUSADOS':
          raw = raw.filter((d:any) => d['Status Chamado'] === 'Recusado');
          cols = ['Chamado', 'Loja', 'CD', 'Tipo', 'Dt Abertura', 'Dt Finalização'];
          break;
        case 'PENDENTE MONITORAMENTO':
          raw = raw.filter((d:any) => String(d['Status Chamado'] || '').toLowerCase().includes('pendente'));
          cols = ['Chamado', 'Loja', 'CD', 'Tipo', 'Dt Abertura', 'Status'];
          break;
        case 'VALORES APROVADOS':
          raw = raw.filter((d:any) => {
            const flags = resolveChamadoMetricsFlags(d, isGato);
            return flags.isValorEligible && d[' Valor '] && String(d[' Valor ']).trim() !== '' && String(d[' Valor ']).trim().toLowerCase() !== 'gerado';
          });
          cols = ['Chamado', 'Loja', 'CD', 'NF', 'Valor', 'SLA', 'Dt Abertura', 'Tarefa Atual'];
          break;
        case 'VALORES PAGOS':
          raw = raw.filter((d:any) => {
            const flags = resolveChamadoMetricsFlags(d, isGato);
            return flags.isPago && d[' Valor '] && String(d[' Valor ']).trim() !== '' && String(d[' Valor ']).trim().toLowerCase() !== 'gerado';
          });
          cols = ['Chamado', 'Loja', 'CD', 'NF', 'Valor', 'SLA', 'Dt Abertura', 'Tarefa Atual', 'Dt Pagamento'];
          break;
        case 'VALOR PENDENTE':
          raw = raw.filter((d:any) => {
            const flags = resolveChamadoMetricsFlags(d, isGato);
            return flags.isValorEligible && !flags.isPago && d[' Valor '] && String(d[' Valor ']).trim() !== '' && String(d[' Valor ']).trim().toLowerCase() !== 'gerado';
          });
          cols = ['Chamado', 'Loja', 'CD', 'NF', 'Valor', 'Tarefa Atual', 'Dt Abertura'];
          break;
        case 'CHAMADOS EM ABERTO':
          raw = raw.filter((d:any) => !['finalizado', 'aprovado', 'recusado', 'cancelado'].includes(String(d['Status Chamado'] || '').toLowerCase()));
          cols = ['Chamado', 'Loja', 'CD', 'Tipo', 'Tarefa Atual', 'Status', 'Dt Abertura', 'SLA'];
          break;
        case 'SLA ESTOURADO':
          raw = raw.filter((d:any) => {
            const dOpen = parseDataBR(d['Dt Abertura']);
            if (!dOpen) return false;
            const diffDays = Math.floor((new Date().getTime() - dOpen.getTime()) / (1000 * 3600 * 24));
            return diffDays > 60 && !['finalizado', 'aprovado', 'recusado', 'cancelado'].includes(String(d['Status Chamado'] || '').toLowerCase());
          });
          cols = ['Chamado', 'Loja', 'CD', 'Tipo', 'Tarefa Atual', 'Status', 'Dt Abertura', 'SLA'];
          break;
        case 'VALOR EM ABERTO':
          raw = raw.filter((d:any) => !['finalizado', 'aprovado', 'recusado', 'cancelado'].includes(String(d['Status Chamado'] || '').toLowerCase()) && d[' Valor ']);
          cols = ['Chamado', 'Loja', 'CD', 'Tipo', 'Tarefa Atual', 'Status', 'Valor', 'Dt Abertura', 'SLA'];
          break;
        case 'VALORES TOP LOJAS':
          raw = raw.filter((d:any) => resolveChamadoMetricsFlags(d, isGato).isValorEligible);
          cols = ['Chamado', 'Loja', 'CD', 'NF', 'Valor', 'Dt Abertura'];
          break;
        default:
          if (type.startsWith('REF - ')) {
            const refInfo = type.replace('REF - ', '').trim().toLowerCase();
            if (!customData) {
              raw = raw.filter((d: any) => {
                const r = String(d['referencia'] || d['Referencia'] || '').trim().toLowerCase();
                return r.split(',').map((s: string) => s.trim()).includes(refInfo) || r.includes(refInfo);
              });
            }
            cols = ['Chamado', 'Loja', 'CD', 'Referência', 'NF', 'Valor', 'Status Chamado', 'Dt Abertura', 'Motivo', 'Tarefa Atual'];
            title = `Detalhamento de Chamados - Referência: ${type.replace('REF - ', '')}`;
          } else if (type.startsWith('RECALL SEM SKU')) {
            cols = ['Chamado', 'Loja', 'CD', 'Referência', 'NF', 'Valor', 'Status Chamado', 'Dt Abertura', 'Motivo', 'Tarefa Atual'];
            title = `Detalhamento: Chamados de Recall sem SKU Cadastrado (${raw.length} chamados)`;
          } else {
            title = 'Detalhamento de Chamados - Geral';
          }
          break;
      }
    }
    const enrichedRaw = (raw || []).map((d: any) => {
      const lojaNum = String(d['Loja'] || d.loja || '').trim();
      const parceiro =
        (lojaNum ? lojasMap.get(lojaNum)?.parceiro : null) ||
        d['Cód. Parceiro'] ||
        d.parceiro ||
        d.Parceiro ||
        getParceiroByLoja(lojaNum) ||
        '';
      return {
        ...d,
        'Cód. Parceiro': parceiro,
      };
    });
    setDrillDownData(enrichedRaw);
    setDrillDownCols(cols);
    setDrillDownTitle(title);
    setIsDrillDownOpen(true);
  };

  const tabs = useMemo(() => {
    const list = [
      { id: 'executivo', label: 'Geral', icon: LayoutDashboard },
      { id: 'operacao', label: 'Operação', icon: Settings },
      { id: 'financeiro', label: 'Financeiro', icon: DollarSign },
      { id: 'referencias', label: 'Fornecedores / Refs', icon: Package },
    ];
    if (tabelaAtual === 'gato') {
      list.push({ id: 'gato_fornecedores', label: 'Fornecedor & Separador', icon: Tag });
    }
    if (tabelaAtual !== 'recall' && tabelaAtual !== 'gato') {
      list.push(
        { id: 'transp_geral', label: 'Transportadoras', icon: Truck },
        { id: 'conf_geral', label: 'Conferentes', icon: Users },
        { id: 'motivos', label: 'Motivos', icon: Tag }
      );
    }
    return list;
  }, [tabelaAtual]);

  const renderContent = () => {
    if (isLoading) {
      return (
        <div className="flex flex-col items-center justify-center h-96 gap-4 text-slate-500">
           <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
           <p className="font-medium">Carregando e processando dados reais...</p>
        </div>
      );
    }

    if (error) {
      return (
        <div className="flex flex-col items-center justify-center h-96 gap-4 text-rose-500">
           <AlertTriangle className="w-8 h-8" />
           <p className="font-bold">Erro ao carregar os dados</p>
           <p className="text-sm font-medium">{error}</p>
        </div>
      );
    }

    const passData = { kpis, charts };

    switch (activeTab) {
      case 'executivo': return <AbaVisaoExecutiva data={passData} onOpenModal={handleOpenModal} tabela={tabelaAtual} onEditChamado={(id: string) => id && setEditingReportChamadoId(String(id))} />;
      case 'operacao': return <AbaOperacao data={passData} onOpenModal={handleOpenModal} />;
      case 'financeiro': return <AbaFinanceiro data={passData} onOpenModal={handleOpenModal} filters={filterSelections} />;
      case 'referencias': return <AbaReferenciasFornecedores rawData={kpis?.filteredData || rawData} onOpenModal={handleOpenModal} tabela={tabelaAtual} />;
      case 'gato_fornecedores': return <AbaGatoIndicadores data={passData} onOpenModal={handleOpenModal} />;
      case 'transp_geral': return <AbaTransportadoras mode="geral" data={passData} onOpenModal={handleOpenModal} />;
      case 'conf_geral': return <AbaConferentes mode="geral" data={passData} onOpenModal={handleOpenModal} />;
      case 'motivos': return <AbaMotivos data={passData} onOpenModal={handleOpenModal} />;
      default: return <AbaVisaoExecutiva data={passData} onOpenModal={handleOpenModal} tabela={tabelaAtual} onEditChamado={(id: string) => id && setEditingReportChamadoId(String(id))} />;
    }
  };

  return (
    <>
    <AppShell selectedSubmenu={selectedSubmenu} setSelectedSubmenu={setSelectedSubmenu}>
        {selectedSubmenu === null && (
          <PainelAbertos rawData={rawData} isLoading={isLoading} error={error} onChanged={() => refetch()} />
        )}

        {selectedSubmenu === 'dashboard' && (
          <ErrorBoundary fallbackTitle="Erro ao carregar Dashboard Gerencial">
            <DashboardGerencial />
          </ErrorBoundary>
        )}


        {selectedSubmenu === 'novo' && (
          <ErrorBoundary fallbackTitle="Erro ao carregar formulário de Novo Chamado">
            <NovoChamadoForm rawData={rawData} onCreated={() => refetch()} onClose={() => setSelectedSubmenu(null)} />
          </ErrorBoundary>
        )}

        {selectedSubmenu === 'consulta' && (
          <ErrorBoundary fallbackTitle="Erro ao carregar consulta de chamados">
            <ConsultaChamados rawData={rawData} onChanged={() => refetch()} />
          </ErrorBoundary>
        )}

        {selectedSubmenu && ['recall_novo', 'recall_consulta'].includes(selectedSubmenu) && (
          <ErrorBoundary fallbackTitle="Erro ao carregar módulo Recall">
            <RecallContainer selectedSubmenu={selectedSubmenu} setSelectedSubmenu={setSelectedSubmenu} rawData={rawData} refetch={refetch} />
          </ErrorBoundary>
        )}

        {selectedSubmenu && ['gato_novo', 'gato_consulta'].includes(selectedSubmenu) && (
          <ErrorBoundary fallbackTitle="Erro ao carregar módulo Gato">
            <GatoContainer selectedSubmenu={selectedSubmenu} setSelectedSubmenu={setSelectedSubmenu} rawData={rawData} refetch={refetch} />
          </ErrorBoundary>
        )}

        {selectedSubmenu === 'cad_produtos' && (
          <ErrorBoundary fallbackTitle="Erro ao carregar Cadastro de Produtos">
            <CadastroProdutos />
          </ErrorBoundary>
        )}
        {selectedSubmenu === 'cad_lojas' && (
          <ErrorBoundary fallbackTitle="Erro ao carregar Cadastro de Lojas">
            <CadastroLojas />
          </ErrorBoundary>
        )}
        {selectedSubmenu === 'cad_cds' && (
          <ErrorBoundary fallbackTitle="Erro ao carregar Cadastro de CDs">
            <CadastroCDs />
          </ErrorBoundary>
        )}
        {selectedSubmenu === 'cad_tarefas' && (
          <ErrorBoundary fallbackTitle="Erro ao carregar Cadastro de Situações">
            <CadastroTarefas />
          </ErrorBoundary>
        )}
        {selectedSubmenu === 'cad_etapas' && (
          <ErrorBoundary fallbackTitle="Erro ao carregar Cadastro de Etapas">
            <CadastroEtapas />
          </ErrorBoundary>
        )}
        {selectedSubmenu === 'cad_transportadoras' && (
          <ErrorBoundary fallbackTitle="Erro ao carregar Cadastro de Transportadoras">
            <CadastroSimples titulo="Transportadoras" nomeLabel="Transportadora" listFn={listTransportadoras} upsertFn={upsertTransportadora} deleteFn={deleteTransportadora} />
          </ErrorBoundary>
        )}
        {selectedSubmenu === 'cad_conferentes' && (
          <ErrorBoundary fallbackTitle="Erro ao carregar Cadastro de Conferentes">
            <CadastroSimples titulo="Conferentes" nomeLabel="Conferente" listFn={listConferentes} upsertFn={upsertConferente} deleteFn={deleteConferente}
              extraFields={[{ key: "cd", label: "CD", type: "select", options: cdsOptions }]} />
          </ErrorBoundary>
        )}

        {selectedSubmenu === 'cad_motivos' && (
          <ErrorBoundary fallbackTitle="Erro ao carregar Cadastro de Motivos">
            <CadastroSimples titulo="Motivos" nomeLabel="Motivo" listFn={listMotivos} upsertFn={upsertMotivo} deleteFn={deleteMotivo} />
          </ErrorBoundary>
        )}

        {selectedSubmenu === 'logs' && (
          <ErrorBoundary fallbackTitle="Erro ao carregar Log de Alterações">
            <AuditLogViewer />
          </ErrorBoundary>
        )}

        {selectedSubmenu === 'aiiliana' && (
          <ErrorBoundary fallbackTitle="Erro ao carregar Assistente AIliana">
            <AIliana />
          </ErrorBoundary>
        )}

        {(selectedSubmenu === 'relatorio' || selectedSubmenu === 'recall_relatorio' || selectedSubmenu === 'gato_relatorio') && (
          <div className="flex-1 flex flex-col overflow-hidden bg-slate-50">
            {/* Header Corporativo */}
            <header className="h-14 bg-white border-b border-slate-200 shadow-sm flex items-center justify-between px-6 flex-shrink-0 z-30">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg overflow-hidden flex items-center justify-center bg-transparent">
                  <img src="https://iili.io/CKolF1t.png" alt="Logo" className="object-cover w-full h-full" referrerPolicy="no-referrer" />
                </div>
                <div>
                  <h1 className="text-sm font-bold tracking-wide text-slate-800">Dashboard <span className="text-slate-500 font-medium">| {tabelaAtual === 'recall' ? 'Recall' : (tabelaAtual === 'gato' ? 'Gato' : 'Faltas e Sobras')}</span></h1>
                </div>
              </div>
              <div className="flex items-center gap-4 text-xs font-semibold text-slate-600">
                <button onClick={handleExportExecutiveSummary} disabled={isExportingSummary} className="flex items-center gap-2 px-3 py-1.5 border border-blue-200 text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-md transition-colors disabled:opacity-50 cursor-pointer">
                  {isExportingSummary ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                  Exportar Aba Atual
                </button>
                <button onClick={() => refetch()} disabled={isRefetching || isLoading} className="flex items-center gap-2 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 rounded-md transition-colors disabled:opacity-50 cursor-pointer">
                  <RefreshCcw className={`w-4 h-4 ${isRefetching ? 'animate-spin' : ''}`} /> Atualizar
                </button>
              </div>
            </header>

            {/* Global Filters Bar */}
            <div className="bg-white border-b border-slate-200 px-3 sm:px-6 py-3 sm:py-4 flex flex-wrap items-end gap-2.5 sm:gap-4 text-xs flex-shrink-0 z-20 shadow-sm relative">
               <div className="flex flex-col gap-1.5 flex-1 min-w-[140px] sm:max-w-[200px]">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wide">Tipo de Data</label>
                  <select value={filterSelections.dateRef} onChange={(e) => setFilterSelections({...filterSelections, dateRef: e.target.value})} className="bg-white border border-slate-300 text-slate-700 h-9 px-3 rounded shadow-sm outline-none focus:ring-1 focus:ring-blue-500 font-semibold cursor-pointer text-xs appearance-none pr-8 bg-[url('data:image/svg+xml;charset=US-ASCII,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22292.4%22%20height%3D%22292.4%22%3E%3Cpath%20fill%3D%22%23475569%22%20d%3D%22M287%2069.4a17.6%2017.6%200%200%200-13-5.4H18.4c-5%200-9.3%201.8-12.9%205.4A17.6%2017.6%200%200%200%200%2082.2c0%205%201.8%209.3%205.4%2012.9l128%20127.9c3.6%203.6%207.8%205.4%2012.8%205.4s9.2-1.8%2012.8-5.4L287%2095c3.5-3.5%205.4-7.8%205.4-12.8%200-5-1.9-9.2-5.5-12.8z%22%2F%3E%3C%2Fsvg%3E')] bg-no-repeat bg-[right_10px_center] bg-[length:8px_8px]">
                     <option>Ref: Data de Abertura</option>
                     <option>Ref: Data de Finalização</option>
                     <option>Ref: Data de Pagamento</option>
                  </select>
               </div>

               <div className="flex flex-col gap-1.5 flex-1 min-w-[120px] sm:max-w-[160px]">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wide">Período</label>
                  <select value={filterSelections.periodo} onChange={handlePeriodoChange} className="bg-white border border-slate-300 text-slate-700 h-9 px-3 rounded shadow-sm outline-none focus:ring-1 focus:ring-blue-500 font-semibold cursor-pointer text-xs appearance-none pr-8 bg-[url('data:image/svg+xml;charset=US-ASCII,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22292.4%22%20height%3D%22292.4%22%3E%3Cpath%20fill%3D%22%23475569%22%20d%3D%22M287%2069.4a17.6%2017.6%200%200%200-13-5.4H18.4c-5%200-9.3%201.8-12.9%205.4A17.6%2017.6%200%200%200%200%2082.2c0%205%201.8%209.3%205.4%2012.9l128%20127.9c3.6%203.6%207.8%205.4%2012.8%205.4s9.2-1.8%2012.8-5.4L287%2095c3.5-3.5%205.4-7.8%205.4-12.8%200-5-1.9-9.2-5.5-12.8z%22%2F%3E%3C%2Fsvg%3E')] bg-no-repeat bg-[right_10px_center] bg-[length:8px_8px]">
                     <option value="Todos">Todos</option>
                     <option value="Últimos 7 dias">Últimos 7 dias</option>
                     <option value="Últimos 30 dias">Últimos 30 dias</option>
                     <option value="Mês Atual">Mês Atual</option>
                  </select>
               </div>

               <div className="flex flex-col gap-1.5 flex-1 min-w-[120px] sm:max-w-[140px]">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wide">Data Inicial</label>
                  <input type="date" value={filterSelections.dataInicio} onChange={(e) => setFilterSelections({...filterSelections, dataInicio: e.target.value, periodo: 'Todos'})} className="bg-white border border-slate-300 h-9 px-2 rounded shadow-sm outline-none text-slate-700 text-xs font-semibold cursor-pointer w-full" />
               </div>

               <div className="flex flex-col gap-1.5 flex-1 min-w-[120px] sm:max-w-[140px]">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wide">Data Final</label>
                  <input type="date" value={filterSelections.dataFim} onChange={(e) => setFilterSelections({...filterSelections, dataFim: e.target.value, periodo: 'Todos'})} className="bg-white border border-slate-300 h-9 px-2 rounded shadow-sm outline-none text-slate-700 text-xs font-semibold cursor-pointer w-full" />
               </div>

               <div className="flex flex-col gap-1.5 flex-1 min-w-[110px] sm:max-w-[140px]">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wide">Tipo</label>
                  <select value={filterSelections.tipo} onChange={(e) => setFilterSelections({...filterSelections, tipo: e.target.value})} className="bg-white border border-slate-300 text-slate-700 h-9 px-3 rounded shadow-sm outline-none focus:ring-1 focus:ring-blue-500 font-medium cursor-pointer text-xs">
                     <option>Todos</option>
                     {filterOptions?.tipos?.map((t: string) => <option key={t} value={t}>{t}</option>)}
                  </select>
               </div>

               <div className="flex flex-col gap-1.5 flex-1 min-w-[90px] sm:max-w-[110px]">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wide">CD</label>
                  <select value={filterSelections.cd} onChange={(e) => setFilterSelections({...filterSelections, cd: e.target.value})} className="bg-white border border-slate-300 text-slate-700 h-9 px-3 rounded shadow-sm outline-none focus:ring-1 focus:ring-blue-500 font-medium cursor-pointer text-xs">
                     <option>Todos</option>
                     {filterOptions?.cds?.map((cd: string) => <option key={cd} value={cd}>{cd}</option>)}
                  </select>
               </div>

               {tabelaAtual !== 'recall' && tabelaAtual !== 'gato' && (
                 <div className="flex flex-col gap-1.5 flex-1 min-w-[140px] sm:max-w-[200px]">
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wide">Transportadora</label>
                    <select value={filterSelections.transp} onChange={(e) => setFilterSelections({...filterSelections, transp: e.target.value})} className="bg-white border border-slate-300 text-slate-700 h-9 px-3 rounded shadow-sm outline-none focus:ring-1 focus:ring-blue-500 font-medium cursor-pointer text-xs">
                       <option>Todas</option>
                       {filterOptions?.transps?.map((t: string) => <option key={t} value={t}>{t}</option>)}
                    </select>
                 </div>
               )}
               
               <div className="flex flex-col gap-1.5 flex-1 min-w-[120px] sm:max-w-[150px]">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wide">Status do Chamado</label>
                  <select value={filterSelections.status} onChange={(e) => setFilterSelections({...filterSelections, status: e.target.value})} className="bg-white border border-slate-300 text-slate-700 h-9 px-3 rounded shadow-sm outline-none focus:ring-1 focus:ring-blue-500 font-medium cursor-pointer text-xs">
                     <option>Todos</option>
                     {tabelaAtual === 'gato' ? (
                       <>
                         <option>Em Aberto</option>
                         <option>Finalizado</option>
                       </>
                     ) : (
                       <>
                         <option>Aprovado</option>
                         <option>Recusado</option>
                         <option>Pendente</option>
                       </>
                     )}
                  </select>
               </div>

               <div className="flex flex-col gap-1.5 flex-1 min-w-[130px] sm:max-w-[180px]">
                  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wide">Ref / Produto</label>
                  <div className="relative">
                    <input
                      type="text"
                      placeholder="Buscar Ref..."
                      value={filterSelections.ref || ''}
                      onChange={(e) => setFilterSelections({...filterSelections, ref: e.target.value})}
                      onKeyDown={(e) => { if (e.key === 'Enter') handleSearch(); }}
                      className="bg-white border border-slate-300 text-slate-700 h-9 pl-7 pr-3 rounded shadow-sm outline-none focus:ring-1 focus:ring-blue-500 font-medium text-xs w-full"
                    />
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
               </div>

               <button onClick={handleSearch} disabled={isLoading} className="w-full sm:w-auto sm:ml-auto flex items-center justify-center gap-2 bg-emerald-700 hover:bg-emerald-800 text-white font-bold h-9 px-6 rounded-xl border border-emerald-800 transition-colors shadow-xs focus:ring-2 focus:ring-emerald-500 focus:ring-offset-1 disabled:opacity-50 cursor-pointer">
                  <Search className="w-4 h-4" /> Buscar
               </button>
            </div>

            {/* Navegação por Abas */}
            <div className="bg-slate-50 border-b border-slate-200 px-3 sm:px-6 pt-2.5 sm:pt-3 flex overflow-x-auto hide-scrollbar flex-shrink-0 z-10">
               {tabs.map(tab => (
                  <button 
                     key={tab.id}
                     className={`px-3.5 sm:px-4 py-2 sm:py-2.5 font-bold text-[11px] uppercase tracking-wider border-b-[3px] whitespace-nowrap flex items-center gap-2 transition-all group ${activeTab === tab.id ? 'border-emerald-700 text-emerald-800 bg-white shadow-[0_-2px_6px_rgba(0,0,0,0.02)] rounded-t-md' : 'border-transparent text-slate-500 hover:text-slate-800 hover:bg-slate-100 hover:border-slate-300'}`}
                     onClick={() => setActiveTab(tab.id)}
                  >
                     <tab.icon className={`w-4 h-4 ${activeTab === tab.id ? 'text-emerald-700' : 'text-slate-400 group-hover:text-slate-600'}`} />
                     {tab.label}
                  </button>
               ))}
            </div>

            {/* Main Layout Content Area */}
            <div className="flex-1 overflow-auto bg-slate-100">
              <main ref={dashboardRef} className="p-3 sm:p-4 md:p-6 w-full max-w-[1600px] mx-auto bg-slate-100 min-h-max min-w-0">
                {renderContent()}
              </main>
            </div>
          </div>
        )}

      <div className="fixed -top-[12000px] -left-[12000px] opacity-0 pointer-events-none">
        <div ref={executiveSummaryRef} className="p-8 bg-slate-100 w-[1200px]">
          <h2 className="text-2xl font-bold text-slate-800 mb-6">Resumo Executivo - Faltas e Sobras</h2>
          <div className="grid grid-cols-4 gap-6">
            <KpiCard title="Total Chamados" value={formatNum(kpis?.totalChamados || 0)} subtitle="Volume Geral do período" icon={FileText} colorClass="blue" onClick={undefined} />
            {tabelaAtual !== 'gato' && tabelaAtual !== 'recall' && (
              <>
                <KpiCard title="Aprovados" value={formatNum(kpis?.aprovados || 0)} subtitle="Ressarcimentos devidos" icon={CheckCircle2} colorClass="emerald" onClick={undefined} />
                <KpiCard title="Recusados" value={formatNum(kpis?.recusados || 0)} subtitle="Improcedentes" icon={XCircle} colorClass="rose" onClick={undefined} />
                <KpiCard title="Pendente Monitoramento" value={formatNum(kpis?.pendentes || 0)} subtitle="Aguardando análise" icon={Clock} colorClass="amber" onClick={undefined} />
              </>
            )}
            <KpiCard title="Valores Aprovados" value={formatCurrency(kpis?.valAprovado || 0)} subtitle="Acumulado" icon={Banknote} colorClass="indigo" onClick={undefined} />
            <KpiCard title="Valores Pagos" value={formatCurrency(kpis?.valPago || 0)} subtitle="Quitados" icon={CheckCircle2} colorClass="emerald" onClick={undefined} />
            <KpiCard title="Valores Pendentes" value={formatCurrency(kpis?.valPendente || 0)} subtitle="Aguardando fin." icon={AlertCircle} colorClass="amber" onClick={undefined} />
          </div>
        </div>
      </div>

      <DrillDownModal
        isOpen={isDrillDownOpen}
        onClose={() => setIsDrillDownOpen(false)}
        data={drillDownData}
        columns={drillDownCols}
        title={drillDownTitle}
        tabela={tabelaAtual}
        onSaved={() => refetch()}
      />
      {editingReportChamadoId && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm animate-in fade-in duration-150"
          onClick={(e) => { if (e.target === e.currentTarget) setEditingReportChamadoId(null); }}
        >
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[85vh] overflow-y-auto border border-slate-200 animate-in zoom-in-95 duration-150">
            <ErrorBoundary fallbackTitle="Erro ao carregar o formulário de edição">
              <ChamadoForm
                mode="editar"
                chamadoId={editingReportChamadoId}
                compact
                tabela={tabelaAtual}
                onSaved={() => refetch()}
                onCancel={() => setEditingReportChamadoId(null)}
                onDeleted={() => { setEditingReportChamadoId(null); refetch(); }}
              />
            </ErrorBoundary>
          </div>
        </div>
      )}
    </AppShell>
    </>
  );
}
