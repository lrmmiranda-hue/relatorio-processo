import React from 'react';
import { 
  X, 
  Sun, 
  Moon, 
  Search, 
  Filter, 
  LogOut, 
  LogIn, 
  User as UserIcon, 
  FileText, 
  RotateCcw,
  Check,
  CalendarDays,
  History,
  ChevronRight
} from 'lucide-react';
import type { UserProfile } from '../types';
import logo1Img from '../assets/logo1.png';

interface MenuDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  // Usuário
  userProfile: UserProfile | null;
  onOpenLogin: () => void;
  onLogout: () => void;
  // Tema
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  // Filtros de Máquinas
  searchQuery: string;
  onSearchChange: (query: string) => void;
  selectedMachineFilter: string;
  onMachineFilterChange: (machine: string) => void;
  allMachinesList: string[];
  onlyWithNotes: boolean;
  onToggleOnlyWithNotes: () => void;
  selectedShiftFilter: 'ALL' | 'shift1' | 'shift2' | 'shift3';
  onShiftFilterChange: (shift: 'ALL' | 'shift1' | 'shift2' | 'shift3') => void;
  totalMachinesCount: number;
  filteredMachinesCount: number;
  onClearFilters: () => void;
  onSearchByMonth?: (monthStr?: string) => void;
  onSearchByMachine?: (machine: string) => void;
  onOpenOccurrences?: () => void;
  selectedDate?: string;
}

export const MenuDrawer: React.FC<MenuDrawerProps> = ({
  isOpen,
  onClose,
  userProfile,
  onOpenLogin,
  onLogout,
  theme,
  onToggleTheme,
  searchQuery,
  onSearchChange,
  selectedMachineFilter,
  onMachineFilterChange,
  allMachinesList,
  onlyWithNotes,
  onToggleOnlyWithNotes,
  selectedShiftFilter,
  onShiftFilterChange,
  totalMachinesCount,
  filteredMachinesCount,
  onClearFilters,
  onSearchByMonth,
  onSearchByMachine,
  onOpenOccurrences,
  selectedDate
}) => {
  if (!isOpen) return null;

  const hasActiveFilters = Boolean(
    searchQuery.trim() || 
    onlyWithNotes || 
    selectedShiftFilter !== 'ALL' || 
    selectedMachineFilter !== 'ALL'
  );
  const isAdmin = userProfile?.role === 'ADMIN';

  return (
    <div className="fixed inset-0 z-50 bg-slate-950 dark:bg-[#131418] text-slate-100 flex flex-col h-screen w-screen animate-fade-in no-print overflow-hidden select-none">
      {/* ── CABEÇALHO DA TELA DE MENU ── */}
      <header className="px-4 py-3 sm:px-6 sm:py-4 border-b border-slate-800 bg-slate-900 dark:bg-[#131418] flex items-center justify-between shrink-0 shadow-sm">
        <div className="flex items-center gap-3">
          <img src={logo1Img} alt="ATMS" className="h-7 sm:h-8 w-auto object-contain shrink-0" />
          <div>
            <h1 className="text-sm sm:text-base font-bold text-white tracking-wide leading-tight">
              Menu do Sistema
            </h1>
            <p className="text-[10px] sm:text-[11px] text-slate-400">
              Ajustes, Filtros, Rastreamento e Sessão
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 transition-colors cursor-pointer text-xs font-semibold"
          title="Fechar menu e voltar"
        >
          <X className="w-4 h-4" />
          <span>Fechar</span>
        </button>
      </header>

      {/* ── CORPO COM ROLAGEM E CONTEÚDO EXPANDIDO ── */}
      <div className="flex-1 overflow-y-auto custom-scrollbar p-4 sm:p-6 lg:p-8">
        <div className="max-w-4xl mx-auto space-y-4 sm:space-y-6">
          
          {/* GRADE SUPERIOR: SESSÃO DO USUÁRIO & APARÊNCIA */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* 1. SESSÃO DO USUÁRIO */}
            <div className="bg-slate-900 dark:bg-[#1a1c23] border border-slate-800 rounded-2xl p-4 space-y-3 shadow-md">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Identificação do Usuário
                </span>
                {userProfile && (
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                    isAdmin ? 'bg-red-500/20 text-red-400 border border-red-500/30' : 'bg-slate-800 text-slate-300'
                  }`}>
                    {isAdmin ? 'ADMINISTRADOR' : 'OPERADOR'}
                  </span>
                )}
              </div>

              {userProfile ? (
                <div className="space-y-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-red-600/20 border border-red-500/30 flex items-center justify-center text-red-500 font-bold shrink-0">
                      <UserIcon className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-bold text-white truncate">
                        {userProfile.username || userProfile.name || 'Usuário'}
                      </div>
                      <div className="text-xs text-slate-400 truncate">
                        {userProfile.email || 'Acesso Local ATMS'}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      onLogout();
                      onClose();
                    }}
                    className="w-full py-2.5 px-3 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/30 text-red-300 hover:text-red-200 text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Desconectar da Conta</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-xs text-slate-400">
                    Você está navegando em modo leitura. Conecte-se para habilitar o preenchimento de apontamentos.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      onOpenLogin();
                      onClose();
                    }}
                    className="w-full py-2.5 px-3 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer shadow-md shadow-red-600/20"
                  >
                    <LogIn className="w-4 h-4" />
                    <span>Entrar com Usuário ou Administrador</span>
                  </button>
                </div>
              )}
            </div>

            {/* 2. APARÊNCIA VISUAL (TEMA CLARO / ESCURO) */}
            <div className="bg-slate-900 dark:bg-[#1a1c23] border border-slate-800 rounded-2xl p-4 space-y-3 shadow-md flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Aparência Visual
                  </span>
                  <span className="text-xs font-semibold text-red-400">
                    {theme === 'dark' ? 'Modo Escuro' : 'Modo Claro'}
                  </span>
                </div>
                <p className="text-xs text-slate-400">
                  Alterne entre o tema escuro (carbon) e o tema claro para facilitar a visualização.
                </p>
              </div>

              <button
                type="button"
                onClick={onToggleTheme}
                className="w-full py-2.5 px-3 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-700 text-xs font-bold flex items-center justify-between transition-all cursor-pointer group"
              >
                <div className="flex items-center gap-2">
                  {theme === 'dark' ? (
                    <>
                      <Sun className="w-4 h-4 text-amber-400 group-hover:rotate-45 transition-transform" />
                      <span className="text-slate-200">Mudar para Modo Claro</span>
                    </>
                  ) : (
                    <>
                      <Moon className="w-4 h-4 text-red-500" />
                      <span className="text-slate-200">Mudar para Modo Escuro</span>
                    </>
                  )}
                </div>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                  Alternar
                </span>
              </button>
            </div>
          </div>

          {/* 3. AÇÕES RÁPIDAS & HISTÓRICO */}
          <div className="bg-slate-900 dark:bg-[#1a1c23] border border-slate-800 rounded-2xl p-4 space-y-3 shadow-md">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
              Consultas & Rastreamento Histórico
            </span>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {onOpenOccurrences && (
                <button
                  type="button"
                  onClick={() => {
                    onOpenOccurrences();
                    onClose();
                  }}
                  className="w-full py-3 px-4 rounded-xl bg-red-600/15 hover:bg-red-600/25 border border-red-500/40 text-xs font-bold text-red-300 hover:text-white flex items-center justify-between transition-all cursor-pointer shadow-sm group"
                >
                  <div className="flex items-center gap-2.5">
                    <Search className="w-4 h-4 text-red-400 group-hover:scale-110 transition-transform" />
                    <span>Rastrear Ocorrências (Mês / Período)</span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-red-400/70" />
                </button>
              )}

              {onSearchByMonth && selectedDate && (
                <button
                  type="button"
                  onClick={() => {
                    onSearchByMonth(selectedDate.slice(0, 7));
                    onClose();
                  }}
                  className="w-full py-3 px-4 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-700 hover:border-red-500/40 text-xs font-bold text-slate-300 hover:text-red-400 flex items-center justify-between transition-colors cursor-pointer group"
                >
                  <div className="flex items-center gap-2.5">
                    <CalendarDays className="w-4 h-4 text-red-500 group-hover:scale-110 transition-transform" />
                    <span>Ver Dados do Mês ({selectedDate.slice(5, 7)}/{selectedDate.slice(0, 4)})</span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-500" />
                </button>
              )}
            </div>
          </div>

          {/* 4. FILTROS DA TABELA / DIÁRIO */}
          <div className="bg-slate-900 dark:bg-[#1a1c23] border border-slate-800 rounded-2xl p-4 space-y-4 shadow-md">
            <div className="flex items-center justify-between pb-2 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <Filter className="w-4 h-4 text-red-500" />
                <span className="text-xs font-bold uppercase tracking-wider text-white">
                  Filtros de Máquinas e Apontamentos
                </span>
              </div>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={onClearFilters}
                  className="flex items-center gap-1 text-xs font-bold text-red-400 hover:text-red-300 transition-colors cursor-pointer"
                  title="Resetar filtros da tabela"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Limpar Filtros</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Campo de Busca Histórica / Global */}
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Buscar em todos os relatórios e datas:
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => onSearchChange(e.target.value)}
                    placeholder="Ex: 504, inserto, manutenção..."
                    className="w-full px-3 py-2 pl-9 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-red-500"
                  />
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => onSearchChange('')}
                      className="absolute right-2.5 top-2.5 text-slate-400 hover:text-white text-xs cursor-pointer"
                    >
                      ✕
                    </button>
                  )}
                </div>
              </div>

              {/* Filtro das Máquinas */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-slate-300">
                    Filtrar máquina específica:
                  </label>
                  {selectedMachineFilter !== 'ALL' && onSearchByMachine && (
                    <button
                      type="button"
                      onClick={() => {
                        onSearchByMachine(selectedMachineFilter);
                        onClose();
                      }}
                      className="flex items-center gap-1 text-[11px] font-bold text-red-400 hover:text-white cursor-pointer"
                      title={`Ver todo o histórico da ${selectedMachineFilter}`}
                    >
                      <History className="w-3 h-3" />
                      <span>Ver Histórico</span>
                    </button>
                  )}
                </div>
                <select
                  value={selectedMachineFilter}
                  onChange={(e) => onMachineFilterChange(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs font-semibold text-slate-100 focus:outline-none focus:border-red-500 cursor-pointer"
                >
                  <option value="ALL">Todas as Máquinas</option>
                  {allMachinesList.map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Filtro por Turno */}
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Visualizar apontamentos do turno:
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-slate-950 p-1.5 rounded-xl border border-slate-800">
                {[
                  { id: 'ALL', label: 'Todos os Turnos' },
                  { id: 'shift1', label: '1º Turno' },
                  { id: 'shift2', label: '2º Turno' },
                  { id: 'shift3', label: '3º Turno' }
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onShiftFilterChange(item.id as any)}
                    className={`py-2 px-2 rounded-lg text-xs font-bold transition-all cursor-pointer text-center ${
                      selectedShiftFilter === item.id
                        ? 'bg-red-600 text-white shadow-sm'
                        : 'text-slate-400 hover:text-white hover:bg-slate-900'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Toggle Apenas com Apontamento & Contador */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={onToggleOnlyWithNotes}
                className={`flex-1 flex items-center justify-between p-3 rounded-xl border transition-all cursor-pointer ${
                  onlyWithNotes
                    ? 'bg-red-500/15 border-red-500/40 text-red-500 dark:text-red-400 font-bold'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-red-500" />
                  <span className="text-xs font-bold">Apenas com Apontamento</span>
                </div>
                <div className={`w-4 h-4 rounded-md border flex items-center justify-center ${
                  onlyWithNotes
                    ? 'bg-red-600 border-red-500 text-white'
                    : 'border-slate-700 bg-slate-900'
                }`}>
                  {onlyWithNotes && <Check className="w-3 h-3 stroke-[3]" />}
                </div>
              </button>

              <div className="flex items-center justify-between sm:justify-end gap-2 text-xs text-slate-400 px-1">
                <span>Células encontradas:</span>
                <span className="font-mono font-bold text-red-500 dark:text-red-400 text-sm">
                  {filteredMachinesCount} <span className="text-slate-500 text-xs">/ {totalMachinesCount}</span>
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ── RODAPÉ FIXO COM BOTÕES DE AÇÃO ── */}
      <footer className="p-4 border-t border-slate-800 bg-slate-900 dark:bg-[#131418] shrink-0">
        <div className="max-w-4xl mx-auto flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-3 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold text-xs sm:text-sm transition-all cursor-pointer shadow-lg shadow-red-600/30 text-center flex items-center justify-center gap-2"
          >
            <span>Ver Tabela com estes Filtros</span>
          </button>
        </div>
      </footer>
    </div>
  );
};
