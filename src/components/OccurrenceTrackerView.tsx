import React, { useMemo } from 'react';
import type { GlobalSearchResult } from '../firebase';
import {
  Calendar,
  CalendarDays,
  Search,
  AlertCircle,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Loader2,
  RotateCcw,
  CheckCircle2
} from 'lucide-react';
import { getLocalDateString } from '../shiftUtils';

interface OccurrenceTrackerViewProps {
  machinesList: string[];
  selectedMachine: string;
  onSelectMachine: (machine: string) => void;
  partQuery: string;
  onPartQueryChange: (part: string) => void;
  textQuery: string;
  onTextQueryChange: (text: string) => void;
  dateMode: 'MONTH' | 'PERIOD';
  onDateModeChange: (mode: 'MONTH' | 'PERIOD') => void;
  selectedMonth: string;
  onSelectedMonthChange: (month: string) => void;
  startDate: string;
  onStartDateChange: (date: string) => void;
  endDate: string;
  onEndDateChange: (date: string) => void;
  onlyOccurrences: boolean;
  onToggleOnlyOccurrences: () => void;
  results: GlobalSearchResult[];
  loading: boolean;
  onOpenDayReport: (date: string, shiftKey?: 'shift1' | 'shift2' | 'shift3', machine?: string) => void;
  onClearFilters: () => void;
}

export const MONTH_NAMES_BR: Record<string, string> = {
  '01': 'Janeiro',
  '02': 'Fevereiro',
  '03': 'Março',
  '04': 'Abril',
  '05': 'Maio',
  '06': 'Junho',
  '07': 'Julho',
  '08': 'Agosto',
  '09': 'Setembro',
  '10': 'Outubro',
  '11': 'Novembro',
  '12': 'Dezembro'
};

export const formatMonthYearBr = (monthKey: string) => {
  if (!monthKey || !monthKey.includes('-')) return monthKey || '';
  const [y, m] = monthKey.split('-');
  const name = MONTH_NAMES_BR[m] || m;
  return `${name} de ${y}`;
};

const formatDateBrWithWeekday = (dateStr: string): { formattedDate: string; weekday: string } => {
  if (!dateStr || !dateStr.includes('-')) return { formattedDate: dateStr || '', weekday: '' };
  const [y, m, d] = dateStr.split('-').map(Number);
  const dateObj = new Date(y, m - 1, d);
  const weekdays = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
  const weekday = weekdays[dateObj.getDay()];
  const dd = String(d).padStart(2, '0');
  const mm = String(m).padStart(2, '0');
  return {
    formattedDate: `${dd}/${mm}/${y}`,
    weekday
  };
};

export const OccurrenceTrackerView: React.FC<OccurrenceTrackerViewProps> = ({
  machinesList,
  selectedMachine,
  onSelectMachine,
  partQuery,
  onPartQueryChange,
  textQuery,
  onTextQueryChange,
  dateMode,
  onDateModeChange,
  selectedMonth,
  onSelectedMonthChange,
  startDate,
  onStartDateChange,
  endDate,
  onEndDateChange,
  onlyOccurrences,
  onToggleOnlyOccurrences,
  results,
  loading,
  onOpenDayReport,
  onClearFilters
}) => {
  // Navegação entre meses
  const handleShiftMonth = (delta: number) => {
    if (!selectedMonth || !selectedMonth.includes('-')) return;
    const [y, m] = selectedMonth.split('-').map(Number);
    const date = new Date(y, m - 1 + delta, 1);
    const newY = date.getFullYear();
    const newM = String(date.getMonth() + 1).padStart(2, '0');
    onSelectedMonthChange(`${newY}-${newM}`);
  };

  // Atalhos rápidos para período
  const handleSetQuickPeriod = (type: 'THIS_MONTH' | 'LAST_15_DAYS' | 'LAST_30_DAYS') => {
    onDateModeChange('PERIOD');
    const today = new Date();
    const todayStr = getLocalDateString(today);

    if (type === 'THIS_MONTH') {
      const firstDay = `${todayStr.slice(0, 7)}-01`;
      onStartDateChange(firstDay);
      onEndDateChange(todayStr);
    } else if (type === 'LAST_15_DAYS') {
      const past = new Date(today);
      past.setDate(past.getDate() - 15);
      onStartDateChange(getLocalDateString(past));
      onEndDateChange(todayStr);
    } else if (type === 'LAST_30_DAYS') {
      const past = new Date(today);
      past.setDate(past.getDate() - 30);
      onStartDateChange(getLocalDateString(past));
      onEndDateChange(todayStr);
    }
  };

  // Agrupamento dos resultados por data
  const groupedByDate = useMemo(() => {
    const map = new Map<string, GlobalSearchResult[]>();
    results.forEach((item) => {
      const list = map.get(item.date) || [];
      list.push(item);
      map.set(item.date, list);
    });
    // Converte para array ordenado por data decrescente
    return Array.from(map.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [results]);

  const totalOccurrencesCount = results.filter(r => r.hasOccurrence).length;
  const totalDaysCount = groupedByDate.length;

  return (
    <div className="space-y-4 animate-fade-in">
      {/* ── PAINEL DE FILTROS SUPERIOR (RESPONSIVO E COMPLETO) ── */}
      <div className="no-print bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 sm:p-4 shadow-xl space-y-3.5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-red-600/15 border border-red-500/30 flex items-center justify-center text-red-600 dark:text-red-500 shrink-0">
              <Search className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white tracking-tight">
                Rastreamento de Ocorrências & Peças
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Filtre por máquina ou peça e veja todos os dias que tiveram apontamento no mês ou período.
              </p>
            </div>
          </div>

          {/* Alternador do Modo de Data (Mês vs Período) */}
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-950 p-1 rounded-xl border border-slate-200 dark:border-slate-800 self-start lg:self-auto">
            <button
              type="button"
              onClick={() => onDateModeChange('MONTH')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${dateMode === 'MONTH'
                ? 'bg-red-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
            >
              <CalendarDays className="w-3.5 h-3.5" />
              <span>Por Mês</span>
            </button>

            <button
              type="button"
              onClick={() => onDateModeChange('PERIOD')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${dateMode === 'PERIOD'
                ? 'bg-red-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Por Período (De / Até)</span>
            </button>
          </div>
        </div>

        {/* ── SEGUNDA LINHA: SELETOR TEMPORAL (MÊS OU PERÍODO) ── */}
        <div className="flex flex-wrap items-center gap-3 bg-slate-100 dark:bg-slate-950/60 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800/80">
          {dateMode === 'MONTH' ? (
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">Mês selecionado:</span>
              <div className="flex items-center gap-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-1">
                <button
                  type="button"
                  onClick={() => handleShiftMonth(-1)}
                  className="p-1 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  title="Mês anterior"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>

                <div className="flex items-center px-2 text-xs font-bold text-red-600 dark:text-red-400 font-mono">
                  <input
                    type="month"
                    value={selectedMonth}
                    onChange={(e) => e.target.value && onSelectedMonthChange(e.target.value)}
                    className="bg-transparent text-red-600 dark:text-red-400 font-mono text-xs focus:outline-none cursor-pointer border-none p-0"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => handleShiftMonth(1)}
                  className="p-1 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  title="Próximo mês"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {selectedMonth !== getLocalDateString().slice(0, 7) && (
                <button
                  type="button"
                  onClick={() => onSelectedMonthChange(getLocalDateString().slice(0, 7))}
                  className="text-[11px] font-bold text-red-600 dark:text-red-400 hover:text-red-700 dark:hover:text-white cursor-pointer px-2 py-1 rounded-lg bg-red-500/10 hover:bg-red-500/20 transition-colors"
                >
                  Mês Atual
                </button>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">De:</span>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => onStartDateChange(e.target.value)}
                  className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-red-500 cursor-pointer"
                />
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">Até:</span>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => onEndDateChange(e.target.value)}
                  className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:border-red-500 cursor-pointer"
                />
              </div>

              {/* Atalhos Rápidos de Período */}
              <div className="flex items-center gap-1 text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                <span className="hidden md:inline mr-1 text-slate-400 dark:text-slate-500">•</span>
                <button
                  type="button"
                  onClick={() => handleSetQuickPeriod('THIS_MONTH')}
                  className="px-2 py-1 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 hover:text-red-600 dark:hover:text-red-400 border border-slate-200 dark:border-slate-800 transition-colors cursor-pointer"
                >
                  Este Mês
                </button>
                <button
                  type="button"
                  onClick={() => handleSetQuickPeriod('LAST_15_DAYS')}
                  className="px-2 py-1 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 hover:text-red-600 dark:hover:text-red-400 border border-slate-200 dark:border-slate-800 transition-colors cursor-pointer"
                >
                  Últimos 15 Dias
                </button>
                <button
                  type="button"
                  onClick={() => handleSetQuickPeriod('LAST_30_DAYS')}
                  className="px-2 py-1 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 hover:text-red-600 dark:hover:text-red-400 border border-slate-200 dark:border-slate-800 transition-colors cursor-pointer"
                >
                  Últimos 30 Dias
                </button>
              </div>
            </div>
          )}
        </div>

        {/* ── TERCEIRA LINHA: MÁQUINA, PEÇA, TEXTO E TOGGLES ── */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {/* Filtro de Máquina */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
              Máquina / Célula:
            </label>
            <select
              value={selectedMachine}
              onChange={(e) => onSelectMachine(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:border-red-500 cursor-pointer"
            >
              <option value="ALL">Todas as Máquinas</option>
              {machinesList.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          {/* Filtro de Peça Usinada */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
              Peça Usinada (4 dígitos):
            </label>
            <div className="relative">
              <input
                type="text"
                value={partQuery}
                onChange={(e) => onPartQueryChange(e.target.value)}
                placeholder="Ex: 2736"
                maxLength={8}
                className="w-full px-2.5 py-1.5 pl-8 pr-7 rounded-xl bg-white dark:bg-slate-950 border border-amber-500/50 text-xs font-bold text-amber-600 dark:text-amber-400 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-amber-400 uppercase font-sans"
              />
              <span className="w-3.5 h-3.5 text-amber-500 absolute left-2.5 top-2 font-bold text-[10px]">
                ⚙️
              </span>
              {partQuery && (
                <button
                  type="button"
                  onClick={() => onPartQueryChange('')}
                  className="absolute right-2 top-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white text-xs cursor-pointer"
                  title="Limpar filtro de peça"
                >
                  ✕
                </button>
              )}
            </div>
          </div>

          {/* Filtro de Texto Livre na Anotação */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
              Texto na ocorrência:
            </label>
            <div className="relative">
              <input
                type="text"
                value={textQuery}
                onChange={(e) => onTextQueryChange(e.target.value)}
                placeholder="Ex: quebra, gabarito, cota..."
                className="w-full px-2.5 py-1.5 pl-8 pr-7 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-red-500 uppercase"
              />
              <Search className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 absolute left-2.5 top-2" />
              {textQuery && (
                <button
                  type="button"
                  onClick={() => onTextQueryChange('')}
                  className="absolute right-2 top-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white text-xs cursor-pointer"
                  title="Limpar busca de texto"
                >
                  ✕
                </button>
              )}
            </div>
          </div>

          {/* Toggle de Apenas Ocorrências Reais */}
          <div className="flex flex-col justify-end">
            <button
              type="button"
              onClick={onToggleOnlyOccurrences}
              className={`w-full py-2 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${onlyOccurrences
                ? 'bg-red-500/15 border-red-500/70 text-red-600 dark:text-red-400 shadow-xs'
                : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              title="Filtrar apenas registros que possuem anotações reais (ignora células com apenas 'OK')"
            >
              <AlertCircle className="w-3.5 h-3.5 text-red-500 shrink-0" />
              <span className="truncate">Apenas Ocorrências Reais</span>
            </button>
          </div>
        </div>
      </div>

      {/* ── BARRA DE RESUMO DOS RESULTADOS & BOTÕES ── */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-3 shadow-md">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="flex items-center gap-1.5 font-bold text-slate-900 dark:text-white">
            <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
            <span>Resultado:</span>
          </div>

          {loading ? (
            <div className="flex items-center gap-1.5 text-red-600 dark:text-red-400">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Consultando diários anteriores...</span>
            </div>
          ) : (
            <span className="font-mono text-slate-700 dark:text-slate-300">
              {onlyOccurrences ? (
                <>
                  <strong className="text-red-600 dark:text-red-400">{results.length}</strong> {results.length === 1 ? 'ocorrência' : 'ocorrências'}
                </>
              ) : (
                <>
                  <strong className="text-red-600 dark:text-red-400">{results.length}</strong> {results.length === 1 ? 'registro' : 'registros'}
                  {totalOccurrencesCount > 0 && totalOccurrencesCount !== results.length && (
                    <> (<strong className="text-red-600 dark:text-red-400">{totalOccurrencesCount}</strong> com ocorrência)</>
                  )}
                </>
              )}
              {totalDaysCount > 0 && (
                <> em <strong className="text-slate-900 dark:text-white">{totalDaysCount}</strong> {totalDaysCount === 1 ? 'dia' : 'dias'}</>
              )}
            </span>
          )}

          {/* Badges dos Filtros Aplicados */}
          {selectedMachine !== 'ALL' && (
            <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-white font-mono text-[10px] font-bold border border-slate-200 dark:border-slate-700">
              Máquina: {selectedMachine}
            </span>
          )}
          {partQuery && (
            <span className="px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-700 dark:text-amber-300 font-sans text-[10px] font-bold border border-amber-500/40">
              Peça: {partQuery}
            </span>
          )}
          {onlyOccurrences && (
            <span className="px-2 py-0.5 rounded-md bg-red-500/20 text-red-600 dark:text-red-300 text-[10px] font-semibold border border-red-500/40">
              Apenas Ocorrências
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 ml-auto">
          <button
            type="button"
            onClick={onClearFilters}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 hover:border-red-500 text-xs text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer transition-colors"
            title="Limpar todos os filtros e voltar aos padrões"
          >
            <RotateCcw className="w-3 h-3 text-slate-400" />
            <span>Resetar Filtros</span>
          </button>
        </div>
      </div>

      {/* ── LISTA DOS DIAS QUE TIVERAM OCORRÊNCIA NAQUELA CÉLULA / PEÇA ── */}
      {loading ? (
        <div className="py-16 text-center text-slate-500 dark:text-slate-400 text-xs flex flex-col items-center justify-center gap-3">
          <Loader2 className="w-8 h-8 animate-spin text-red-500" />
          <span>Buscando ocorrências no histórico de relatórios...</span>
        </div>
      ) : groupedByDate.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center space-y-2 shadow-md">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 flex items-center justify-center mx-auto mb-2">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Nenhuma ocorrência encontrada
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
            {selectedMachine !== 'ALL' || partQuery || textQuery
              ? 'Não foram encontrados registros para os filtros selecionados no período. Tente alterar a máquina, remover o código da peça ou ampliar as datas pesquisadas.'
              : 'Nenhum apontamento com ocorrência registrado para o período.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {groupedByDate.map(([dateStr, items]) => {
            const { formattedDate, weekday } = formatDateBrWithWeekday(dateStr);
            const occurrencesInDay = items.filter(it => it.hasOccurrence).length;

            return (
              <div
                key={dateStr}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-lg transition-all hover:border-slate-300 dark:hover:border-slate-700"
              >
                {/* Cabeçalho do Dia */}
                <div className="bg-slate-50 dark:bg-slate-950/80 px-3.5 py-2.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono font-bold text-red-600 dark:text-red-400 flex items-center gap-1.5">
                      📅 {formattedDate}
                    </span>
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      ({weekday})
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                      {items.length} {items.length === 1 ? 'apontamento' : 'apontamentos'}
                      {occurrencesInDay > 0 && ` • ${occurrencesInDay} com ocorrência`}
                    </span>
                  </div>

                  {/* Botão de Abrir o Diário Deste Dia no Modo Leitura */}
                  <button
                    type="button"
                    onClick={() => onOpenDayReport(dateStr, items[0]?.shiftKey, items[0]?.machine)}
                    className="group inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white dark:bg-slate-900 hover:bg-red-600 text-slate-700 dark:text-slate-300 hover:text-white border border-slate-200 dark:border-slate-800 hover:border-red-500 text-[11px] font-bold transition-all cursor-pointer shadow-xs"
                    title={`Abrir o relatório completo de ${formattedDate} na tela principal`}
                  >
                    <span>Abrir Diário Deste Dia</span>
                    <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                  </button>
                </div>

                {/* Itens do Dia (Turnos e Células) */}
                <div className="divide-y divide-slate-100 dark:divide-slate-800/60 p-1 sm:p-2">
                  {items.map((item, idx) => {
                    const isRealOcc = item.hasOccurrence;

                    return (
                      <div
                        key={`${item.date}-${item.shiftKey}-${item.machine}-${idx}`}
                        className={`p-2.5 sm:p-3 rounded-xl transition-colors ${isRealOcc
                          ? 'bg-red-500/[0.04] border border-red-500/20 my-1'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/30'
                          }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            {/* Turno */}
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200">
                              {item.shiftName}
                            </span>

                            {/* Máquina */}
                            <span className="text-xs font-bold text-slate-900 dark:text-white font-mono tracking-wide">
                              {item.machine}
                            </span>

                            {/* Peça Usinada */}
                            {item.part && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-amber-600 dark:text-amber-400 font-sans font-bold text-[10px]">
                                Peça: {item.part}
                              </span>
                            )}

                            {/* Operador */}
                            {item.operatorName && (
                              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                • Operador: <strong className="text-slate-700 dark:text-slate-300">{item.operatorName}</strong>
                              </span>
                            )}
                          </div>

                          {isRealOcc && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-red-600 dark:text-red-400 bg-red-500/15 border border-red-500/30 px-1.5 py-0.5 rounded">
                              <AlertCircle className="w-3 h-3" />
                              <span>Ocorrência Registrada</span>
                            </span>
                          )}
                        </div>

                        {/* Texto da Ocorrência / Anotação */}
                        <div className="mt-1">
                          <p className={`text-xs whitespace-pre-wrap leading-relaxed ${isRealOcc
                            ? 'text-slate-900 dark:text-slate-100 font-medium'
                            : 'text-slate-600 dark:text-slate-400'
                            }`}>
                            {item.noteText || item.text || 'Sem anotações adicionais.'}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
