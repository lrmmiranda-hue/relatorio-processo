import { useState, useEffect, useMemo, useRef } from 'react';
import {
  Clock,
  Save,
  Lock,
  Unlock,
  CheckCircle2,
  Trash2,
  Search,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  X,
  Loader2,
  FileText,
  Eye,
  PenLine,
  Menu,
  Filter,
  History,
  ArrowRight,
  Sun,
  Moon,
  LogOut,
  Printer,
  CalendarDays,
  User as UserIcon
} from 'lucide-react';
import logo1Img from './assets/logo1.png';
import {
  auth,
  getDailyReportFirebase,
  getInheritedMachineParts,
  saveDailyReportFirebase,
  getUserProfileFirebase,
  searchAllDailyReportsFirebase
} from './firebase';
import type { GlobalSearchResult } from './firebase';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import type { User } from 'firebase/auth';
import type { DailyProcessReport, ShiftReport, UserProfile } from './types';
import {
  SHIFTS_CONFIG,
  getLocalDateString,
  isShiftTimeActive,
  getCurrentActiveShift
} from './shiftUtils';
import type { ShiftKey } from './shiftUtils';
import { DEFAULT_MACHINES, INITIAL_MACHINE_PARTS, sanitizePartCode } from './constants/machines';
import { LoginModal } from './components/LoginModal';
import { MenuDrawer } from './components/MenuDrawer';
import { MachineMatrixView } from './components/MachineMatrixView';
import { OccurrenceTrackerView } from './components/OccurrenceTrackerView';
import { UppercaseTextarea } from './components/UppercaseTextarea';

const getEmptyShift = (): ShiftReport => ({
  operatorName: '',
  generalDescription: '',
  machines: {}
});

export default function App() {
  // Modo de visualização: 'READ' (Modo Leitura Diário), 'EDIT' (Preenchimento) ou 'OCCURRENCES' (Rastreamento por Mês/Período)
  const [viewMode, setViewMode] = useState<'READ' | 'EDIT' | 'OCCURRENCES'>('READ');

  // Data e Turno selecionados
  const [selectedDate, setSelectedDate] = useState<string>(() => getLocalDateString());
  const [activeShift, setActiveShift] = useState<ShiftKey>(() => getCurrentActiveShift());

  // Relatório do dia carregado sob demanda (1 único documento por vez)
  const [report, setReport] = useState<DailyProcessReport | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [saveSuccess, setSaveSuccess] = useState<boolean>(false);

  // Usuário e autenticação
  const [, setCurrentUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);

  // Tema da Interface: Modo Escuro vs Modo Claro
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    return (localStorage.getItem('relatorio_processo_theme') as 'dark' | 'light') || 'dark';
  });

  useEffect(() => {
    localStorage.setItem('relatorio_processo_theme', theme);
    if (theme === 'light') {
      document.documentElement.classList.add('light');
      document.documentElement.classList.remove('dark');
    } else {
      document.documentElement.classList.add('dark');
      document.documentElement.classList.remove('light');
    }
  }, [theme]);

  const toggleTheme = () => {
    setTheme(prev => prev === 'dark' ? 'light' : 'dark');
  };

  // Menu lateral drawer
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  // Menu popup dos turnos no celular
  const [isMobileShiftMenuOpen, setIsMobileShiftMenuOpen] = useState(false);
  // Menu popup do perfil / login circular
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);

  // Nomes dos meses em português para formatação amigável
  const MONTH_NAMES_BR: Record<string, string> = {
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

  const formatMonthYearBr = (monthKey: string) => {
    if (!monthKey || !monthKey.includes('-')) return monthKey || '';
    const [y, m] = monthKey.split('-');
    const name = MONTH_NAMES_BR[m] || m;
    return `${name} de ${y}`;
  };

  // Filtros de interface
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedMachineFilter, setSelectedMachineFilter] = useState<string>('ALL');
  const [filterOnlyWithNotes, setFilterOnlyWithNotes] = useState(false);
  const [selectedShiftFilter, setSelectedShiftFilter] = useState<'ALL' | 'shift1' | 'shift2' | 'shift3'>('ALL');

  // Busca Global em Todos os Relatórios e Datas (Texto, Mês Inteiro ou Máquina Específica)
  const [globalSearchResults, setGlobalSearchResults] = useState<GlobalSearchResult[]>([]);
  const [isSearchingGlobal, setIsSearchingGlobal] = useState<boolean>(false);
  const [hasSearchedGlobal, setHasSearchedGlobal] = useState<boolean>(false);
  const [globalSearchMode, setGlobalSearchMode] = useState<{
    type: 'TEXT' | 'MONTH' | 'MACHINE';
    target: string;
  }>({ type: 'TEXT', target: '' });

  // ── ESTADOS EXCLUSIVOS DO RASTREAMENTO DE OCORRÊNCIAS POR MÊS OU PERÍODO ──
  const [occurrenceDateMode, setOccurrenceDateMode] = useState<'MONTH' | 'PERIOD'>('MONTH');
  const [occurrenceMonth, setOccurrenceMonth] = useState<string>(() => selectedDate.slice(0, 7));
  const [occurrenceStartDate, setOccurrenceStartDate] = useState<string>(() => `${selectedDate.slice(0, 7)}-01`);
  const [occurrenceEndDate, setOccurrenceEndDate] = useState<string>(() => selectedDate);
  const [occurrenceMachine, setOccurrenceMachine] = useState<string>('ALL');
  const [occurrencePart, setOccurrencePart] = useState<string>('');
  const [occurrenceText, setOccurrenceText] = useState<string>('');
  const [occurrenceOnlyReal, setOccurrenceOnlyReal] = useState<boolean>(true);
  const [occurrenceResults, setOccurrenceResults] = useState<GlobalSearchResult[]>([]);
  const [isLoadingOccurrences, setIsLoadingOccurrences] = useState<boolean>(false);

  // Busca de ocorrências com debounce
  const fetchOccurrences = async (overrides?: {
    machine?: string;
    part?: string;
    query?: string;
    onlyOccurrences?: boolean;
    month?: string;
    startDate?: string;
    endDate?: string;
  }) => {
    setIsLoadingOccurrences(true);
    try {
      const targetM = overrides?.machine !== undefined ? overrides.machine : occurrenceMachine;
      const targetP = overrides?.part !== undefined ? overrides.part : occurrencePart;
      const targetQ = overrides?.query !== undefined ? overrides.query : occurrenceText;
      const onlyOcc = overrides?.onlyOccurrences !== undefined ? overrides.onlyOccurrences : occurrenceOnlyReal;
      const mode = overrides?.month ? 'MONTH' : (overrides?.startDate ? 'PERIOD' : occurrenceDateMode);

      const opts: any = {
        machine: targetM,
        part: targetP,
        query: targetQ,
        onlyOccurrences: onlyOcc
      };

      if (mode === 'MONTH') {
        opts.month = overrides?.month || occurrenceMonth;
      } else {
        opts.startDate = overrides?.startDate || occurrenceStartDate;
        opts.endDate = overrides?.endDate || occurrenceEndDate;
      }

      const res = await searchAllDailyReportsFirebase(opts);
      setOccurrenceResults(res);
    } catch (err) {
      console.error('Erro ao buscar ocorrências:', err);
    } finally {
      setIsLoadingOccurrences(false);
    }
  };

  // Carrega ocorrências sempre que estiver no modo OCCURRENCES ou mudar algum filtro
  useEffect(() => {
    if (viewMode !== 'OCCURRENCES') return;
    const timer = setTimeout(() => {
      fetchOccurrences();
    }, 250);
    return () => clearTimeout(timer);
  }, [
    viewMode,
    occurrenceDateMode,
    occurrenceMonth,
    occurrenceStartDate,
    occurrenceEndDate,
    occurrenceMachine,
    occurrencePart,
    occurrenceText,
    occurrenceOnlyReal
  ]);

  // Transições inteligentes para a tela de ocorrências
  const handleOpenMachineOccurrences = (machine: string) => {
    setOccurrenceMachine(machine);
    setViewMode('OCCURRENCES');
  };

  const handleOpenMonthOccurrences = (monthStr?: string) => {
    const targetM = monthStr || selectedDate.slice(0, 7);
    setOccurrenceDateMode('MONTH');
    setOccurrenceMonth(targetM);
    setViewMode('OCCURRENCES');
  };

  // Abrir o relatório completo de um dia específico que teve ocorrência
  const handleOpenDayReport = (dateStr: string, shiftKey?: 'shift1' | 'shift2' | 'shift3', machine?: string) => {
    setSelectedDate(dateStr);
    if (shiftKey) {
      setActiveShift(shiftKey);
      setSelectedShiftFilter(shiftKey);
    }
    if (machine && machine !== 'ALL') {
      setSelectedMachineFilter(machine);
    }
    setViewMode('READ');
  };

  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      if (globalSearchMode.type === 'TEXT') {
        setGlobalSearchResults([]);
        setHasSearchedGlobal(false);
      }
      return;
    }

    const timer = setTimeout(async () => {
      setIsSearchingGlobal(true);
      setHasSearchedGlobal(true);
      setGlobalSearchMode({ type: 'TEXT', target: q });
      try {
        const results = await searchAllDailyReportsFirebase(q);
        setGlobalSearchResults(results);
      } catch (err) {
        console.error('Erro na pesquisa global:', err);
      } finally {
        setIsSearchingGlobal(false);
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  const handleClearFilters = () => {
    setSelectedDate(getLocalDateString());
    setSearchQuery('');
    setSelectedMachineFilter('ALL');
    setFilterOnlyWithNotes(false);
    setSelectedShiftFilter('ALL');
    setGlobalSearchResults([]);
    setHasSearchedGlobal(false);
    setGlobalSearchMode({ type: 'TEXT', target: '' });
  };

  // Bloqueio de segurança: Não permite tela do processo (edição) se não estiver conectado a um usuário
  useEffect(() => {
    if (!userProfile && viewMode === 'EDIT') {
      setViewMode('READ');
    }
  }, [userProfile, viewMode]);

  // Relógio em tempo real
  const [currentTime, setCurrentTime] = useState<Date>(new Date());
  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Monitora autenticação do Firebase e restaura sessão salva de Usuário
  useEffect(() => {
    const savedUserStr = localStorage.getItem('relatorio_processo_active_user');
    if (savedUserStr) {
      try {
        const parsed = JSON.parse(savedUserStr);
        setUserProfile(parsed);
      } catch (e) {
        console.error(e);
      }
    }

    const unsub = onAuthStateChanged(auth, async (user) => {
      setCurrentUser(user);
      if (user) {
        const profile = await getUserProfileFirebase(user.uid);
        if (profile) {
          setUserProfile(profile);
          localStorage.setItem('relatorio_processo_active_user', JSON.stringify(profile));
        } else {
          const fallbackProfile: UserProfile = {
            id: user.uid,
            email: user.email || '',
            role: 'ADMIN',
            name: user.displayName || user.email?.split('@')[0] || 'Administrador',
            username: user.email?.split('@')[0] || 'admin'
          };
          setUserProfile(fallbackProfile);
          localStorage.setItem('relatorio_processo_active_user', JSON.stringify(fallbackProfile));
        }
      } else {
        if (!localStorage.getItem('relatorio_processo_active_user')) {
          setUserProfile(null);
        }
      }
    });
    return () => unsub();
  }, []);

  // Desconectar sessão (Usuário ou Administrador)
  const handleLogout = async () => {
    localStorage.removeItem('relatorio_processo_active_user');
    setUserProfile(null);
    setCurrentUser(null);
    setViewMode('READ');
    try {
      await signOut(auth);
    } catch (err) {
      console.warn("Erro ao deslogar:", err);
    }
  };

  // Estados para Salvamento Automático
  const [isAutoSaving, setIsAutoSaving] = useState<boolean>(false);
  const [isDirty, setIsDirty] = useState<boolean>(false);
  const reportRef = useRef<DailyProcessReport | null>(report);
  reportRef.current = report;

  // Busca PONTUAL do relatório da data selecionada com herança automática de peças do dia anterior
  useEffect(() => {
    let isCancelled = false;
    async function loadData() {
      setLoading(true);
      try {
        const [data, inheritedParts] = await Promise.all([
          getDailyReportFirebase(selectedDate),
          getInheritedMachineParts(selectedDate)
        ]);

        if (!isCancelled) {
          setIsDirty(false);
          if (data) {
            // Mescla as peças herdadas do dia anterior para as máquinas sem peça explicitamente alterada
            const mergedParts = { ...inheritedParts, ...(data.machineParts || {}) };
            setReport({
              ...data,
              machineParts: mergedParts
            });
          } else {
            // Inicializa estrutura para o dia com as peças mantidas do dia anterior
            setReport({
              id: selectedDate,
              date: selectedDate,
              machineParts: inheritedParts,
              shifts: {
                shift1: getEmptyShift(),
                shift2: getEmptyShift(),
                shift3: getEmptyShift()
              }
            });
          }
        }
      } catch (err) {
        console.error('Falha ao carregar relatório da data:', err);
      } finally {
        if (!isCancelled) setLoading(false);
      }
    }

    loadData();
    return () => {
      isCancelled = true;
    };
  }, [selectedDate]);

  // Lista consolidada de máquinas (padrão + registradas no relatório ou com peças)
  const allMachines = useMemo(() => {
    const set = new Set([...DEFAULT_MACHINES]);
    if (report) {
      if (report.machineParts) {
        Object.keys(report.machineParts).forEach((m) => set.add(m));
      }
      for (const sk of ['shift1', 'shift2', 'shift3'] as const) {
        const shiftObj = report.shifts?.[sk];
        if (shiftObj?.machines) {
          Object.keys(shiftObj.machines).forEach((m) => set.add(m));
        }
        if (shiftObj?.machineParts) {
          Object.keys(shiftObj.machineParts).forEach((m) => set.add(m));
        }
      }
    }
    return Array.from(set).sort((a, b) => {
      const matchA = a.match(/\d+/);
      const matchB = b.match(/\d+/);
      const numA = matchA ? parseInt(matchA[0], 10) : 999999;
      const numB = matchB ? parseInt(matchB[0], 10) : 999999;
      if (numA !== numB) return numA - numB;
      return a.localeCompare(b);
    });
  }, [report]);

  // Consulta a peça atual da máquina para exibição e edição (com fallback para peças herdadas)
  const getMachinePart = (machineName: string) => {
    const shiftPart = report?.shifts?.[activeShift]?.machineParts?.[machineName];
    if (shiftPart) return shiftPart;
    if (report?.machineParts?.[machineName]) return report.machineParts[machineName];
    return (
      report?.shifts?.shift3?.machineParts?.[machineName] ||
      report?.shifts?.shift2?.machineParts?.[machineName] ||
      report?.shifts?.shift1?.machineParts?.[machineName] ||
      INITIAL_MACHINE_PARTS[machineName] ||
      ''
    );
  };

  // Filtro de máquinas na tela (busca por máquina, peça ou apontamento)
  const filteredMachines = useMemo(() => {
    return allMachines.filter((m) => {
      if (selectedMachineFilter !== 'ALL' && m !== selectedMachineFilter) return false;

      const q = searchQuery.trim().toLowerCase();
      if (q) {
        const matchName = m.toLowerCase().includes(q);
        const partVal = getMachinePart(m).toLowerCase();
        const matchPart = partVal.includes(q);
        const val = (report?.shifts?.[activeShift]?.machines?.[m] || '').toLowerCase();
        const matchText = val.includes(q);
        if (!matchName && !matchText && !matchPart) return false;
      }

      if (filterOnlyWithNotes) {
        const val = report?.shifts?.[activeShift]?.machines?.[m]?.trim();
        return Boolean(val && val.toUpperCase() !== 'OK');
      }
      return true;
    });
  }, [allMachines, selectedMachineFilter, searchQuery, filterOnlyWithNotes, report, activeShift]);
  // Regra de Permissão de Edição: Liberado sempre para ADMIN e dentro do horário para operadores
  const isAdmin = userProfile?.role === 'ADMIN' || Boolean(auth.currentUser);
  const isTimeActive = isShiftTimeActive(activeShift, selectedDate, currentTime);
  const canEdit = isAdmin || isTimeActive;

  // Salvamento Automático: Salva no Firebase 1.2 segundos após o usuário terminar de digitar
  useEffect(() => {
    if (!isDirty || !report || !canEdit) return;

    const timer = setTimeout(async () => {
      try {
        setIsAutoSaving(true);
        if (reportRef.current) {
          await saveDailyReportFirebase(reportRef.current);
          setIsDirty(false);
        }
      } catch (err) {
        console.error('Erro no salvamento automático:', err);
      } finally {
        setIsAutoSaving(false);
      }
    }, 1200);

    return () => clearTimeout(timer);
  }, [report, isDirty, canEdit]);

  // Função para salvar o relatório no Firebase manualmente
  const handleSaveReport = async () => {
    if (!report) return;
    setSaving(true);
    try {
      await saveDailyReportFirebase(report);
      setIsDirty(false);
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 2500);
    } catch (err: any) {
      alert('Erro ao salvar no Firebase: ' + (err.message || err));
    } finally {
      setSaving(false);
    }
  };

  // Modificação de máquina individual (Sempre em MAIÚSCULAS)
  const handleMachineChange = (machineName: string, value: string) => {
    if (!canEdit || !report) return;
    setIsDirty(true);
    const upperVal = value.toUpperCase();
    const currentShift = report.shifts?.[activeShift] || getEmptyShift();
    const updatedMachines = { ...currentShift.machines };
    if (!upperVal.trim()) {
      delete updatedMachines[machineName];
    } else {
      updatedMachines[machineName] = upperVal;
    }

    setReport({
      ...report,
      shifts: {
        ...report.shifts,
        [activeShift]: {
          ...currentShift,
          machines: updatedMachines
        }
      }
    });
  };

  // Modificação da peça produzida na máquina (Sempre em 4 dígitos e MAIÚSCULAS)
  const handlePartChange = (machineName: string, value: string) => {
    if (!canEdit || !report) return;
    setIsDirty(true);
    const sanitizedVal = sanitizePartCode(value);
    const currentShift = report.shifts?.[activeShift] || getEmptyShift();
    const updatedShiftParts = { ...(currentShift.machineParts || {}) };
    const updatedDayParts = { ...(report.machineParts || {}) };

    if (!sanitizedVal) {
      delete updatedShiftParts[machineName];
      delete updatedDayParts[machineName];
    } else {
      updatedShiftParts[machineName] = sanitizedVal;
      updatedDayParts[machineName] = sanitizedVal;
    }

    setReport({
      ...report,
      machineParts: updatedDayParts,
      shifts: {
        ...report.shifts,
        [activeShift]: {
          ...currentShift,
          machineParts: updatedShiftParts
        }
      }
    });
  };

  // Navegação de dias
  const handleShiftDate = (daysDelta: number) => {
    const [y, m, d] = selectedDate.split('-').map(Number);
    const dateObj = new Date(y, m - 1, d);
    dateObj.setDate(dateObj.getDate() + daysDelta);
    setSelectedDate(getLocalDateString(dateObj));
  };

  const currentShiftData = report?.shifts?.[activeShift] || getEmptyShift();

  // Seletor de Modo: Leitura vs Preenchimento vs Rastreamento de Ocorrências
  const renderModeSelector = () => (
    <div className="flex items-center p-0.5 bg-slate-950 border border-slate-800 rounded-xl shrink-0">
      <button
        onClick={() => {
          setViewMode('READ');
          setSelectedMachineFilter('ALL');
        }}
        className={`flex items-center gap-1 px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-lg text-[11px] sm:text-xs font-bold transition-all cursor-pointer ${
          viewMode === 'READ'
            ? 'bg-red-600 text-white hover:bg-red-600 hover:text-white shadow-sm'
            : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
        }`}
        title="Visualizar matriz de todas as máquinas nos 3 turnos"
      >
        <Eye className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
        <span>Leitura</span>
      </button>
      <button
        onClick={() => {
          if (!userProfile) {
            setIsLoginModalOpen(true);
            return;
          }
          setViewMode('EDIT');
        }}
        className={`flex items-center gap-1 px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-lg text-[11px] sm:text-xs font-bold transition-all cursor-pointer ${
          viewMode === 'EDIT'
            ? 'bg-red-600 text-white hover:bg-red-600 hover:text-white shadow-sm'
            : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
        }`}
        title={userProfile ? "Preencher apontamentos do turno" : "Identifique-se com usuário para preencher"}
      >
        <PenLine className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
        <span>Preencher</span>
      </button>
      <button
        onClick={() => {
          setViewMode('OCCURRENCES');
        }}
        className={`hidden sm:flex items-center gap-1 px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-lg text-[11px] sm:text-xs font-bold transition-all cursor-pointer ${
          viewMode === 'OCCURRENCES'
            ? 'bg-red-600 text-white hover:bg-red-600 hover:text-white shadow-sm'
            : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
        }`}
        title="Rastrear ocorrências por máquina, peça, mês ou período"
      >
        <Search className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
        <span>Ocorrências</span>
      </button>
    </div>
  );

  // Navegação de Data - Compacto e perfeitamente ajustado para celular e desktop
  const renderDateSelector = () => (
    <div className="flex items-center gap-1.5 shrink-0">
      {/* Indicador giratório verde quando estiver salvando (exatamente do lado esquerdo da data) */}
      {(isAutoSaving || saving) && (
        <div
          className="flex items-center justify-center shrink-0"
          title="Salvando apontamentos..."
        >
          <Loader2 className="w-4 h-4 animate-spin text-emerald-400" />
        </div>
      )}

      <div className="flex items-center gap-0.5 bg-slate-950 p-0.5 rounded-xl border border-slate-800 shrink-0">
        <button
          onClick={() => handleShiftDate(-1)}
          className="p-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 transition-colors cursor-pointer"
          title="Dia anterior"
        >
          <ChevronLeft className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
        </button>

        <div className="flex items-center px-1 text-red-400 font-sans font-normal text-[11px] sm:text-xs">
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="px-0 py-0.5 bg-transparent text-[11px] sm:text-xs font-normal font-sans text-red-400 focus:outline-none cursor-pointer border-none"
          />
        </div>

        <button
          onClick={() => handleShiftDate(1)}
          className="p-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 transition-colors cursor-pointer"
          title="Próximo dia"
        >
          <ChevronRight className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
        </button>

        {selectedDate !== getLocalDateString() && (
          <button
            onClick={() => setSelectedDate(getLocalDateString())}
            className="px-1.5 py-0.5 rounded-md text-[9px] sm:text-[10px] font-semibold bg-red-500/10 text-red-400 hover:bg-red-500/20 border border-red-500/30 transition-colors cursor-pointer"
            title="Voltar para Hoje"
          >
            Hoje
          </button>
        )}
      </div>
    </div>
  );

  // Seletor dos 3 Turnos: Suporta modo compacto ou largura total (para celular)
  const renderShiftSelector = (isFullWidth = false) => (
    <div className={`p-0.5 bg-slate-950 border border-slate-800 rounded-xl shrink-0 ${isFullWidth ? 'grid grid-cols-3 gap-1 w-full' : 'flex items-center gap-1 overflow-x-auto'
      }`}>
      {(['shift1', 'shift2', 'shift3'] as const).map((sk) => {
        const cfg = SHIFTS_CONFIG[sk];
        const isSelected = activeShift === sk;
        const isNow = isShiftTimeActive(sk, selectedDate, currentTime);
        const shiftLabels: Record<ShiftKey, string> = {
          shift1: '1º Turno',
          shift2: '2º Turno',
          shift3: '3º Turno'
        };

        return (
          <button
            key={sk}
            onClick={() => {
              setActiveShift(sk);
              if (viewMode === 'READ') {
                setSelectedShiftFilter(sk);
              }
            }}
            title={`${cfg.name} (${cfg.startTime} - ${cfg.endTime})`}
            className={`flex items-center justify-center gap-1 px-2 py-1 rounded-lg text-[10px] sm:text-[11px] font-bold transition-all cursor-pointer whitespace-nowrap ${isFullWidth ? 'w-full' : ''
              } ${isSelected
                ? 'bg-red-600 text-white hover:bg-red-600 hover:text-white shadow-sm border border-red-500'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800/40'
              }`}
          >
            <span>{shiftLabels[sk]}</span>

            {/* Indicador de Status do Turno */}
            {isNow ? (
              <span
                className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0"
                title="Turno em andamento no momento"
              />
            ) : isAdmin ? (
              <span title="Edição liberada para Administrador" className="shrink-0">
                <Unlock className={`w-2.5 h-2.5 ${isSelected ? 'text-white' : 'text-emerald-500'}`} />
              </span>
            ) : (
              <span title="Fora do horário do turno (Edição bloqueada)" className="shrink-0">
                <Lock className={`w-2.5 h-2.5 ${isSelected ? 'text-white/80' : 'text-slate-400'}`} />
              </span>
            )}
          </button>
        );
      })}
    </div>
  );

  return (
    <div className={`min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans ${theme}`}>
      {/* ── TOPO DA APLICAÇÃO (ULTRA COMPACTO PARA CELULAR E DESKTOP) ── */}
      <header className="no-print bg-slate-900 border-b border-slate-800 sticky top-0 z-40 px-2.5 py-1.5 sm:px-4 sm:py-2">
        <div className="max-w-7xl mx-auto flex flex-col gap-1.5">
          {/* LINHA SUPERIOR: Logo ATMS (canto esquerdo), Controles no modo PC (centro), Tema/Login (PC) e Menu (Celular) */}
          <div className="flex items-center justify-between gap-2 sm:gap-4">
            {/* Canto Esquerdo: Logo ATMS do sistema */}
            <div className="flex items-center gap-2 min-w-0 shrink-0">
              <img src={logo1Img} alt="ATMS" className="h-6 sm:h-7 w-auto object-contain shrink-0" />
              <div className="min-w-0">
                <h1 className="text-xs sm:text-sm font-bold text-white tracking-tight leading-tight truncate">
                  <span className="sm:hidden">Diário de Processo</span>
                  <span className="hidden sm:inline">Diário de Processo & Turnos</span>
                </h1>
                <div className="flex items-center gap-1.5 text-[9px] sm:text-[11px] text-slate-400">
                  <Clock className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-slate-500 shrink-0" />
                  <span>{currentTime.toLocaleTimeString()}</span>
                  <span className="hidden sm:inline">•</span>
                  <span className="hidden sm:inline font-semibold text-red-500">
                    {SHIFTS_CONFIG[getCurrentActiveShift(currentTime)].name}
                  </span>
                </div>
              </div>
            </div>

            {/* MODO COMPUTADOR: Leitura/Preencher, Data e Turnos NA PARTE DE CIMA (COM MAIOR ESPAÇAMENTO) */}
            <div className="hidden sm:flex items-center gap-6 lg:gap-8 flex-nowrap shrink-0">
              {renderModeSelector()}
              {renderDateSelector()}
              {renderShiftSelector(false)}
            </div>

            {/* Canto Superior Direito: Impressão, Tema e Login Circular (PC) e Seletor de Data (Celular) */}
            <div className="flex items-center gap-2 shrink-0">
              {/* No celular: O seletor de Data fica no topo no lugar do menu superior */}
              <div className="sm:hidden shrink-0">
                {renderDateSelector()}
              </div>

              {/* Botão Imprimir / Salvar PDF: Apenas no modo PC */}
              <button
                type="button"
                onClick={() => window.print()}
                className="hidden sm:flex p-1.5 text-slate-400 hover:text-red-400 transition-colors cursor-pointer items-center justify-center rounded-lg"
                title="Imprimir relatório / Salvar PDF em 1 página"
              >
                <Printer className="w-4 h-4" />
              </button>

              {/* Alternar Modo Claro/Escuro: Apenas no modo PC */}
              <button
                onClick={toggleTheme}
                className="hidden sm:flex p-1.5 text-slate-400 hover:text-amber-400 dark:hover:text-amber-300 transition-colors cursor-pointer items-center justify-center rounded-lg"
                title={theme === 'dark' ? "Mudar para Modo Claro" : "Mudar para Modo Escuro"}
              >
                {theme === 'dark' ? (
                  <Sun className="w-4 h-4 text-amber-400 hover:scale-110 transition-transform" />
                ) : (
                  <Moon className="w-4 h-4 text-slate-400 hover:text-red-500 hover:scale-110 transition-transform" />
                )}
              </button>

              {/* Login em Formato Círculo com a Inicial do Usuário: Apenas no modo PC */}
              <div className="hidden sm:block relative">
                {userProfile ? (
                  <>
                    <button
                      onClick={() => setIsProfileMenuOpen(!isProfileMenuOpen)}
                      className="w-8 h-8 rounded-full bg-red-600 hover:bg-red-500 text-white font-bold text-xs flex items-center justify-center uppercase cursor-pointer ring-2 ring-transparent hover:ring-red-400 transition-all select-none shadow-sm"
                      title={`Usuário: ${userProfile.username || userProfile.name} - Clique para opções`}
                    >
                      {(userProfile.username || userProfile.name || 'U').charAt(0).toUpperCase()}
                    </button>

                    {isProfileMenuOpen && (
                      <>
                        {/* Backdrop transparente para fechar ao clicar fora */}
                        <div
                          className="fixed inset-0 z-40"
                          onClick={() => setIsProfileMenuOpen(false)}
                        />

                        {/* Menu popup flutuante */}
                        <div className="absolute right-0 top-full mt-2 w-48 rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl p-2 z-50 animate-fade-in">
                          <div className="px-2.5 py-1.5 border-b border-slate-800 mb-1">
                            <div
                              className="text-xs font-bold text-white truncate"
                              title={userProfile.username || userProfile.name || ''}
                            >
                              {userProfile.username || userProfile.name}
                            </div>
                            <div className="text-[10px] text-red-400 font-mono font-semibold">
                              {isAdmin ? 'ADMINISTRADOR' : 'OPERADOR'}
                            </div>
                          </div>

                          <button
                            onClick={() => {
                              setIsProfileMenuOpen(false);
                              handleLogout();
                            }}
                            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-xs font-semibold text-red-400 hover:bg-red-500/10 hover:text-red-300 transition-colors cursor-pointer"
                          >
                            <LogOut className="w-3.5 h-3.5" />
                            <span>Desconectar</span>
                          </button>
                        </div>
                      </>
                    )}
                  </>
                ) : (
                  <button
                    onClick={() => setIsLoginModalOpen(true)}
                    className="w-8 h-8 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-red-400 border border-slate-700 flex items-center justify-center cursor-pointer transition-all shadow-sm"
                    title="Entrar com Usuário ou Administrador"
                  >
                    <UserIcon className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* ── BANNER DE STATUS / BLOQUEIO DE HORÁRIO ── */}
      {viewMode === 'EDIT' && (
        <div className="no-print print:hidden max-w-7xl mx-auto w-full px-3 sm:px-4 pt-2 sm:pt-4">
          {isAdmin ? (
            <div className="hidden sm:flex items-center gap-2 p-2.5 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-300 text-xs">
              <Unlock className="w-4 h-4 text-blue-400 shrink-0" />
              <span>
                <strong>Modo Administrador:</strong> Edição liberada irrestrita ({SHIFTS_CONFIG[activeShift].name}).
              </span>
            </div>
          ) : isTimeActive ? (
            <div className="hidden sm:flex items-center gap-2 p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 text-xs">
              <Clock className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>
                <strong>Turno Ativo:</strong> Horário permitido para preenchimento ({SHIFTS_CONFIG[activeShift].description}).
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-2 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs animate-fade-in">
              <Lock className="w-4 h-4 text-amber-400 shrink-0" />
              <div>
                <strong>Edição Bloqueada:</strong> Este turno está fora do horário permitido de preenchimento ({SHIFTS_CONFIG[activeShift].description}). Edição fora do horário é restrita a administradores.
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── CONTEÚDO PRINCIPAL ── */}
      <main className="flex-1 max-w-7xl mx-auto w-full px-3 sm:px-4 py-3 pb-24 sm:pb-4 space-y-3">
        {/* ── PAINEL DE RESULTADOS DA BUSCA GLOBAL (TODOS OS RELATÓRIOS E DATAS) ── */}
        {hasSearchedGlobal && (
          <div className="no-print print:hidden bg-slate-900 border border-red-500/40 rounded-2xl p-3.5 space-y-3 shadow-xl animate-fade-in">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-800">
              <div className="flex items-center gap-2">
                {globalSearchMode.type === 'MONTH' ? (
                  <CalendarDays className="w-4 h-4 text-red-500 shrink-0" />
                ) : globalSearchMode.type === 'MACHINE' ? (
                  <History className="w-4 h-4 text-red-500 shrink-0" />
                ) : (
                  <Search className="w-4 h-4 text-red-500 shrink-0" />
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-xs sm:text-sm font-bold text-white">
                    {globalSearchMode.type === 'MONTH' ? (
                      <>
                        Apontamentos do Mês:
                        <span className="text-red-400 ml-1.5 font-bold">
                          {formatMonthYearBr(globalSearchMode.target)}
                        </span>
                      </>
                    ) : globalSearchMode.type === 'MACHINE' ? (
                      <>
                        Histórico da Máquina:
                        <span className="text-red-400 ml-1.5 font-bold font-mono">
                          {globalSearchMode.target}
                        </span>
                      </>
                    ) : (
                      <>
                        Busca em Todos os Relatórios:
                        <span className="text-red-400 ml-1.5 font-normal font-mono">
                          "{searchQuery}"
                        </span>
                      </>
                    )}
                  </h3>

                  {/* Seletor rápido para alternar o mês consultado */}
                  {globalSearchMode.type === 'MONTH' && (
                    <div className="flex items-center gap-1 text-[11px] text-slate-400 bg-slate-950 px-2 py-0.5 rounded-lg border border-slate-800">
                      <span>Mudar mês:</span>
                      <input
                        type="month"
                        value={globalSearchMode.target}
                        onChange={(e) => {
                          if (e.target.value) handleOpenMonthOccurrences(e.target.value);
                        }}
                        className="bg-transparent text-red-400 font-mono text-[11px] focus:outline-none cursor-pointer"
                        title="Selecione outro mês para visualizar todos os apontamentos"
                      />
                    </div>
                  )}

                  {/* Seletor rápido para alternar a máquina consultada */}
                  {globalSearchMode.type === 'MACHINE' && (
                    <div className="flex items-center gap-1 text-[11px] text-slate-400 bg-slate-950 px-2 py-0.5 rounded-lg border border-slate-800">
                      <span>Trocar:</span>
                      <select
                        value={globalSearchMode.target}
                        onChange={(e) => {
                          if (e.target.value && e.target.value !== 'ALL') {
                            handleOpenMachineOccurrences(e.target.value);
                          }
                        }}
                        className="bg-transparent text-red-400 font-mono text-[11px] focus:outline-none cursor-pointer"
                        title="Selecione outra máquina para ver o histórico completo"
                      >
                        {allMachines.map((m) => (
                          <option key={m} value={m} className="bg-slate-900 text-white">
                            {m}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 self-end sm:self-auto">
                {isSearchingGlobal ? (
                  <div className="flex items-center gap-1.5 text-xs text-red-400">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span className="text-[11px]">Consultando...</span>
                  </div>
                ) : (
                  <span className="text-[11px] font-mono text-slate-400">
                    {globalSearchResults.length} {globalSearchResults.length === 1 ? 'registro encontrado' : 'registros encontrados'}
                  </span>
                )}
                <button
                  onClick={() => {
                    setHasSearchedGlobal(false);
                    setGlobalSearchResults([]);
                    setSearchQuery('');
                  }}
                  className="px-2 py-0.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-xs font-semibold cursor-pointer transition-colors"
                >
                  ✕ Fechar
                </button>
              </div>
            </div>

            {isSearchingGlobal ? (
              <div className="py-6 text-center text-slate-400 text-xs flex flex-col items-center gap-2">
                <Loader2 className="w-6 h-6 animate-spin text-red-500" />
                <span>Buscando informações em todo o banco de dados...</span>
              </div>
            ) : globalSearchResults.length === 0 ? (
              <div className="py-5 text-center text-slate-400 text-xs italic">
                {globalSearchMode.type === 'MONTH'
                  ? `Nenhum apontamento encontrado no mês de ${formatMonthYearBr(globalSearchMode.target)}.`
                  : globalSearchMode.type === 'MACHINE'
                    ? `Nenhum apontamento registrado para a máquina ${globalSearchMode.target}.`
                    : `Nenhum apontamento encontrado para "${searchQuery}".`}
              </div>
            ) : (
              <div className="max-h-80 overflow-y-auto space-y-2 pr-1 custom-scrollbar">
                {globalSearchResults.map((item, idx) => {
                  const [y, m, d] = item.date.split('-');
                  const dateBr = `${d}/${m}/${y}`;

                  return (
                    <div
                      key={`${item.date}-${item.shiftKey}-${item.machine}-${idx}`}
                      onClick={() => {
                        setSelectedDate(item.date);
                        setActiveShift(item.shiftKey);
                        if (viewMode === 'READ') {
                          setSelectedShiftFilter(item.shiftKey);
                        }
                        setSelectedMachineFilter(item.machine);
                        setSearchQuery('');
                        setHasSearchedGlobal(false);
                        setGlobalSearchResults([]);
                      }}
                      className="p-2.5 sm:p-3 rounded-xl bg-slate-950 hover:bg-slate-850 border border-slate-800 hover:border-red-500/50 transition-all cursor-pointer group flex flex-col sm:flex-row sm:items-center justify-between gap-2 shadow-sm"
                      title={`Clique para abrir o relatório de ${dateBr} (${item.shiftName})`}
                    >
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 mb-1">
                          <span className="text-xs font-mono font-bold text-red-400">
                            📅 {dateBr}
                          </span>
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                            {item.shiftName}
                          </span>
                          <span className="text-xs font-bold text-white font-mono">
                            {item.machine}
                          </span>
                          {item.part && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-amber-400 font-sans">
                              Peça: {item.part}
                            </span>
                          )}
                          {item.operatorName && (
                            <span className="text-[10px] text-slate-400">
                              • Operador: {item.operatorName}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-200 line-clamp-2 leading-relaxed">
                          {item.text}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 text-[11px] font-bold text-red-400 group-hover:text-red-300 shrink-0 sm:self-center">
                        <span>Ver data filtrada</span>
                        <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {viewMode === 'OCCURRENCES' ? (
          <OccurrenceTrackerView
            machinesList={allMachines}
            selectedMachine={occurrenceMachine}
            onSelectMachine={setOccurrenceMachine}
            partQuery={occurrencePart}
            onPartQueryChange={setOccurrencePart}
            textQuery={occurrenceText}
            onTextQueryChange={setOccurrenceText}
            dateMode={occurrenceDateMode}
            onDateModeChange={setOccurrenceDateMode}
            selectedMonth={occurrenceMonth}
            onSelectedMonthChange={setOccurrenceMonth}
            startDate={occurrenceStartDate}
            onStartDateChange={setOccurrenceStartDate}
            endDate={occurrenceEndDate}
            onEndDateChange={setOccurrenceEndDate}
            onlyOccurrences={occurrenceOnlyReal}
            onToggleOnlyOccurrences={() => setOccurrenceOnlyReal(!occurrenceOnlyReal)}
            results={occurrenceResults}
            loading={isLoadingOccurrences}
            onOpenDayReport={handleOpenDayReport}
            onClearFilters={() => {
              setOccurrenceMachine('ALL');
              setOccurrencePart('');
              setOccurrenceText('');
              setOccurrenceOnlyReal(true);
              setOccurrenceDateMode('MONTH');
              setOccurrenceMonth(selectedDate.slice(0, 7));
              setOccurrenceStartDate(`${selectedDate.slice(0, 7)}-01`);
              setOccurrenceEndDate(selectedDate);
            }}
          />
        ) : loading ? (
          <div className="h-64 flex flex-col items-center justify-center gap-3 text-slate-400">
            <Loader2 className="w-8 h-8 animate-spin text-red-500" />
            <span className="text-xs">Carregando diário de bordo do dia...</span>
          </div>
        ) : !report ? (
          <div className="p-8 text-center text-slate-500 text-xs">
            Nenhum dado encontrado para esta data.
          </div>
        ) : (
          <>
            {/* Aviso com a DATA FILTRADA e filtros em destaque (apenas no PC para não poluir o celular) */}
            {(searchQuery.trim() || filterOnlyWithNotes || selectedShiftFilter !== 'ALL' || selectedMachineFilter !== 'ALL' || selectedDate !== getLocalDateString()) && (
              <div className="no-print print:hidden hidden sm:flex items-center justify-between px-3 py-1.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs animate-fade-in">
                <div className="flex items-center gap-2 truncate">
                  <Filter className="w-3.5 h-3.5 shrink-0 text-red-500" />
                  <span className="truncate">
                    <strong>Filtro Ativo:</strong> Data: <span className="font-mono font-bold text-white underline decoration-red-500">{(() => {
                      const [y, m, d] = selectedDate.split('-');
                      return `${d}/${m}/${y}`;
                    })()}</span>
                    {selectedMachineFilter !== 'ALL' && ` • Máquina: [${selectedMachineFilter}]`}
                    {searchQuery && ` • Busca: "${searchQuery}"`}
                    {filterOnlyWithNotes && ' • Com apontamento'}
                    {selectedShiftFilter !== 'ALL' && ` • ${selectedShiftFilter === 'shift1' ? '1º Turno' : selectedShiftFilter === 'shift2' ? '2º Turno' : '3º Turno'}`}
                  </span>
                </div>
                <button
                  onClick={handleClearFilters}
                  className="text-xs font-bold text-red-400 hover:text-white cursor-pointer shrink-0 ml-2"
                  title="Limpar todos os filtros e voltar para a data de hoje"
                >
                  ✕ Limpar Filtros
                </button>
              </div>
            )}

            {viewMode === 'READ' ? (
              <MachineMatrixView
                report={report}
                machinesList={allMachines}
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
                onlyWithNotes={filterOnlyWithNotes}
                onToggleOnlyWithNotes={() => setFilterOnlyWithNotes(!filterOnlyWithNotes)}
                selectedShiftFilter={selectedShiftFilter}
                onShiftFilterChange={setSelectedShiftFilter}
                selectedMachineFilter={selectedMachineFilter}
                onMachineFilterChange={setSelectedMachineFilter}
                onFilterMachineAll={handleOpenMachineOccurrences}
                onOpenMenu={() => setIsMenuOpen(true)}
                onClearFilters={handleClearFilters}
                onEditMachine={(machine, sk) => {
                  if (!userProfile) {
                    setIsLoginModalOpen(true);
                    return;
                  }
                  if (sk) {
                    setActiveShift(sk);
                  }
                  setSelectedMachineFilter(machine);
                  setViewMode('EDIT');
                  setTimeout(() => {
                    const card = document.querySelector(`[data-machine-card="${machine}"]`);
                    if (card) {
                      card.scrollIntoView({ behavior: 'smooth', block: 'center' });
                      const textarea = card.querySelector('textarea') as HTMLTextAreaElement | null;
                      if (textarea) {
                        textarea.focus();
                        const len = textarea.value.length;
                        textarea.setSelectionRange(len, len);
                      }
                    }
                  }, 120);
                }}
                onOpenEditShift={(sk) => {
                  if (!userProfile) {
                    setIsLoginModalOpen(true);
                    return;
                  }
                  setActiveShift(sk);
                  setViewMode('EDIT');
                }}
              />
            ) : (
              /* ── APONTAMENTOS DAS MÁQUINAS / CÉLULAS ── */
              <div className="edit-view-container bg-slate-900 border border-slate-800 rounded-2xl p-3 sm:p-4 space-y-3 sm:space-y-4">
                {/* Barra de Filtro das Máquinas e Busca Global em Todos os Relatórios */}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 sm:gap-2.5 pb-2.5 border-b border-slate-800">
                  {/* Linha 1 no Mobile: Busca e Filtro de Máquina */}
                  <div className="flex items-center gap-2 w-full sm:w-auto">
                    {/* Barra de Pesquisa Global em Todos os Relatórios e Datas */}
                    <div className="relative flex-1 sm:w-56 lg:w-64">
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Buscar célula, peça..."
                        className="w-full px-2.5 py-1.5 pl-8 pr-7 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-red-500 uppercase"
                      />
                      <Search className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 absolute left-2.5 top-2.5" />
                      {searchQuery && (
                        <button
                          onClick={() => {
                            setSearchQuery('');
                            setHasSearchedGlobal(false);
                            setGlobalSearchResults([]);
                          }}
                          className="absolute right-2.5 top-2 text-slate-400 hover:text-white text-xs cursor-pointer"
                        >
                          ✕
                        </button>
                      )}
                    </div>

                    {/* Filtro das Máquinas */}
                    <div className="flex items-center gap-1 shrink-0">
                      <select
                        value={selectedMachineFilter}
                        onChange={(e) => setSelectedMachineFilter(e.target.value)}
                        className="px-2.5 py-1.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-300 focus:outline-none focus:border-red-500 cursor-pointer"
                        title="Filtrar máquina específica"
                      >
                        <option value="ALL">Todas Máquinas</option>
                        {allMachines.map((m) => (
                          <option key={m} value={m}>{m}</option>
                        ))}
                      </select>

                      {selectedMachineFilter !== 'ALL' && (
                        <button
                          type="button"
                          onClick={() => handleOpenMachineOccurrences(selectedMachineFilter)}
                          className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-950 border border-slate-700 hover:border-red-500/70 text-red-400 hover:text-white text-xs cursor-pointer transition-colors shrink-0"
                          title={`Rastrear ocorrências da ${selectedMachineFilter}`}
                        >
                          <History className="w-3.5 h-3.5 text-red-500" />
                          <span className="hidden sm:inline">Ocorrências</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Linha 2 no Mobile / Continuação no Desktop: Filtros secundários e Botão Salvar */}
                  <div className="flex items-center justify-between sm:justify-end gap-2 w-full sm:w-auto flex-wrap sm:flex-nowrap">
                    <div className="flex items-center gap-2 flex-1 sm:flex-initial">
                      {/* Ver apenas com apontamento */}
                      <button
                        onClick={() => setFilterOnlyWithNotes(!filterOnlyWithNotes)}
                        className={`filter-match-select flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl text-xs border transition-colors cursor-pointer shrink-0 bg-slate-950 border-slate-700 ${filterOnlyWithNotes
                            ? 'active-filter border-red-500/70 text-red-500 dark:text-red-400'
                            : 'text-slate-300 hover:text-white'
                          }`}
                        title="Exibir apenas células com anotações ou ocorrências"
                      >
                        <FileText className="w-3.5 h-3.5 shrink-0" />
                        <span className="whitespace-nowrap">Com Apontamento</span>
                      </button>

                      {/* Botão Limpar Filtros no Modo Preenchimento */}
                      {(selectedMachineFilter !== 'ALL' || searchQuery.trim() || filterOnlyWithNotes || selectedDate !== getLocalDateString()) && (
                        <button
                          onClick={handleClearFilters}
                          className="filter-match-select flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-950 border border-slate-700 hover:border-red-500/50 text-red-500 dark:text-red-400 text-xs cursor-pointer transition-colors shrink-0"
                          title="Limpar todos os filtros e voltar para a data de hoje"
                        >
                          <span>✕ Limpar</span>
                        </button>
                      )}
                    </div>

                    {/* Botão Salvar Manual */}
                    {viewMode === 'EDIT' && (
                      <button
                        onClick={handleSaveReport}
                        disabled={!canEdit || loading || saving}
                        className={`flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer shadow-md disabled:opacity-50 disabled:cursor-not-allowed shrink-0 ${saveSuccess
                            ? 'bg-emerald-500 text-white shadow-emerald-500/20'
                            : 'bg-red-600 hover:bg-red-500 text-white shadow-red-600/20'
                          }`}
                        title="Salvar alterações imediatamente no Firebase"
                      >
                        {saving ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : saveSuccess ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Salvo!</span>
                          </>
                        ) : (
                          <>
                            <Save className="w-3.5 h-3.5" />
                            <span>Salvar</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>

                {/* Grade de Máquinas */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {filteredMachines.map((machine) => {
                    const val = currentShiftData.machines?.[machine] || '';
                    const hasVal = Boolean(val.trim());
                    const part = getMachinePart(machine);

                    return (
                      <div
                        key={machine}
                        data-machine-card={machine}
                        className={`p-2 sm:p-2.5 rounded-xl border transition-all ${hasVal
                            ? 'bg-white dark:bg-slate-950 border-cyan-500/40 dark:border-cyan-500/30 shadow-xs dark:shadow-md dark:shadow-cyan-950/20'
                            : 'bg-white dark:bg-slate-950/40 border-slate-200 dark:border-slate-800'
                          }`}
                      >
                        {/* Header da Máquina com Nome, Badge da Peça e Botões Rápidos */}
                        <div className="flex items-center justify-between gap-1 mb-1.5 flex-nowrap">
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleOpenMachineOccurrences(machine)}
                              className="group/btn flex items-center gap-1 text-[11px] sm:text-xs font-bold text-slate-900 dark:text-white hover:text-red-500 dark:hover:text-red-400 tracking-tight font-mono shrink-0 cursor-pointer text-left"
                              title={`Clique para rastrear as ocorrências da ${machine} no mês ou período`}
                            >
                              <span className="group-hover/btn:underline">{machine}</span>
                              <History className="w-2.5 h-2.5 text-slate-400 group-hover/btn:text-red-400 opacity-60 group-hover/btn:opacity-100 transition-opacity" />
                            </button>

                            {/* Badge da Peça no estilo âmbar idêntico ao modo leitura (com fonte Inter) */}
                            <div className="flex items-center px-1.5 py-0.5 rounded bg-amber-500/15 dark:bg-amber-400/15 border border-amber-500/30 text-amber-600 dark:text-amber-400 font-sans font-bold text-[10px] shrink-0">
                              <input
                                type="text"
                                disabled={!canEdit}
                                value={part}
                                onChange={(e) => handlePartChange(machine, e.target.value)}
                                placeholder="0000"
                                maxLength={4}
                                className="part-badge-input w-9 sm:w-10 bg-transparent text-[10px] font-sans font-bold text-amber-600 dark:text-amber-400 uppercase focus:outline-none placeholder-amber-500/40 border-none p-0 text-center tracking-wider"
                              />
                            </div>
                          </div>

                          {canEdit && (
                            <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleMachineChange(machine, 'OK')}
                                className={`px-1 sm:px-1.5 py-0.5 rounded text-[8.5px] sm:text-[9px] font-bold border transition-colors cursor-pointer uppercase ${val.toUpperCase() === 'OK'
                                    ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-500/50 shadow-xs'
                                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-300 dark:border-slate-700'
                                  }`}
                              >
                                OK
                              </button>

                              <button
                                type="button"
                                onClick={() => handleMachineChange(machine, 'SEM BRUTO')}
                                className={`px-1 sm:px-1.5 py-0.5 rounded text-[8.5px] sm:text-[9px] font-bold border transition-colors cursor-pointer uppercase whitespace-nowrap ${val.toUpperCase() === 'SEM BRUTO'
                                    ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border-amber-500/50 shadow-xs'
                                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-300 dark:border-slate-700'
                                  }`}
                              >
                                SEM BRUTO
                              </button>

                              <button
                                type="button"
                                onClick={() => handleMachineChange(machine, 'MANUTENÇÃO')}
                                className={`px-1 sm:px-1.5 py-0.5 rounded text-[8.5px] sm:text-[9px] font-bold border transition-colors cursor-pointer uppercase whitespace-nowrap ${val.toUpperCase() === 'MANUTENÇÃO'
                                    ? 'bg-red-500/20 text-red-700 dark:text-red-300 border-red-500/50 shadow-xs'
                                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-300 dark:border-slate-700'
                                  }`}
                              >
                                MANUTENÇÃO
                              </button>
                            </div>
                          )}
                        </div>

                        {/* Textarea para observações da máquina: borda vermelha quando sem preenchimento, e borda negrito neutra sem cor quando selecionado */}
                        <UppercaseTextarea
                          rows={2}
                          disabled={!canEdit}
                          value={val}
                          onValueChange={(newVal) => handleMachineChange(machine, newVal)}
                          placeholder={canEdit ? 'SEM OCORRÊNCIAS OU DIGITE A ANOTAÇÃO...' : 'SEM OCORRÊNCIAS.'}
                          className={`w-full p-2 rounded-lg border text-[11px] focus:outline-none resize-none custom-scrollbar transition-all ${!hasVal
                              ? 'unfilled-textarea border-red-500 dark:border-red-500/80 bg-red-500/[0.03] dark:bg-red-500/10 text-slate-800 dark:text-slate-200 focus:border-red-600 dark:focus:border-red-400'
                              : canEdit
                                ? 'bg-slate-50 dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 focus:border-slate-800 dark:focus:border-slate-200'
                                : 'bg-slate-100/60 dark:bg-slate-900/40 border-slate-200 dark:border-slate-800 text-slate-400 cursor-not-allowed'
                            }`}
                        />

                        {/* Botão limpar se tiver valor */}
                        {hasVal && canEdit && (
                          <div className="flex justify-end mt-0.5">
                            <button
                              type="button"
                              onClick={() => handleMachineChange(machine, '')}
                              className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-400 hover:text-red-400 transition-colors cursor-pointer py-0 leading-none"
                              title="Limpar anotação desta máquina"
                            >
                              <Trash2 className="w-2.5 h-2.5" />
                              <span>Limpar</span>
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        )}
      </main>

      {/* ── POPUP SELETOR DOS 3 TURNOS NO CELULAR ── */}
      {isMobileShiftMenuOpen && (
        <div className="sm:hidden fixed inset-0 z-50 flex flex-col justify-end no-print">
          {/* Backdrop com desfoque suave para fechar ao tocar fora */}
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs transition-opacity animate-fade-in"
            onClick={() => setIsMobileShiftMenuOpen(false)}
          />

          {/* Card / Sheet deslizante sobre a barra de navegação */}
          <div className="relative z-10 bg-white dark:bg-[#131418] border-t border-x border-slate-200 dark:border-[#24262f] rounded-t-3xl p-4 pb-6 space-y-3 shadow-2xl animate-fade-in mb-14 text-slate-900 dark:text-slate-100">
            <div className="w-10 h-1 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto" />

            <div className="flex items-center justify-between px-1">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Clock className="w-4 h-4 text-red-600 dark:text-red-500" />
                  Selecione o Turno
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Escolha o turno desejado para visualização ou preenchimento</p>
              </div>
              <button
                type="button"
                onClick={() => setIsMobileShiftMenuOpen(false)}
                className="p-1.5 rounded-xl bg-slate-100 dark:bg-[#1e2027] text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                title="Fechar seleção de turnos"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* As 3 opções de turno */}
            <div className="space-y-2 pt-1">
              {(['shift1', 'shift2', 'shift3'] as const).map((sk) => {
                const cfg = SHIFTS_CONFIG[sk];
                const isSelected = activeShift === sk;
                const isNow = isShiftTimeActive(sk, selectedDate, currentTime);
                const shiftLabels: Record<ShiftKey, string> = {
                  shift1: '1º Turno',
                  shift2: '2º Turno',
                  shift3: '3º Turno'
                };

                return (
                  <button
                    key={sk}
                    type="button"
                    onClick={() => {
                      setActiveShift(sk);
                      if (viewMode === 'READ') {
                        setSelectedShiftFilter(sk);
                      }
                      setIsMobileShiftMenuOpen(false);
                    }}
                    className={`w-full flex items-center justify-between p-3 rounded-2xl border transition-all text-left cursor-pointer ${
                      isSelected
                        ? 'bg-red-50 dark:bg-red-600/20 border-red-500 text-red-600 dark:text-white shadow-md'
                        : 'bg-slate-50 dark:bg-[#0f1013] border-slate-200 dark:border-[#262832] text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1e2027]'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold text-xs ${
                        isSelected ? 'bg-red-600 text-white' : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                      }`}>
                        {sk === 'shift1' ? '1º' : sk === 'shift2' ? '2º' : '3º'}
                      </div>
                      <div>
                        <div className="text-sm font-bold flex items-center gap-2">
                          <span>{shiftLabels[sk]}</span>
                          {isNow && (
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 flex items-center gap-1">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400 animate-pulse" />
                              Agora
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {cfg.startTime} às {cfg.endTime}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {isNow ? (
                        <span className="text-emerald-600 dark:text-emerald-400 text-xs font-semibold">Ativo</span>
                      ) : isAdmin ? (
                        <span title="Liberado Administrador">
                          <Unlock className="w-4 h-4 text-emerald-500" />
                        </span>
                      ) : (
                        <span title="Bloqueado fora de horário">
                          <Lock className="w-4 h-4 text-slate-400 dark:text-slate-500" />
                        </span>
                      )}
                      {isSelected && (
                        <div className="w-2.5 h-2.5 rounded-full bg-red-600 dark:bg-red-500" />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ── MENU INFERIOR FIXO NO CELULAR (BOTTOM NAVIGATION BAR) ── */}
      <nav className="sm:hidden fixed bottom-0 left-0 right-0 z-40 bg-white dark:bg-[#131418] border-t border-slate-200 dark:border-[#24262f] px-1 py-0 flex items-stretch justify-around shadow-2xl no-print h-14">
        {/* 1. Leitura */}
        <button
          type="button"
          onClick={() => {
            setIsMobileShiftMenuOpen(false);
            setViewMode('READ');
            setSelectedMachineFilter('ALL');
          }}
          className={`relative flex-1 flex flex-col items-center justify-center pt-1.5 pb-1 px-1 transition-colors cursor-pointer text-slate-500 dark:text-[#686b78] hover:text-slate-700 dark:hover:text-slate-300 ${
            viewMode === 'READ' ? 'font-bold' : 'font-medium'
          }`}
        >
          {viewMode === 'READ' && (
            <span className="absolute top-0 left-1/2 -translate-x-1/2 w-9 h-[3px] bg-red-600 rounded-b-full" />
          )}
          <Eye className="w-5 h-5 mb-0.5" />
          <span className="text-[10px] tracking-tight">Leitura</span>
        </button>

        {/* 2. Preencher */}
        <button
          type="button"
          onClick={() => {
            setIsMobileShiftMenuOpen(false);
            if (!userProfile) {
              setIsLoginModalOpen(true);
              return;
            }
            setViewMode('EDIT');
          }}
          className={`relative flex-1 flex flex-col items-center justify-center pt-1.5 pb-1 px-1 transition-colors cursor-pointer text-slate-500 dark:text-[#686b78] hover:text-slate-700 dark:hover:text-slate-300 ${
            viewMode === 'EDIT' ? 'font-bold' : 'font-medium'
          }`}
        >
          {viewMode === 'EDIT' && (
            <span className="absolute top-0 left-1/2 -translate-x-1/2 w-9 h-[3px] bg-red-600 rounded-b-full" />
          )}
          <PenLine className="w-5 h-5 mb-0.5" />
          <span className="text-[10px] tracking-tight">Preencher</span>
        </button>

        {/* 3. Turnos (abre popup com as 3 opções de turno) */}
        <button
          type="button"
          onClick={() => setIsMobileShiftMenuOpen((prev) => !prev)}
          className={`relative flex-1 flex flex-col items-center justify-center pt-1.5 pb-1 px-1 transition-colors cursor-pointer text-slate-500 dark:text-[#686b78] hover:text-slate-700 dark:hover:text-slate-300 ${
            isMobileShiftMenuOpen ? 'font-bold' : 'font-medium'
          }`}
        >
          {isMobileShiftMenuOpen && (
            <span className="absolute top-0 left-1/2 -translate-x-1/2 w-9 h-[3px] bg-red-600 rounded-b-full" />
          )}
          <div className="relative mb-0.5">
            <Clock className="w-5 h-5" />
            {isShiftTimeActive(activeShift, selectedDate, currentTime) && (
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse absolute -top-0.5 -right-0.5 ring-1 ring-white dark:ring-[#131418]" />
            )}
          </div>
          <div className="flex items-center gap-0.5">
            <span className="text-[10px] tracking-tight">
              {activeShift === 'shift1' ? '1º Turno' : activeShift === 'shift2' ? '2º Turno' : '3º Turno'}
            </span>
            <ChevronUp className={`w-3 h-3 transition-transform ${isMobileShiftMenuOpen ? 'rotate-180' : ''}`} />
          </div>
        </button>

        {/* 4. Menu (Posição no canto a direita) */}
        <button
          type="button"
          onClick={() => {
            setIsMobileShiftMenuOpen(false);
            setIsMenuOpen(true);
          }}
          className={`relative flex-1 flex flex-col items-center justify-center pt-1.5 pb-1 px-1 transition-colors cursor-pointer text-slate-500 dark:text-[#686b78] hover:text-slate-700 dark:hover:text-slate-300 ${
            isMenuOpen ? 'font-bold' : 'font-medium'
          }`}
        >
          {isMenuOpen && (
            <span className="absolute top-0 left-1/2 -translate-x-1/2 w-9 h-[3px] bg-red-600 rounded-b-full" />
          )}
          <div className="relative mb-0.5">
            <Menu className="w-5 h-5" />
            {(searchQuery.trim() || filterOnlyWithNotes || selectedShiftFilter !== 'ALL' || selectedMachineFilter !== 'ALL') && (
              <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse absolute -top-0.5 -right-0.5 ring-1 ring-white dark:ring-[#131418]" />
            )}
          </div>
          <span className="text-[10px] tracking-tight">Menu</span>
        </button>
      </nav>

      {/* ── MODAIS ── */}

      <LoginModal
        isOpen={isLoginModalOpen}
        onClose={() => setIsLoginModalOpen(false)}
        onUserIdentified={(profile) => setUserProfile(profile)}
      />

      <MenuDrawer
        isOpen={isMenuOpen}
        onClose={() => setIsMenuOpen(false)}
        userProfile={userProfile}
        onOpenLogin={() => setIsLoginModalOpen(true)}
        onLogout={handleLogout}
        theme={theme}
        onToggleTheme={toggleTheme}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        selectedMachineFilter={selectedMachineFilter}
        onMachineFilterChange={setSelectedMachineFilter}
        allMachinesList={allMachines}
        onlyWithNotes={filterOnlyWithNotes}
        onToggleOnlyWithNotes={() => setFilterOnlyWithNotes(!filterOnlyWithNotes)}
        selectedShiftFilter={selectedShiftFilter}
        onShiftFilterChange={setSelectedShiftFilter}
        totalMachinesCount={allMachines.length}
        filteredMachinesCount={filteredMachines.length}
        onClearFilters={handleClearFilters}
        onSearchByMonth={handleOpenMonthOccurrences}
        onSearchByMachine={handleOpenMachineOccurrences}
        onOpenOccurrences={() => {
          setViewMode('OCCURRENCES');
          setIsMenuOpen(false);
        }}
        selectedDate={selectedDate}
      />

      {/* ── VISUALIZAÇÃO DE IMPRESSÃO (Matriz Completa A4 Paisagem quando em modo de Edição) ── */}
      {report && viewMode === 'EDIT' && (
        <div className="print-matrix-standalone hidden">
          <MachineMatrixView
            report={report}
            machinesList={allMachines}
          />
        </div>
      )}
    </div>
  );
}
