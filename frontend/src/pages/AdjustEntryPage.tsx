import { useState, useEffect } from 'react';
import api from '../lib/api';
import { Button } from '../components/Button';
import { Input } from '../components/Input';
import { Modal } from '../components/Modal';
import { Spinner } from '../components/Spinner';
import { extractApiError } from '../lib/errors';
import { AlertTriangle, Building2, FileX, Search } from 'lucide-react';
import { InternalPrintEvent, PrintEntry, PrintOperation } from '../types';
import { formatDate, ENTRY_TYPE_LABELS, STATUS_LABELS } from '../lib/format';

interface OperationWithEntries {
  operation: PrintOperation;
  entries: PrintEntry[];
}

interface WasteEventAdjust {
  id: number;
  type: 'error' | 'blank';
  sheets: number;
  operator_login: string;
  created_at: string;
  user_name?: string;
  user_identifier?: string;
  user_type?: string;
  print_operation_id?: number;
  entries: PrintEntry[];
}

export function AdjustEntryPage() {
  const [operationId, setOperationId] = useState('');
  const [loadingOp, setLoadingOp] = useState(false);
  const [operations, setOperations] = useState<OperationWithEntries[]>([]);
  const [loadingRecent, setLoadingRecent] = useState(true);
  const [searchError, setSearchError] = useState('');

  const [wasteEvents, setWasteEvents] = useState<WasteEventAdjust[]>([]);
  const [internalEvents, setInternalEvents] = useState<InternalPrintEvent[]>([]);

  const [adjustEntry, setAdjustEntry] = useState<PrintEntry | null>(null);
  const [newSheets, setNewSheets] = useState('');
  const [reason, setReason] = useState('');
  const [adjusting, setAdjusting] = useState(false);
  const [adjustError, setAdjustError] = useState('');
  const [confirmAdjust, setConfirmAdjust] = useState(false);

  const [adjustWaste, setAdjustWaste] = useState<WasteEventAdjust | null>(null);
  const [newWasteSheets, setNewWasteSheets] = useState('');
  const [wasteReason, setWasteReason] = useState('');
  const [adjustingWaste, setAdjustingWaste] = useState(false);
  const [adjustWasteError, setAdjustWasteError] = useState('');
  const [confirmAdjustWaste, setConfirmAdjustWaste] = useState(false);

  const [adjustInternal, setAdjustInternal] = useState<InternalPrintEvent | null>(null);
  const [newInternalSheets, setNewInternalSheets] = useState('');
  const [internalReason, setInternalReason] = useState('');
  const [adjustingInternal, setAdjustingInternal] = useState(false);
  const [adjustInternalError, setAdjustInternalError] = useState('');
  const [confirmAdjustInternal, setConfirmAdjustInternal] = useState(false);

  useEffect(() => {
    Promise.all([
      api.get<{ operations: Array<PrintOperation & { entries: PrintEntry[] }> }>('/print/operations/recent'),
      api.get<{ events: WasteEventAdjust[] }>('/waste/recent?limit=20'),
      api.get<{ events: InternalPrintEvent[] }>('/internal-prints/recent?limit=20'),
    ]).then(([opsRes, wasteRes, internalRes]) => {
      setOperations(opsRes.data.operations.map((op) => ({ operation: op, entries: op.entries })));
      setWasteEvents(wasteRes.data.events);
      setInternalEvents(internalRes.data.events);
    }).finally(() => setLoadingRecent(false));
  }, []);

  const searchOperation = async () => {
    const id = operationId.trim();
    if (!id) return;
    setLoadingOp(true);
    setSearchError('');
    try {
      const res = await api.get<{ operation: PrintOperation; entries: PrintEntry[] }>(`/print/operations/${id}`);
      setOperations((prev) => {
        const filtered = prev.filter((o) => o.operation.id !== res.data.operation.id);
        return [{ operation: res.data.operation, entries: res.data.entries }, ...filtered];
      });
      setOperationId('');
    } catch (err) {
      setSearchError(extractApiError(err));
    } finally {
      setLoadingOp(false);
    }
  };

  const updateEntryInState = (entryId: number, newSheetsVal: number) => {
    setOperations((prev) =>
      prev.map((o) => ({
        ...o,
        entries: o.entries.map((e) => e.id === entryId ? { ...e, sheets: newSheetsVal } : e),
      }))
    );
    setWasteEvents((prev) =>
      prev.map((w) => ({
        ...w,
        entries: w.entries.map((e) => e.id === entryId ? { ...e, sheets: newSheetsVal } : e),
      }))
    );
  };

  const submitAdjust = async () => {
    if (!adjustEntry) return;
    setAdjusting(true);
    setAdjustError('');
    try {
      await api.patch(`/print/entries/${adjustEntry.id}`, {
        sheets: parseInt(newSheets),
        reason: reason.trim(),
      });
      updateEntryInState(adjustEntry.id, parseInt(newSheets));
      setAdjustEntry(null);
      setNewSheets('');
      setReason('');
      setConfirmAdjust(false);
    } catch (err) {
      setAdjustError(extractApiError(err));
    } finally {
      setAdjusting(false);
    }
  };

  const submitAdjustWaste = async () => {
    if (!adjustWaste) return;
    setAdjustingWaste(true);
    setAdjustWasteError('');
    try {
      await api.patch(`/waste/${adjustWaste.id}`, {
        sheets: parseInt(newWasteSheets),
        reason: wasteReason.trim(),
      });
      setWasteEvents((prev) =>
        prev.map((w) => w.id === adjustWaste.id ? { ...w, sheets: parseInt(newWasteSheets) } : w)
      );
      setAdjustWaste(null);
      setNewWasteSheets('');
      setWasteReason('');
      setConfirmAdjustWaste(false);
    } catch (err) {
      setAdjustWasteError(extractApiError(err));
    } finally {
      setAdjustingWaste(false);
    }
  };

  const submitAdjustInternal = async () => {
    if (!adjustInternal) return;
    setAdjustingInternal(true);
    setAdjustInternalError('');
    try {
      await api.patch(`/internal-prints/${adjustInternal.id}`, {
        sheets: parseInt(newInternalSheets, 10),
        reason: internalReason.trim(),
      });
      setInternalEvents((prev) =>
        prev.map((item) => item.id === adjustInternal.id ? { ...item, sheets: parseInt(newInternalSheets, 10) } : item)
      );
      setAdjustInternal(null);
      setNewInternalSheets('');
      setInternalReason('');
      setConfirmAdjustInternal(false);
    } catch (err) {
      setAdjustInternalError(extractApiError(err));
    } finally {
      setAdjustingInternal(false);
    }
  };

  const entryDisplayName = (e: PrintEntry) => e.user_name ?? e.student_name ?? '—';

  return (
    <div className="space-y-4 max-w-2xl">
      <h1 className="text-[20px] font-semibold text-gray-900 dark:text-white">Ajuste de Lançamento</h1>

      {/* Search */}
      <div className="bg-white/70 dark:bg-white/5 backdrop-blur-xl border border-white/60 dark:border-white/10 rounded-2xl shadow-glass dark:shadow-glass-dark p-5">
        <p className="text-[14px] text-gray-500 dark:text-gray-400 mb-3">
          Busque por ID ou navegue pelas últimas operações abaixo. Todo ajuste é registrado em auditoria.
        </p>
        <div className="flex gap-2">
          <Input
            placeholder="ID da operação"
            value={operationId}
            onChange={(e) => setOperationId(e.target.value.replace(/[^0-9]/g, ''))}
            onKeyDown={(e) => e.key === 'Enter' && searchOperation()}
            className="flex-1"
          />
          <Button onClick={searchOperation} loading={loadingOp} size="sm" variant="secondary">
            <Search size={16} /> Buscar
          </Button>
        </div>
        {searchError && <p className="text-[14px] text-red-500 mt-2">{searchError}</p>}
      </div>

      {loadingRecent ? (
        <div className="flex justify-center py-8"><Spinner /></div>
      ) : (
        <>
          {/* Regular print operations */}
          {operations.length === 0 && internalEvents.length === 0 && wasteEvents.length === 0 ? (
            <p className="text-center text-[15px] text-gray-400 dark:text-gray-500 py-8">Nenhuma operação registrada.</p>
          ) : (
            <div className="space-y-3">
              {operations.map((o) => (
                <div key={o.operation.id} className="bg-white/70 dark:bg-white/5 backdrop-blur-xl border border-white/60 dark:border-white/10 rounded-2xl shadow-glass dark:shadow-glass-dark overflow-hidden animate-fadeIn">
                  <div className="px-5 py-3.5 border-b border-gray-100 dark:border-gray-800 bg-gray-50/60 dark:bg-gray-800/60 flex items-center justify-between">
                    <div>
                      <p className="text-[14px] font-semibold text-gray-900 dark:text-white">
                        Operação #{o.operation.id}
                        <span className="ml-2 font-normal text-gray-500 dark:text-gray-400">·</span>
                        <span className="ml-2 font-normal text-gray-700 dark:text-gray-200">
                          {o.operation.user_name ?? o.operation.student_name}
                        </span>
                      </p>
                      <p className="text-[12px] text-gray-400 dark:text-gray-500 mt-0.5">
                        {o.operation.user_identifier ?? o.operation.registration_number} · op. por {o.operation.operator_login} · {formatDate(o.operation.created_at)}
                      </p>
                    </div>
                    <span className={`shrink-0 text-[12px] font-medium px-2 py-0.5 rounded-full ${
                      o.operation.status === 'completed' ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400' :
                      o.operation.status === 'contingency' ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-400' :
                      'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400'
                    }`}>
                      {STATUS_LABELS[o.operation.status] ?? o.operation.status}
                    </span>
                  </div>
                  <div className="divide-y divide-gray-100/80 dark:divide-gray-800/50">
                    {o.entries.map((e) => (
                      <div key={e.id} className="flex items-center justify-between px-5 py-3">
                        <div className="flex items-center gap-2.5">
                          <span className={`text-[12px] font-medium px-2 py-0.5 rounded-full ${e.type === 'own' ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-400' : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400'}`}>
                            {ENTRY_TYPE_LABELS[e.type]}
                          </span>
                          <span className="text-[14px] text-gray-700 dark:text-gray-200">{entryDisplayName(e)}</span>
                          {(e.user_identifier ?? e.registration_number) &&
                            (e.user_identifier ?? e.registration_number) !== (o.operation.user_identifier ?? o.operation.registration_number) && (
                            <span className="text-[12px] text-gray-400 dark:text-gray-500">({e.user_identifier ?? e.registration_number})</span>
                          )}
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          <span className="text-[16px] font-bold text-gray-900 dark:text-white">{e.sheets} folhas</span>
                          <Button variant="ghost" size="sm"
                            onClick={() => { setAdjustEntry(e); setNewSheets(String(e.sheets)); setReason(''); setAdjustError(''); }}>
                            Ajustar
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Internal print events section */}
          {internalEvents.length > 0 && (
            <div className="space-y-3">
              <p className="text-[12px] font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-widest px-1">Impressões internas</p>
              {internalEvents.map((item) => (
                <div key={`internal-${item.id}`} className="bg-white/70 dark:bg-white/5 backdrop-blur-xl border border-white/60 dark:border-white/10 rounded-2xl shadow-glass dark:shadow-glass-dark overflow-hidden animate-fadeIn">
                  <div className="px-5 py-3.5 border-b border-gray-100 dark:border-gray-800 bg-gray-50/60 dark:bg-gray-800/60 flex items-center justify-between">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400">
                        <Building2 size={15} />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[14px] font-semibold text-gray-900 dark:text-white truncate">
                          Impressão interna #{item.id}
                          {item.note && <span className="ml-2 font-normal text-gray-700 dark:text-gray-200">· {item.note}</span>}
                        </p>
                        <p className="text-[12px] text-gray-400 dark:text-gray-500 mt-0.5">
                          op. por {item.operator_login} · {formatDate(item.created_at)}
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 text-[14px] font-bold text-gray-700 dark:text-gray-200">{item.sheets} fls</span>
                  </div>
                  <div className="flex items-center justify-between px-5 py-3">
                    <p className="text-[13px] text-gray-400 dark:text-gray-500">Soma no total do dia sem debitar cota.</p>
                    <Button variant="ghost" size="sm"
                      onClick={() => { setAdjustInternal(item); setNewInternalSheets(String(item.sheets)); setInternalReason(''); setAdjustInternalError(''); }}>
                      Ajustar
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Waste events section */}
          {wasteEvents.length > 0 && (
            <div className="space-y-3">
              <p className="text-[12px] font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-widest px-1">Erros e folhas em branco</p>
              {wasteEvents.map((w) => (
                <div key={`waste-${w.id}`} className="bg-white/70 dark:bg-white/5 backdrop-blur-xl border border-white/60 dark:border-white/10 rounded-2xl shadow-glass dark:shadow-glass-dark overflow-hidden animate-fadeIn">
                  <div className="px-5 py-3.5 border-b border-gray-100 dark:border-gray-800 bg-gray-50/60 dark:bg-gray-800/60 flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${w.type === 'error' ? 'bg-red-50 dark:bg-red-950/40 text-red-400' : 'bg-gray-100 dark:bg-gray-800 text-gray-400 dark:text-gray-500'}`}>
                        {w.type === 'error' ? <AlertTriangle size={15} /> : <FileX size={15} />}
                      </div>
                      <div>
                        <p className="text-[14px] font-semibold text-gray-900 dark:text-white">
                          {w.type === 'error' ? 'Erro de impressão' : 'Folhas em branco'}
                          {w.user_name && <span className="ml-2 font-normal text-gray-700 dark:text-gray-200">· {w.user_name}</span>}
                        </p>
                        <p className="text-[12px] text-gray-400 dark:text-gray-500 mt-0.5">
                          {w.user_identifier && `${w.user_identifier} · `}op. por {w.operator_login} · {formatDate(w.created_at)}
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 text-[14px] font-bold text-gray-700 dark:text-gray-200">{w.sheets} fls</span>
                  </div>

                  {w.type === 'blank' && w.entries.length > 0 && (
                    <div className="divide-y divide-gray-100/80 dark:divide-gray-800/50">
                      {w.entries.map((e) => (
                        <div key={e.id} className="flex items-center justify-between px-5 py-3">
                          <div className="flex items-center gap-2.5">
                            <span className={`text-[12px] font-medium px-2 py-0.5 rounded-full ${e.type === 'own' ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-400' : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400'}`}>
                              {ENTRY_TYPE_LABELS[e.type]}
                            </span>
                            <span className="text-[14px] text-gray-700 dark:text-gray-200">{entryDisplayName(e)}</span>
                            {(e.user_identifier ?? e.registration_number) && (
                              <span className="text-[12px] text-gray-400 dark:text-gray-500">{e.user_identifier ?? e.registration_number}</span>
                            )}
                          </div>
                          <div className="flex items-center gap-3 shrink-0">
                            <span className="text-[16px] font-bold text-gray-900 dark:text-white">{e.sheets} folhas</span>
                            <Button variant="ghost" size="sm"
                              onClick={() => { setAdjustEntry(e); setNewSheets(String(e.sheets)); setReason(''); setAdjustError(''); }}>
                              Ajustar
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {w.type === 'error' && (
                    <div className="flex items-center justify-between px-5 py-3">
                      <p className="text-[13px] text-gray-400 dark:text-gray-500">Sem lançamentos — erros de impressão não debitam cota.</p>
                      <Button variant="ghost" size="sm"
                        onClick={() => { setAdjustWaste(w); setNewWasteSheets(String(w.sheets)); setWasteReason(''); setAdjustWasteError(''); }}>
                        Ajustar
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {/* Adjust modal step 1 */}
      <Modal open={!!adjustEntry && !confirmAdjust} onClose={() => setAdjustEntry(null)} title="Ajustar Lançamento" size="sm">
        <p className="text-[14px] text-gray-500 dark:text-gray-400 mb-4">
          Lançamento #{adjustEntry?.id} · {adjustEntry ? entryDisplayName(adjustEntry) : '—'} · atual: <strong>{adjustEntry?.sheets} folhas</strong>
        </p>
        <div className="space-y-3">
          <Input
            label="Novo valor (folhas)"
            type="number" min="0" step="1"
            value={newSheets}
            onChange={(e) => setNewSheets(e.target.value.replace(/[^0-9]/g, ''))}
            autoFocus
          />
          <div className="flex flex-col gap-1.5">
            <label className="text-[13px] font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wide">Motivo (obrigatório)</label>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              placeholder="Descreva o motivo do ajuste..."
              className="w-full px-3 py-2 text-[15px] border border-gray-200 dark:border-gray-700 rounded-xl outline-none focus:border-gray-400 focus:ring-2 focus:ring-gray-200 resize-none bg-white/70 dark:bg-gray-900/70 dark:text-white dark:placeholder:text-gray-600"
            />
          </div>
        </div>
        <div className="flex gap-2 mt-4">
          <Button variant="secondary" size="sm" onClick={() => setAdjustEntry(null)}>Cancelar</Button>
          <Button onClick={() => setConfirmAdjust(true)} disabled={newSheets === '' || !reason.trim()} className="flex-1 justify-center" size="sm">
            Avançar
          </Button>
        </div>
      </Modal>

      {/* Confirm modal step 2 */}
      <Modal open={confirmAdjust} onClose={() => setConfirmAdjust(false)} title="Confirmar Ajuste" size="sm">
        <div className="space-y-2 mb-4">
          <div className="flex justify-between text-[14px]">
            <span className="text-gray-500 dark:text-gray-400">Lançamento</span>
            <span className="font-medium dark:text-white">#{adjustEntry?.id}</span>
          </div>
          <div className="flex justify-between text-[14px]">
            <span className="text-gray-500 dark:text-gray-400">Usuário</span>
            <span className="font-medium dark:text-white">{adjustEntry ? entryDisplayName(adjustEntry) : '—'}</span>
          </div>
          <div className="flex justify-between text-[14px]">
            <span className="text-gray-500 dark:text-gray-400">Alteração</span>
            <span className="dark:text-white">
              <span className="line-through text-gray-400 dark:text-gray-500">{adjustEntry?.sheets}</span>
              {' '}&rarr;{' '}
              <strong>{newSheets} folhas</strong>
            </span>
          </div>
          <div className="pt-2 border-t border-gray-100 dark:border-gray-800">
            <p className="text-[13px] text-gray-500 dark:text-gray-400">Motivo:</p>
            <p className="text-[14px] text-gray-700 dark:text-gray-200 italic mt-0.5">"{reason}"</p>
          </div>
        </div>
        {adjustError && <p className="text-[14px] text-red-500 dark:text-red-400 mb-3">{adjustError}</p>}
        <div className="flex gap-2">
          <Button variant="secondary" size="sm" onClick={() => setConfirmAdjust(false)}>Voltar</Button>
          <Button onClick={submitAdjust} loading={adjusting} className="flex-1 justify-center" size="sm">
            Confirmar ajuste
          </Button>
        </div>
      </Modal>

      {/* Waste adjust modal step 1 */}
      <Modal open={!!adjustWaste && !confirmAdjustWaste} onClose={() => setAdjustWaste(null)} title="Ajustar Erro de Impressão" size="sm">
        <p className="text-[14px] text-gray-500 dark:text-gray-400 mb-4">
          Registro #{adjustWaste?.id} · {adjustWaste?.type === 'error' ? 'Erro de impressão' : 'Folhas em branco'} · op. por {adjustWaste?.operator_login} · atual: <strong>{adjustWaste?.sheets} folhas</strong>
        </p>
        <div className="space-y-3">
          <Input
            label="Novo valor (folhas)"
            type="number" min="0" step="1"
            value={newWasteSheets}
            onChange={(e) => setNewWasteSheets(e.target.value.replace(/[^0-9]/g, ''))}
            autoFocus
          />
          <div className="flex flex-col gap-1.5">
            <label className="text-[13px] font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wide">Motivo (obrigatório)</label>
            <textarea
              value={wasteReason}
              onChange={(e) => setWasteReason(e.target.value)}
              rows={3}
              placeholder="Descreva o motivo do ajuste..."
              className="w-full px-3 py-2 text-[15px] border border-gray-200 dark:border-gray-700 rounded-xl outline-none focus:border-gray-400 focus:ring-2 focus:ring-gray-200 resize-none bg-white/70 dark:bg-gray-900/70 dark:text-white dark:placeholder:text-gray-600"
            />
          </div>
        </div>
        <div className="flex gap-2 mt-4">
          <Button variant="secondary" size="sm" onClick={() => setAdjustWaste(null)}>Cancelar</Button>
          <Button onClick={() => setConfirmAdjustWaste(true)} disabled={newWasteSheets === '' || !wasteReason.trim()} className="flex-1 justify-center" size="sm">
            Avançar
          </Button>
        </div>
      </Modal>

      {/* Waste adjust confirm modal step 2 */}
      <Modal open={confirmAdjustWaste} onClose={() => setConfirmAdjustWaste(false)} title="Confirmar Ajuste" size="sm">
        <div className="space-y-2 mb-4">
          <div className="flex justify-between text-[14px]">
            <span className="text-gray-500 dark:text-gray-400">Registro</span>
            <span className="font-medium dark:text-white">#{adjustWaste?.id}</span>
          </div>
          <div className="flex justify-between text-[14px]">
            <span className="text-gray-500 dark:text-gray-400">Tipo</span>
            <span className="font-medium dark:text-white">{adjustWaste?.type === 'error' ? 'Erro de impressão' : 'Folhas em branco'}</span>
          </div>
          <div className="flex justify-between text-[14px]">
            <span className="text-gray-500 dark:text-gray-400">Alteração</span>
            <span className="dark:text-white">
              <span className="line-through text-gray-400 dark:text-gray-500">{adjustWaste?.sheets}</span>
              {' '}&rarr;{' '}
              <strong>{newWasteSheets} folhas</strong>
            </span>
          </div>
          <div className="pt-2 border-t border-gray-100 dark:border-gray-800">
            <p className="text-[13px] text-gray-500 dark:text-gray-400">Motivo:</p>
            <p className="text-[14px] text-gray-700 dark:text-gray-200 italic mt-0.5">"{wasteReason}"</p>
          </div>
        </div>
        {adjustWasteError && <p className="text-[14px] text-red-500 dark:text-red-400 mb-3">{adjustWasteError}</p>}
        <div className="flex gap-2">
          <Button variant="secondary" size="sm" onClick={() => setConfirmAdjustWaste(false)}>Voltar</Button>
          <Button onClick={submitAdjustWaste} loading={adjustingWaste} className="flex-1 justify-center" size="sm">
            Confirmar ajuste
          </Button>
        </div>
      </Modal>

      {/* Internal print adjust modal step 1 */}
      <Modal open={!!adjustInternal && !confirmAdjustInternal} onClose={() => setAdjustInternal(null)} title="Ajustar Impressão Interna" size="sm">
        <p className="text-[14px] text-gray-500 dark:text-gray-400 mb-4">
          Registro #{adjustInternal?.id}{adjustInternal?.note ? ` · ${adjustInternal.note}` : ''} · op. por {adjustInternal?.operator_login} · atual: <strong>{adjustInternal?.sheets} folhas</strong>
        </p>
        <div className="space-y-3">
          <Input
            label="Novo valor (folhas)"
            type="number" min="0" step="1"
            value={newInternalSheets}
            onChange={(e) => setNewInternalSheets(e.target.value.replace(/[^0-9]/g, ''))}
            autoFocus
          />
          <div className="flex flex-col gap-1.5">
            <label className="text-[13px] font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wide">Motivo (obrigatório)</label>
            <textarea
              value={internalReason}
              onChange={(e) => setInternalReason(e.target.value)}
              rows={3}
              placeholder="Descreva o motivo do ajuste..."
              className="w-full px-3 py-2 text-[15px] border border-gray-200 dark:border-gray-700 rounded-xl outline-none focus:border-gray-400 focus:ring-2 focus:ring-gray-200 resize-none bg-white/70 dark:bg-gray-900/70 dark:text-white dark:placeholder:text-gray-600"
            />
          </div>
        </div>
        <div className="flex gap-2 mt-4">
          <Button variant="secondary" size="sm" onClick={() => setAdjustInternal(null)}>Cancelar</Button>
          <Button onClick={() => setConfirmAdjustInternal(true)} disabled={newInternalSheets === '' || !internalReason.trim()} className="flex-1 justify-center" size="sm">
            Avançar
          </Button>
        </div>
      </Modal>

      {/* Internal print adjust confirm modal step 2 */}
      <Modal open={confirmAdjustInternal} onClose={() => setConfirmAdjustInternal(false)} title="Confirmar Ajuste" size="sm">
        <div className="space-y-2 mb-4">
          <div className="flex justify-between text-[14px]">
            <span className="text-gray-500 dark:text-gray-400">Registro</span>
            <span className="font-medium dark:text-white">#{adjustInternal?.id}</span>
          </div>
          <div className="flex justify-between text-[14px]">
            <span className="text-gray-500 dark:text-gray-400">Tipo</span>
            <span className="font-medium dark:text-white">Impressão interna</span>
          </div>
          <div className="flex justify-between text-[14px]">
            <span className="text-gray-500 dark:text-gray-400">Alteração</span>
            <span className="dark:text-white">
              <span className="line-through text-gray-400 dark:text-gray-500">{adjustInternal?.sheets}</span>
              {' '}&rarr;{' '}
              <strong>{newInternalSheets} folhas</strong>
            </span>
          </div>
          <div className="pt-2 border-t border-gray-100 dark:border-gray-800">
            <p className="text-[13px] text-gray-500 dark:text-gray-400">Motivo:</p>
            <p className="text-[14px] text-gray-700 dark:text-gray-200 italic mt-0.5">"{internalReason}"</p>
          </div>
        </div>
        {adjustInternalError && <p className="text-[14px] text-red-500 dark:text-red-400 mb-3">{adjustInternalError}</p>}
        <div className="flex gap-2">
          <Button variant="secondary" size="sm" onClick={() => setConfirmAdjustInternal(false)}>Voltar</Button>
          <Button onClick={submitAdjustInternal} loading={adjustingInternal} className="flex-1 justify-center" size="sm">
            Confirmar ajuste
          </Button>
        </div>
      </Modal>
    </div>
  );
}
