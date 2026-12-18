import { ReactNode, useState, useEffect, useCallback } from 'react';
import { NavLink, useNavigate, useLocation, Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useTheme } from '../hooks/useTheme';
import { Printer, List, BarChart2, Settings, FileEdit, LogOut, Sun, Moon, KeyRound, ChevronDown, ChevronRight } from 'lucide-react';
import { ROLE_LABELS } from '../lib/format';
import { REPORT_MENU_GROUPS, parseReportTab } from '../lib/reportMenu';
import { PrinterWidget } from './PrinterWidget';
import { Modal } from './Modal';
import { Button } from './Button';
import { Input } from './Input';
import { extractApiError } from '../lib/errors';
import api from '../lib/api';

const APP_VERSION = '2.0.0';

type PerseusHealthStatus = 'ok' | 'degraded' | 'down' | 'offline';

interface PerseusHealth {
  available: boolean;
  status: PerseusHealthStatus;
  checked_at: string | null;
  api: { status: 'ok' | 'error'; latency_ms: number | null } | null;
  cache: { status: 'ok' | 'error'; latency_ms: number | null } | null;
  status_page: { status: 'ok' | 'error'; components: { name: string; status: string }[] } | null;
}

const PERSEUS_STATUS_UI: Record<PerseusHealthStatus, { dot: string; text: string; label: string; detail: string }> = {
  ok:       { dot: 'bg-emerald-500', text: 'text-gray-400 dark:text-gray-500', label: 'Perseus',
              detail: 'Operacional' },
  degraded: { dot: 'bg-amber-400',   text: 'text-amber-600',                   label: 'Perseus (sem cache)',
              detail: 'Funcionando sem cache — as consultas podem ficar mais lentas' },
  down:     { dot: 'bg-red-400',     text: 'text-red-500',                     label: 'Perseus fora',
              detail: 'O middleware não alcança o Perseus — identificação em modo de contingência' },
  offline:  { dot: 'bg-red-400',     text: 'text-red-500',                     label: 'Middleware fora',
              detail: 'Middleware acadêmico inacessível — identificação em modo de contingência' },
};

// Instatus component states, e.g. OPERATIONAL, DEGRADEDPERFORMANCE, PARTIALOUTAGE, MAJOROUTAGE
function vendorStatusLabel(raw: string): string {
  const key = raw.replace(/[^a-z]/gi, '').toUpperCase();
  if (key === 'OPERATIONAL') return 'Operacional';
  if (key.startsWith('DEGRADED')) return 'Lentidão';
  if (key.startsWith('PARTIAL')) return 'Interrupção parcial';
  if (key.startsWith('MAJOR')) return 'Fora do ar';
  if (key.includes('MAINTENANCE')) return 'Em manutenção';
  return raw;
}

function PerseusStatus() {
  const [health, setHealth] = useState<PerseusHealth | null>(null);

  const check = useCallback(async () => {
    try {
      const res = await api.get<PerseusHealth>('/health/perseus');
      setHealth(res.data);
    } catch {
      setHealth({ available: false, status: 'offline', checked_at: null, api: null, cache: null, status_page: null });
    }
  }, []);

  useEffect(() => {
    check();
    const id = setInterval(check, 30_000);
    return () => clearInterval(id);
  }, [check]);

  if (health === null) return null;

  const ui = PERSEUS_STATUS_UI[health.status];
  const vendorIssues = (health.status_page?.components ?? []).filter((c) => vendorStatusLabel(c.status) !== 'Operacional');
  const rows: { name: string; value: string; ok: boolean }[] = [
    { name: 'Middleware', value: health.status === 'offline' ? 'Inacessível' : 'No ar', ok: health.status !== 'offline' },
  ];
  if (health.api) rows.push({ name: 'API do Perseus', value: health.api.status === 'ok' ? `${health.api.latency_ms ?? '—'} ms` : 'Erro', ok: health.api.status === 'ok' });
  if (health.cache) rows.push({ name: 'Cache', value: health.cache.status === 'ok' ? 'Ativo' : 'Fora', ok: health.cache.status === 'ok' });
  for (const c of health.status_page?.components ?? []) {
    const label = vendorStatusLabel(c.status);
    rows.push({ name: `Status page · ${c.name}`, value: label, ok: label === 'Operacional' });
  }

  return (
    <div className="group relative mt-3" tabIndex={0} aria-label={`Perseus: ${ui.detail}`}>
      <div className="flex items-center gap-2 px-3 py-2 rounded-xl cursor-default group-focus-visible:ring-2 group-focus-visible:ring-gray-400">
        <span
          className={`shrink-0 w-2 h-2 rounded-full ${ui.dot} ${vendorIssues.length > 0 ? 'ring-2 ring-amber-300/80 ring-offset-1 ring-offset-white dark:ring-offset-gray-900' : ''}`}
        />
        <span className={`text-[12px] font-medium ${ui.text}`}>{ui.label}</span>
      </div>

      {/* Details on hover / keyboard focus */}
      <div
        role="tooltip"
        className="pointer-events-none absolute left-0 bottom-full mb-2 w-64 z-50 opacity-0 translate-y-1 transition-[opacity,transform] duration-150 ease-out group-hover:opacity-100 group-hover:translate-y-0 group-focus-within:opacity-100 group-focus-within:translate-y-0"
      >
        <div className="p-3 rounded-xl bg-white/95 dark:bg-gray-900/95 backdrop-blur-xl border border-white/60 dark:border-white/10 shadow-glass dark:shadow-glass-dark">
          <p className="text-[12px] font-semibold text-gray-900 dark:text-white">{ui.detail}</p>
          <ul className="mt-2 space-y-1">
            {rows.map((r) => (
              <li key={r.name} className="flex items-center justify-between gap-3 text-[12px]">
                <span className="text-gray-500 dark:text-gray-400 truncate">{r.name}</span>
                <span className={`shrink-0 font-medium ${r.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>{r.value}</span>
              </li>
            ))}
          </ul>
          {vendorIssues.length > 0 && health.status === 'ok' && (
            <p className="mt-2 text-[11px] text-gray-400 dark:text-gray-500">
              A página de status do fornecedor reporta instabilidade, mas o acesso da faculdade está funcionando.
            </p>
          )}
          {health.checked_at && (
            <p className="mt-2 text-[11px] text-gray-400 dark:text-gray-500">
              Verificado às {new Date(health.checked_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

interface NasajonHealth {
  reachable: boolean;
  status: 'ok' | 'degraded' | 'down';
  database: 'up' | 'down' | null;
  redis: 'up' | 'down' | null;
}

function NasajonStatus() {
  const [health, setHealth] = useState<NasajonHealth | null>(null);

  const check = useCallback(async () => {
    try {
      const res = await api.get<NasajonHealth>('/health/nasajon');
      setHealth(res.data);
    } catch {
      setHealth({ reachable: false, status: 'down', database: null, redis: null });
    }
  }, []);

  useEffect(() => {
    check();
    const id = setInterval(check, 30_000);
    return () => clearInterval(id);
  }, [check]);

  if (health === null) return null;

  const dotColor =
    health.status === 'ok' ? 'bg-emerald-500' :
    health.status === 'degraded' ? 'bg-amber-400' :
    'bg-red-400';

  const labelColor =
    health.status === 'ok' ? 'text-gray-400 dark:text-gray-500' :
    health.status === 'degraded' ? 'text-amber-600' :
    'text-red-500';

  const downServices = [
    health.database === 'down' && 'database',
    health.redis === 'down' && 'redis',
  ].filter(Boolean).join(', ');

  const tooltip =
    health.status === 'ok' ? 'Nasajon disponível' :
    health.status === 'degraded' ? `Nasajon degradado — ${downServices} indisponível` :
    'Nasajon indisponível';

  return (
    <div
      className="flex items-center gap-2 px-3 py-2 rounded-xl cursor-default"
      title={tooltip}
    >
      <span className={`shrink-0 w-2 h-2 rounded-full ${dotColor}`} />
      <span className={`text-[12px] font-medium ${labelColor}`}>
        Nasajon{health.status === 'degraded' && downServices ? ` (${downServices})` : ''}
      </span>
    </div>
  );
}

interface NavItem {
  to: string;
  icon: ReactNode;
  label: string;
  roles?: string[];
}

const navItems: NavItem[] = [
  { to: '/', icon: <Printer size={19} />, label: 'Impressão', roles: ['operator', 'admin'] },
  { to: '/today', icon: <List size={19} />, label: 'Hoje', roles: ['operator', 'auditor', 'admin'] },
  { to: '/adjust', icon: <FileEdit size={19} />, label: 'Ajuste', roles: ['operator', 'admin'] },
  { to: '/reports', icon: <BarChart2 size={19} />, label: 'Relatórios', roles: ['operator', 'auditor', 'admin'] },
  { to: '/settings', icon: <Settings size={19} />, label: 'Config.', roles: ['admin'] },
];

function ChangePasswordModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const reset = () => {
    setCurrent(''); setNext(''); setConfirm(''); setError(''); setSuccess(false);
  };

  const handleClose = () => { reset(); onClose(); };

  const submit = async () => {
    if (!current || !next || !confirm) { setError('Preencha todos os campos.'); return; }
    if (next !== confirm) { setError('Nova senha e confirmação não coincidem.'); return; }
    if (next.length < 8) { setError('A nova senha deve ter pelo menos 8 caracteres.'); return; }
    setLoading(true);
    setError('');
    try {
      await api.post('/auth/change-password', { current_password: current, new_password: next });
      setSuccess(true);
      setTimeout(handleClose, 1500);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal open={open} onClose={handleClose} title="Alterar Senha" size="sm">
      {success ? (
        <p className="text-[15px] text-emerald-600 text-center py-4 font-medium">Senha alterada com sucesso!</p>
      ) : (
        <div className="space-y-4">
          <Input
            label="Senha atual"
            type="password"
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
            autoFocus
          />
          <Input
            label="Nova senha"
            type="password"
            value={next}
            onChange={(e) => setNext(e.target.value)}
          />
          <Input
            label="Confirmar nova senha"
            type="password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && submit()}
          />
          {error && <p className="text-[14px] text-red-500">{error}</p>}
          <div className="flex gap-2 pt-1">
            <Button variant="secondary" size="sm" onClick={handleClose}>Cancelar</Button>
            <Button onClick={submit} loading={loading} className="flex-1 justify-center" size="sm">
              Salvar
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}

export function Layout({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const { theme, setTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [changePasswordOpen, setChangePasswordOpen] = useState(false);

  const isReportsRoute = location.pathname === '/reports';
  const activeReportTab = parseReportTab(new URLSearchParams(location.search).get('tab'));
  const activeReportGroup =
    REPORT_MENU_GROUPS.find((g) => g.items.some((i) => i.key === activeReportTab))?.title ??
    REPORT_MENU_GROUPS[0].title;
  const [reportsOpen, setReportsOpen] = useState(isReportsRoute);
  const [openGroup, setOpenGroup] = useState<string>(activeReportGroup);

  useEffect(() => {
    setReportsOpen(isReportsRoute);
  }, [isReportsRoute]);

  useEffect(() => {
    if (isReportsRoute) {
      setOpenGroup(activeReportGroup);
    }
  }, [isReportsRoute, activeReportGroup]);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const visibleItems = navItems.filter(
    (item) => !item.roles || (user && item.roles.includes(user.role))
  );

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 via-white to-gray-100 dark:from-gray-950 dark:via-gray-900 dark:to-gray-950 flex flex-col">
      {/* Top bar */}
      <header className="sticky top-0 z-40 bg-white/80 dark:bg-gray-900/80 backdrop-blur-xl border-b border-white/60 dark:border-white/10 shadow-glass-sm dark:shadow-glass-sm-dark">
        <div className="max-w-6xl mx-auto px-5 h-14 flex items-center justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <Link to="/" className="shrink-0 hover:opacity-80 transition-opacity" aria-label="Paperprint — página inicial">
              {/* "paper" artwork for the light theme, "toner" for the dark theme */}
              <img src="/logo-light.png" alt="Paperprint" className="h-8 w-auto max-w-none select-none block dark:hidden" draggable={false} />
              <img src="/logo-dark.png" alt="Paperprint" className="h-8 w-auto max-w-none select-none hidden dark:block" draggable={false} />
            </Link>
            <span className="shrink-0 h-6 w-px bg-gray-300 dark:bg-gray-700" aria-hidden="true" />
            <span className="truncate text-[14px] font-medium text-gray-600 dark:text-gray-300 tracking-tight">
              Faculdade de Medicina de Campos
            </span>
          </div>

          {user && (
            <div className="flex items-center gap-2">
              {/* Theme toggle */}
              <button
                onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                className="p-2 text-gray-400 dark:text-gray-500 hover:text-gray-700 dark:hover:text-gray-200 rounded-xl hover:bg-gray-100/80 dark:hover:bg-gray-800/80 transition-colors"
                title={theme === 'dark' ? 'Mudar para tema claro' : 'Mudar para tema escuro'}
              >
                {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
              </button>

              {/* User menu */}
              <div className="relative">
                <button
                  onClick={() => setUserMenuOpen((v) => !v)}
                  className="flex items-center gap-2 px-3 py-1.5 rounded-xl hover:bg-gray-100/80 dark:hover:bg-gray-800/80 transition-colors"
                >
                  <span className="text-[14px] text-gray-700 dark:text-gray-300">
                    {user.login}
                  </span>
                  <span className="text-[12px] text-gray-400 dark:text-gray-500">{ROLE_LABELS[user.role]}</span>
                  <ChevronDown size={14} className="text-gray-400 dark:text-gray-500" />
                </button>

                {userMenuOpen && (
                  <>
                    <div className="fixed inset-0 z-10" onClick={() => setUserMenuOpen(false)} />
                    <div className="absolute right-0 top-full mt-1 z-20 w-52 bg-white/95 dark:bg-gray-900/95 backdrop-blur-xl border border-gray-200 dark:border-gray-700 rounded-xl shadow-glass dark:shadow-glass-dark overflow-hidden animate-scaleIn">
                      <button
                        onClick={() => { setUserMenuOpen(false); setChangePasswordOpen(true); }}
                        className="w-full flex items-center gap-3 px-4 py-3 text-[14px] text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800/60 transition-colors text-left"
                      >
                        <KeyRound size={16} className="text-gray-400 dark:text-gray-500" />
                        Alterar senha
                      </button>
                      <div className="border-t border-gray-100 dark:border-gray-800" />
                      <button
                        onClick={() => { setUserMenuOpen(false); handleLogout(); }}
                        className="w-full flex items-center gap-3 px-4 py-3 text-[14px] text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors text-left"
                      >
                        <LogOut size={16} />
                        Sair
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      </header>

      <div className="flex flex-1 max-w-6xl mx-auto w-full px-5 py-6 gap-7">
        {/* Sidebar */}
        <nav className="shrink-0 w-48">
          <div className="sticky top-20">
            <ul className="space-y-1">
              {visibleItems.map((item) => {
                if (item.to === '/reports') {
                  return (
                    <li key={item.to}>
                      <button
                        type="button"
                        onClick={() => {
                          if (isReportsRoute) {
                            setReportsOpen((v) => !v);
                          } else {
                            setReportsOpen(true);
                            navigate('/reports');
                          }
                        }}
                        aria-expanded={reportsOpen}
                        className={`w-full flex items-center justify-between px-4 py-3 rounded-xl text-[14px] font-medium transition-all duration-150 ${
                          isReportsRoute
                            ? 'bg-gray-900 dark:bg-white text-white dark:text-gray-900 shadow-sm'
                            : 'text-gray-600 dark:text-gray-400 hover:bg-gray-100/80 dark:hover:bg-gray-800/80 hover:text-gray-900 dark:hover:text-white'
                        }`}
                      >
                        <span className="flex items-center gap-3">
                          {item.icon}
                          {item.label}
                        </span>
                        <ChevronDown
                          size={15}
                          className={`transition-transform duration-200 ${reportsOpen ? 'rotate-180' : ''} ${
                            isReportsRoute ? 'opacity-80' : 'text-gray-400 dark:text-gray-500'
                          }`}
                        />
                      </button>

                      {/* Collapsible reports submenu (single-group accordion) */}
                      <div
                        className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out ${
                          reportsOpen ? 'grid-rows-[1fr] opacity-100 mt-1.5' : 'grid-rows-[0fr] opacity-0'
                        }`}
                      >
                        <div className="overflow-hidden">
                          <div className="ml-3 pl-2 border-l border-gray-200/80 dark:border-gray-800 space-y-1 py-1">
                            {REPORT_MENU_GROUPS.map((group) => {
                              const isGroupOpen = openGroup === group.title;
                              const hasActiveItem = isReportsRoute && group.items.some((i) => i.key === activeReportTab);
                              return (
                                <div key={group.title}>
                                  <button
                                    type="button"
                                    onClick={() => setOpenGroup(group.title)}
                                    aria-expanded={isGroupOpen}
                                    className={`w-full flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-lg text-[11px] font-semibold uppercase tracking-wider transition-colors ${
                                      isGroupOpen
                                        ? 'text-gray-900 dark:text-white bg-gray-100/70 dark:bg-gray-800/60'
                                        : 'text-gray-400 dark:text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 hover:bg-gray-100/50 dark:hover:bg-gray-800/40'
                                    }`}
                                  >
                                    <span className="flex items-center gap-1.5 truncate">
                                      <span className="truncate">{group.title}</span>
                                      {hasActiveItem && !isGroupOpen && (
                                        <span className="w-1.5 h-1.5 rounded-full bg-gray-900 dark:bg-white shrink-0" />
                                      )}
                                    </span>
                                    <ChevronRight
                                      size={12}
                                      className={`shrink-0 transition-transform duration-200 ${isGroupOpen ? 'rotate-90 text-gray-700 dark:text-gray-300' : ''}`}
                                    />
                                  </button>

                                  <div
                                    className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out ${
                                      isGroupOpen ? 'grid-rows-[1fr] opacity-100 mt-0.5' : 'grid-rows-[0fr] opacity-0'
                                    }`}
                                  >
                                    <div className="overflow-hidden">
                                      <div className="space-y-0.5 pl-1 pb-1">
                                        {group.items.map((rep) => {
                                          const Icon = rep.icon;
                                          const isSelected = isReportsRoute && activeReportTab === rep.key;
                                          return (
                                            <Link
                                              key={rep.key}
                                              to={`/reports?tab=${rep.key}`}
                                              className={`flex items-center gap-2 px-2 py-1.5 rounded-lg text-[12.5px] transition-all duration-150 ${
                                                isSelected
                                                  ? 'bg-gray-900/10 dark:bg-white/15 text-gray-900 dark:text-white font-semibold'
                                                  : 'text-gray-500 dark:text-gray-400 font-medium hover:bg-gray-100/80 dark:hover:bg-gray-800/60 hover:text-gray-900 dark:hover:text-white'
                                              }`}
                                            >
                                              <Icon
                                                size={13}
                                                className={`shrink-0 ${isSelected ? 'text-gray-900 dark:text-white' : 'text-gray-400 dark:text-gray-500'}`}
                                              />
                                              <span className="truncate">{rep.label}</span>
                                            </Link>
                                          );
                                        })}
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    </li>
                  );
                }

                return (
                  <li key={item.to}>
                    <NavLink
                      to={item.to}
                      end={item.to === '/'}
                      className={({ isActive }) =>
                        `flex items-center gap-3 px-4 py-3 rounded-xl text-[14px] font-medium transition-all duration-150 ${
                          isActive
                            ? 'bg-gray-900 dark:bg-white text-white dark:text-gray-900 shadow-sm'
                            : 'text-gray-600 dark:text-gray-400 hover:bg-gray-100/80 dark:hover:bg-gray-800/80 hover:text-gray-900 dark:hover:text-white'
                        }`
                      }
                    >
                      {item.icon}
                      {item.label}
                    </NavLink>
                  </li>
                );
              })}
            </ul>
            <PrinterWidget />
            <PerseusStatus />
            <NasajonStatus />
          </div>
        </nav>

        {/* Main content */}
        <main className="flex-1 min-w-0 animate-fadeIn">
          {children}
        </main>
      </div>

      {/* Version watermark */}
      <div className="fixed bottom-3 right-4 z-30 pointer-events-none">
        <span className="text-[11px] text-gray-300 dark:text-gray-700 font-medium select-none">
          v{APP_VERSION}
        </span>
      </div>

      <ChangePasswordModal open={changePasswordOpen} onClose={() => setChangePasswordOpen(false)} />
    </div>
  );
}
