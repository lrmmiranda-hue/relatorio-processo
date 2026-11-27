import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { 
  initializeFirestore, 
  persistentLocalCache, 
  persistentMultipleTabManager,
  memoryLocalCache,
  doc, 
  getDoc, 
  setDoc, 
  deleteDoc, 
  collection, 
  getDocs 
} from 'firebase/firestore';
import firebaseConfig from './firebase-applet-config.json';
import type { DailyProcessReport, UserProfile } from './types';
import { INITIAL_MACHINE_PARTS } from './constants/machines';

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);

// Otimização de Performance & Custos:
// No navegador: ativa cache local permanente em IndexedDB e sincronização compartilhada entre abas (evita baixar dados repetidos no F5).
const isBrowser = typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';

export const db = initializeFirestore(
  app,
  {
    localCache: isBrowser
      ? persistentLocalCache({ tabManager: persistentMultipleTabManager() })
      : memoryLocalCache()
  },
  firebaseConfig.firestoreDatabaseId
);

export function invalidateDailyReportsCache() {
  // No-op mantido para compatibilidade
}

// Obtém as peças herdadas para a data buscando ESTRITAMENTE do dia anterior (1 única leitura pontual)
export async function getInheritedMachineParts(targetDate: string): Promise<Record<string, string>> {
  const partsAccumulator: Record<string, string> = { ...INITIAL_MACHINE_PARTS };

  try {
    // Calcula o dia anterior no formato YYYY-MM-DD
    const [y, m, d] = targetDate.split('-').map(Number);
    const prevDate = new Date(Date.UTC(y, m - 1, d - 1, 12, 0, 0));
    const prevDateStr = prevDate.toISOString().split('T')[0];

    // Busca pontualmente APENAS o documento do dia anterior (1 leitura direta)
    const prevDocRef = doc(db, 'daily_reports', prevDateStr);
    const snap = await getDoc(prevDocRef);

    if (snap.exists()) {
      const prevReport = snap.data() as DailyProcessReport;
      if (prevReport.machineParts) {
        Object.entries(prevReport.machineParts).forEach(([m, p]) => {
          if (p && String(p).trim()) {
            partsAccumulator[m] = String(p).trim();
          }
        });
      }
      for (const sk of ['shift1', 'shift2', 'shift3'] as const) {
        const sParts = prevReport.shifts?.[sk]?.machineParts;
        if (sParts) {
          Object.entries(sParts).forEach(([m, p]) => {
            if (p && String(p).trim()) {
              partsAccumulator[m] = String(p).trim();
            }
          });
        }
      }
    }
  } catch (err) {
    console.warn('Não foi possível obter peças do dia anterior:', err);
  }

  return partsAccumulator;
}

// Busca PONTUAL sob demanda de 1 relatório (apenas a data selecionada)
export async function getDailyReportFirebase(dateStr: string): Promise<DailyProcessReport | null> {
  try {
    const docRef = doc(db, 'daily_reports', dateStr);
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      return snap.data() as DailyProcessReport;
    }
    return null;
  } catch (err) {
    console.error('Erro ao buscar relatório do dia:', err);
    throw err;
  }
}

// Salva pontualmente o relatório no Firebase
export async function saveDailyReportFirebase(report: DailyProcessReport): Promise<void> {
  try {
    const docRef = doc(db, 'daily_reports', report.id);
    const cleanData = JSON.parse(JSON.stringify(report));
    cleanData.updatedAt = Date.now();
    await setDoc(docRef, cleanData, { merge: true });
    invalidateDailyReportsCache();
  } catch (err) {
    console.error('Erro ao salvar relatório:', err);
    throw err;
  }
}

// Deleta pontualmente se necessário
export async function deleteDailyReportFirebase(reportId: string): Promise<void> {
  try {
    const docRef = doc(db, 'daily_reports', reportId);
    await deleteDoc(docRef);
    invalidateDailyReportsCache();
  } catch (err) {
    console.error('Erro ao excluir relatório:', err);
    throw err;
  }
}

// Busca perfil do usuário logado para verificar se é ADMIN (administrativo)
export async function getUserProfileFirebase(uid: string): Promise<UserProfile | null> {
  try {
    const userRef = doc(db, 'users', uid);
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }
    return null;
  } catch (err) {
    console.warn('Não foi possível obter perfil do usuário:', err);
    return null;
  }
}

// Busca lista de todos os perfis de usuários cadastrados no ATMS
export async function getAllUserProfilesFirebase(): Promise<UserProfile[]> {
  try {
    const snap = await getDocs(collection(db, 'users'));
    return snap.docs.map((d) => ({
      id: d.id,
      ...d.data()
    })) as UserProfile[];
  } catch (err) {
    console.error('Erro ao buscar usuários do sistema:', err);
    return [];
  }
}

export interface GlobalSearchResult {
  date: string;
  shiftKey: 'shift1' | 'shift2' | 'shift3';
  shiftName: string;
  machine: string;
  text: string;
  noteText?: string;
  operatorName?: string;
  part?: string;
  hasOccurrence: boolean;
}

export interface SearchDailyReportsOptions {
  query?: string;
  month?: string; // Formato YYYY-MM (ex: '2026-11')
  startDate?: string; // Formato YYYY-MM-DD
  endDate?: string; // Formato YYYY-MM-DD
  machine?: string;
  part?: string;
  onlyWithNotes?: boolean;
  onlyOccurrences?: boolean; // Se true, descarta dias que foram apenas 'OK' ou vazios
}

// Busca em TODAS as datas e relatórios salvos no sistema (por texto, mês, período, máquina ou peça)
export async function searchAllDailyReportsFirebase(
  param: string | SearchDailyReportsOptions
): Promise<GlobalSearchResult[]> {
  let queryText = '';
  let targetMonth = '';
  let targetStartDate = '';
  let targetEndDate = '';
  let targetMachine = '';
  let targetPart = '';
  let onlyWithNotes = false;
  let onlyOccurrences = false;

  if (typeof param === 'string') {
    const raw = param.trim();
    if (!raw) return [];

    // Detecção automática se digitou mês como YYYY-MM ou MM/YYYY
    if (/^\d{4}-\d{2}$/.test(raw)) {
      targetMonth = raw;
    } else if (/^\d{2}\/\d{4}$/.test(raw)) {
      const [m, y] = raw.split('/');
      targetMonth = `${y}-${m}`;
    } else {
      // Detecção de nomes de meses em português (ex: "novembro", "novembro 2026", "outubro")
      const monthNamesPt: Record<string, string> = {
        janeiro: '01', jan: '01',
        fevereiro: '02', fev: '02',
        marco: '03', março: '03', mar: '03',
        abril: '04', abr: '04',
        maio: '05', mai: '05',
        junho: '06', jun: '06',
        julho: '07', jul: '07',
        agosto: '08', ago: '08',
        setembro: '09', set: '09',
        outubro: '10', out: '10',
        novembro: '11', nov: '11',
        dezembro: '12', dez: '12'
      };

      const lower = raw.toLowerCase();
      let detectedMonthNumber = '';
      for (const [name, num] of Object.entries(monthNamesPt)) {
        if (lower.startsWith(name) || lower.includes(` ${name}`)) {
          detectedMonthNumber = num;
          break;
        }
      }

      const yearMatch = lower.match(/\b(20\d\d)\b/);
      if (detectedMonthNumber && yearMatch) {
        targetMonth = `${yearMatch[1]}-${detectedMonthNumber}`;
      } else if (detectedMonthNumber) {
        const currentYear = new Date().getFullYear();
        targetMonth = `${currentYear}-${detectedMonthNumber}`;
      } else {
        queryText = lower;
      }
    }
  } else if (param) {
    queryText = (param.query || '').trim().toLowerCase();
    targetMonth = (param.month || '').trim();
    targetStartDate = (param.startDate || '').trim();
    targetEndDate = (param.endDate || '').trim();
    targetMachine = (param.machine || '').trim().toUpperCase();
    targetPart = (param.part || '').trim().toLowerCase();
    onlyWithNotes = Boolean(param.onlyWithNotes);
    onlyOccurrences = Boolean(param.onlyOccurrences);
  }

  // Se não houver nenhum filtro aplicado, evita carregar tudo sem propósito
  if (!queryText && !targetMonth && !targetStartDate && !targetEndDate && !targetMachine && !targetPart) {
    return [];
  }

  try {
    const snap = await getDocs(collection(db, 'daily_reports'));
    const results: GlobalSearchResult[] = [];

    const shiftNames: Record<string, string> = {
      shift1: '1º Turno',
      shift2: '2º Turno',
      shift3: '3º Turno'
    };

    snap.docs.forEach((docSnap) => {
      const data = docSnap.data() as DailyProcessReport;
      const date = data.date || docSnap.id;

      // Filtro estrito de mês quando fornecido (ex: '2026-11')
      if (targetMonth && !date.startsWith(targetMonth)) {
        return;
      }

      // Filtro por período de datas (De / Até)
      if (targetStartDate && date < targetStartDate) {
        return;
      }
      if (targetEndDate && date > targetEndDate) {
        return;
      }

      if (!data.shifts) return;

      (['shift1', 'shift2', 'shift3'] as const).forEach((sk) => {
        const shiftObj = data.shifts?.[sk];
        if (!shiftObj) return;

        // Procura nas máquinas e peças do turno
        const allTurnMachines = new Set([
          ...Object.keys(shiftObj.machines || {}),
          ...Object.keys(shiftObj.machineParts || {}),
          ...Object.keys(data.machineParts || {})
        ]);

        allTurnMachines.forEach((mName) => {
          // Filtro por máquina específica
          if (targetMachine && targetMachine !== 'ALL' && mName.toUpperCase() !== targetMachine) {
            return;
          }

          const note = shiftObj.machines?.[mName];
          const noteStr = note ? String(note).trim() : '';
          const partStr = shiftObj.machineParts?.[mName] || data.machineParts?.[mName] || '';

          // Filtro por peça específica
          if (targetPart && !partStr.toLowerCase().includes(targetPart)) {
            return;
          }

          // Se estiver sem nota e sem peça, descarta
          if (!noteStr && !partStr) return;

          const isRealOccurrence = Boolean(noteStr && noteStr.toUpperCase() !== 'OK');

          // Filtro de apenas anotações / apenas ocorrências reais
          if (onlyWithNotes && (!noteStr || noteStr.toUpperCase() === 'OK')) {
            return;
          }
          if (onlyOccurrences && !isRealOccurrence) {
            return;
          }

          // Verificação de busca por query de texto
          let matches = true;
          if (queryText) {
            matches =
              mName.toLowerCase().includes(queryText) ||
              partStr.toLowerCase().includes(queryText) ||
              noteStr.toLowerCase().includes(queryText) ||
              date.includes(queryText) ||
              Boolean(shiftObj.operatorName && shiftObj.operatorName.toLowerCase().includes(queryText));
          }

          if (matches) {
            results.push({
              date,
              shiftKey: sk,
              shiftName: shiftNames[sk] || sk,
              machine: mName,
              text: partStr ? (noteStr ? `[PEÇA: ${partStr}] ${noteStr}` : `[PEÇA: ${partStr}]`) : noteStr,
              noteText: noteStr,
              operatorName: shiftObj.operatorName,
              part: partStr,
              hasOccurrence: isRealOccurrence
            });
          }
        });
      });
    });

    // Ordenar pelas datas mais recentes primeiro, e dentro do mesmo dia pelo turno 3 -> 2 -> 1
    results.sort((a, b) => {
      if (a.date !== b.date) {
        return b.date.localeCompare(a.date);
      }
      return b.shiftKey.localeCompare(a.shiftKey);
    });

    return results;
  } catch (err) {
    console.error('Erro ao pesquisar relatórios globais:', err);
    return [];
  }
}
