import {
  GraduationCap, Layers, Trophy, Briefcase,
  CalendarDays, CalendarRange, Clock, UserCheck,
  ArrowLeftRight, ScanFace, Building2, AlertTriangle,
  History, ClipboardList, ShieldAlert,
  type LucideIcon,
} from 'lucide-react';

export type ReportTab =
  | 'course'
  | 'period'
  | 'top'
  | 'employees'
  | 'daily'
  | 'monthly'
  | 'hours'
  | 'operator'
  | 'loan-type'
  | 'identify-method'
  | 'internal-prints'
  | 'waste'
  | 'history'
  | 'audit'
  | 'invalid-docs';

export interface ReportMenuItem {
  key: ReportTab;
  label: string;
  icon: LucideIcon;
}

export interface ReportMenuGroup {
  title: string;
  items: ReportMenuItem[];
}

export const DEFAULT_REPORT_TAB: ReportTab = 'course';

export const REPORT_MENU_GROUPS: ReportMenuGroup[] = [
  {
    title: 'Consumo',
    items: [
      { key: 'course',    label: 'Por Curso',     icon: GraduationCap },
      { key: 'period',    label: 'Por Período',   icon: Layers },
      { key: 'top',       label: 'Top Alunos',    icon: Trophy },
      { key: 'employees', label: 'Colaboradores', icon: Briefcase },
    ],
  },
  {
    title: 'Evolução & Fluxo',
    items: [
      { key: 'daily',    label: 'Diário',           icon: CalendarDays },
      { key: 'monthly',  label: 'Mensal',           icon: CalendarRange },
      { key: 'hours',    label: 'Horários de Pico', icon: Clock },
      { key: 'operator', label: 'Por Operador',     icon: UserCheck },
    ],
  },
  {
    title: 'Operações',
    items: [
      { key: 'loan-type',       label: 'Próprias vs Emp.',  icon: ArrowLeftRight },
      { key: 'identify-method', label: 'Identificação',     icon: ScanFace },
      { key: 'internal-prints', label: 'Impressão Interna', icon: Building2 },
      { key: 'waste',           label: 'Erros e Em Branco', icon: AlertTriangle },
    ],
  },
  {
    title: 'Auditoria & Consulta',
    items: [
      { key: 'history',      label: 'Histórico',       icon: History },
      { key: 'audit',        label: 'Auditoria',       icon: ClipboardList },
      { key: 'invalid-docs', label: 'Docs. Inválidos', icon: ShieldAlert },
    ],
  },
];

const VALID_TABS = new Set<string>(
  REPORT_MENU_GROUPS.flatMap((g) => g.items.map((i) => i.key))
);

export function parseReportTab(value: string | null): ReportTab {
  if (value && VALID_TABS.has(value)) return value as ReportTab;
  return DEFAULT_REPORT_TAB;
}
