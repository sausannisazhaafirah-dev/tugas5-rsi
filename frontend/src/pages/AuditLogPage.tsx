import { useEffect, useState, type FormEvent } from 'react';
import { ChevronLeft, ChevronRight, Eye, RotateCcw, Search, X } from 'lucide-react';
import { auditApi } from '../lib/api';
import { readError } from '../lib/errors';
import { btn, inputClass } from '../lib/styles';
import { Alert, Spinner } from '../components/ui';
import type { AuditLog, AuditLogPage as AuditPageData, AuditLogQuery } from '../types/api';

const PAGE_SIZE = 20;

const ACTIONS = [
  'LOGIN',
  'LOGOUT',
  'CREATE_MENU',
  'UPDATE_MENU',
  'DELETE_MENU',
  'CREATE_STALL',
  'UPDATE_STALL',
  'DELETE_STALL',
  'CREATE_REVIEW',
  'DELETE_REVIEW',
  'CREATE_ORDER',
  'UPDATE_ORDER_STATUS',
];
const TABLES = ['USERS', 'MENU_ITEMS', 'STALLS', 'REVIEWS', 'ORDERS'];

type Filters = Required<Pick<AuditLogQuery, 'action' | 'targetTable' | 'targetId' | 'userId' | 'from' | 'to'>>;
const emptyFilters: Filters = { action: '', targetTable: '', targetId: '', userId: '', from: '', to: '' };

const formatTime = (iso: string) =>
  new Date(iso).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'medium' });

// Warna badge per jenis aksi (merah sengaja tidak dipakai; hapus memakai pink lembut).
function actionTone(action: string) {
  if (action === 'LOGIN' || action === 'LOGOUT') return 'bg-brand-soft text-brand-dark';
  if (action.startsWith('CREATE')) return 'bg-mint text-brand-dark';
  if (action.startsWith('UPDATE')) return 'bg-peach text-peach-ink';
  if (action.startsWith('DELETE')) return 'bg-rose-soft text-rose';
  return 'bg-line text-ink';
}

// Ringkasan singkat isi metadata untuk kolom tabel.
function summarize(log: AuditLog): string {
  const m = (log.metadata ?? {}) as Record<string, unknown>;
  if (log.action === 'LOGIN' || log.action === 'LOGOUT') {
    return `${String(m.result ?? '-')}, IP ${String(m.ip_address ?? '-')}`;
  }
  if (log.action === 'CREATE_ORDER') return `${String(m.orderCode)}, total Rp${String(m.total)}`;
  if (log.action === 'UPDATE_ORDER_STATUS') return `${String(m.before)} ke ${String(m.after)}`;
  if (Array.isArray(m.changed)) {
    return m.changed.length > 0 ? `Mengubah ${m.changed.join(', ')}` : 'Tidak ada perubahan';
  }
  const snap = (m.after ?? m.before) as Record<string, unknown> | undefined;
  if (snap?.name) return String(snap.name);
  if (snap?.rating !== undefined) return `Rating ${String(snap.rating)} untuk warung #${String(snap.stallId)}`;
  return '-';
}

export default function AuditLogPage() {
  // draft = isi form yang sedang diketik; applied = filter yang benar-benar dikirim ke backend.
  const [draft, setDraft] = useState<Filters>(emptyFilters);
  const [applied, setApplied] = useState<Filters>(emptyFilters);
  const [page, setPage] = useState(1);

  const [data, setData] = useState<AuditPageData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const [selectedId, setSelectedId] = useState<number | null>(null);

  // GET /audit-logs?page&pageSize&filter...
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setFieldErrors({});
    auditApi
      .list({ ...applied, page, pageSize: PAGE_SIZE })
      .then((res) => active && setData(res))
      .catch((err) => {
        if (!active) return;
        const info = readError(err);
        setError(info.message);
        setFieldErrors(info.fields);
        setData(null);
      })
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [applied, page]);

  function apply(e: FormEvent) {
    e.preventDefault();
    setPage(1);
    setApplied({ ...draft });
  }

  function reset() {
    setDraft(emptyFilters);
    setPage(1);
    setApplied(emptyFilters);
  }

  const set = (key: keyof Filters) => (value: string) => setDraft((d) => ({ ...d, [key]: value }));
  const pagination = data?.pagination;

  return (
    <div>
      <h1 className="font-display text-3xl text-brand-dark">Audit log</h1>
      <p className="mt-1 text-muted">Jejak aktivitas login, logout, menu, pesanan, warung, dan review. Hanya bisa dilihat admin.</p>

      <form onSubmit={apply} className="mt-6 rounded-3xl border border-line bg-white p-5">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
          <FilterSelect label="Aksi" id="action" value={draft.action} options={ACTIONS} onChange={set('action')} error={fieldErrors.action} />
          <FilterSelect label="Tabel target" id="targetTable" value={draft.targetTable} options={TABLES} onChange={set('targetTable')} error={fieldErrors.targetTable} />
          <FilterInput label="ID target" id="targetId" type="number" value={draft.targetId} onChange={set('targetId')} error={fieldErrors.targetId} />
          <FilterInput label="ID user" id="userId" type="number" value={draft.userId} onChange={set('userId')} error={fieldErrors.userId} />
          <FilterInput label="Dari tanggal" id="from" type="date" value={draft.from} onChange={set('from')} error={fieldErrors.from} />
          <FilterInput label="Sampai tanggal" id="to" type="date" value={draft.to} onChange={set('to')} error={fieldErrors.to} />
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={reset} className={btn.secondary}>
            <RotateCcw className="size-4" aria-hidden="true" />
            Reset
          </button>
          <button type="submit" className={btn.primary}>
            <Search className="size-4" aria-hidden="true" />
            Terapkan
          </button>
        </div>
      </form>

      <div className="mt-6">
        {error && <Alert tone="error">{error}</Alert>}

        {loading ? (
          <Spinner label="Memuat audit log…" />
        ) : data && data.items.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-line bg-white px-6 py-12 text-center text-muted">
            Tidak ada aktivitas yang cocok dengan filter ini. Coba longgarkan filter atau tekan Reset.
          </div>
        ) : data ? (
          <div className="overflow-x-auto rounded-3xl border border-line bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line bg-brand-soft/60 text-xs text-muted">
                <tr>
                  <th className="px-4 py-3 font-semibold">Waktu</th>
                  <th className="px-4 py-3 font-semibold">Aksi</th>
                  <th className="px-4 py-3 font-semibold">Target</th>
                  <th className="px-4 py-3 font-semibold">Pengguna</th>
                  <th className="px-4 py-3 font-semibold">Ringkasan</th>
                  <th className="px-4 py-3 font-semibold"><span className="sr-only">Detail</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data.items.map((log) => (
                  <tr key={log.id} className="hover:bg-page">
                    <td className="whitespace-nowrap px-4 py-3 text-muted">{formatTime(log.createdAt)}</td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${actionTone(log.action)}`}>{log.action}</span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      {log.targetTable} <span className="text-muted">#{log.targetId}</span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="block font-medium">{log.userName ?? '-'}</span>
                      <span className="block text-xs text-muted">ID {log.userId}</span>
                    </td>
                    <td className="max-w-56 truncate px-4 py-3 text-muted">{summarize(log)}</td>
                    <td className="px-4 py-3 text-right">
                      <button type="button" onClick={() => setSelectedId(log.id)} className={`${btn.secondary} ${btn.small}`}>
                        <Eye className="size-3.5" aria-hidden="true" />
                        Detail
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}

        {pagination && pagination.total > 0 && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-muted">
            <span>
              Halaman {pagination.page} dari {pagination.totalPages}, total {pagination.total} catatan
            </span>
            <div className="flex gap-2">
              <button type="button" disabled={page <= 1 || loading} onClick={() => setPage((p) => p - 1)} className={`${btn.secondary} ${btn.small}`}>
                <ChevronLeft className="size-3.5" aria-hidden="true" />
                Sebelumnya
              </button>
              <button type="button" disabled={page >= pagination.totalPages || loading} onClick={() => setPage((p) => p + 1)} className={`${btn.secondary} ${btn.small}`}>
                Berikutnya
                <ChevronRight className="size-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </div>

      {selectedId !== null && <AuditDetailModal id={selectedId} onClose={() => setSelectedId(null)} />}
    </div>
  );
}

// Modal detail: memanggil GET /audit-logs/:id lalu menampilkan metadata lengkap.
function AuditDetailModal({ id, onClose }: { id: number; onClose: () => void }) {
  const [log, setLog] = useState<AuditLog | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    auditApi
      .get(id)
      .then((res) => active && setLog(res))
      .catch((err) => active && setError(readError(err).message));
    return () => {
      active = false;
    };
  }, [id]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const meta = (log?.metadata ?? {}) as Record<string, unknown>;

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-ink/40 p-4" role="dialog" aria-modal="true" aria-labelledby="audit-title" onClick={onClose}>
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-4">
          <h2 id="audit-title" className="font-display text-xl text-brand-dark">
            Detail audit #{id}
          </h2>
          <button type="button" onClick={onClose} className="rounded-full p-1.5 text-muted hover:bg-brand-soft" aria-label="Tutup">
            <X className="size-4" />
          </button>
        </div>

        {error && <div className="mt-4"><Alert tone="error">{error}</Alert></div>}
        {!log && !error && <Spinner label="Memuat detail…" />}

        {log && (
          <>
            <dl className="mt-4 grid grid-cols-[8rem_1fr] gap-x-4 gap-y-2.5 text-sm">
              <dt className="text-muted">Waktu</dt>
              <dd>{formatTime(log.createdAt)}</dd>
              <dt className="text-muted">Aksi</dt>
              <dd>
                <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${actionTone(log.action)}`}>{log.action}</span>
              </dd>
              <dt className="text-muted">Target</dt>
              <dd>{log.targetTable} #{log.targetId}</dd>
              <dt className="text-muted">Pengguna</dt>
              <dd>
                {log.userName ?? '-'} (ID {log.userId})
                <span className="block text-xs text-muted">{log.userEmail ?? '-'}</span>
              </dd>
              {meta.result !== undefined && (
                <>
                  <dt className="text-muted">Hasil</dt>
                  <dd>{String(meta.result)}</dd>
                </>
              )}
              <dt className="text-muted">IP address</dt>
              <dd className="font-mono text-xs">{String(meta.ip_address ?? '-')}</dd>
              <dt className="text-muted">User agent</dt>
              <dd className="break-all text-xs">{String(meta.user_agent ?? '-')}</dd>
            </dl>

            <h3 className="mt-5 text-xs font-semibold text-muted">Metadata</h3>
            <pre className="mt-1.5 overflow-x-auto rounded-2xl bg-page p-4 text-xs leading-relaxed text-ink">
              {JSON.stringify(log.metadata, null, 2)}
            </pre>
          </>
        )}
      </div>
    </div>
  );
}

interface FilterProps {
  label: string;
  id: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
}

function FilterInput({ type, ...p }: FilterProps & { type: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={p.id} className="text-xs font-medium text-muted">{p.label}</label>
      <input
        id={p.id}
        type={type}
        min={type === 'number' ? 1 : undefined}
        value={p.value}
        onChange={(e) => p.onChange(e.target.value)}
        className={`${inputClass} ${p.error ? 'border-red-400' : 'border-line'}`}
      />
      {p.error && <p className="text-xs text-red-700">{p.error}</p>}
    </div>
  );
}

function FilterSelect({ options, ...p }: FilterProps & { options: string[] }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={p.id} className="text-xs font-medium text-muted">{p.label}</label>
      <select
        id={p.id}
        value={p.value}
        onChange={(e) => p.onChange(e.target.value)}
        className={`${inputClass} ${p.error ? 'border-red-400' : 'border-line'}`}
      >
        <option value="">Semua</option>
        {options.map((o) => (
          <option key={o} value={o}>{o}</option>
        ))}
      </select>
      {p.error && <p className="text-xs text-red-700">{p.error}</p>}
    </div>
  );
}