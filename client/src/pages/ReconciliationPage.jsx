import { useState, useEffect, useMemo, useCallback } from 'react';
import { toast } from 'react-toastify';
import { Layout } from '../components/Layout';
import { Button, FormInput, FormSelect, FormTextarea, Badge } from '../components/FormElements';
import { saleService, authService, reconciliationService } from '../services';
import { formatCurrency, formatDate, formatTime } from '../utils/helpers';

const METHODS = [
  { key: 'cash', label: 'Cash', icon: '💵' },
  { key: 'card', label: 'Card', icon: '💳' },
  { key: 'upi', label: 'UPI', icon: '📱' },
];

export const ReconciliationPage = () => {
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [cashierId, setCashierId] = useState('');
  const [users, setUsers] = useState([]);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [counted, setCounted] = useState({ cash: '', card: '', upi: '' });
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  // History state
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  useEffect(() => {
    authService.getAllUsers(100).then(res => setUsers(res.data.data)).catch(() => {});
  }, []);

  const fetchRecon = async () => {
    setLoading(true);
    try {
      const res = await saleService.getReconciliation(date, date, cashierId || undefined);
      setData(res.data.data);
      setCounted({ cash: '', card: '', upi: '' });
      setNotes('');
    } catch {
      toast.error('Failed to load reconciliation');
    } finally {
      setLoading(false);
    }
  };

  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    try {
      const res = await reconciliationService.getReconciliations({ limit: 20 });
      setHistory(res.data.data);
    } catch {
      // Non-critical — history panel just stays empty
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchRecon();
    loadHistory();
    /* eslint-disable-next-line react-hooks/exhaustive-deps */
  }, [date, cashierId]);

  const rows = useMemo(() => {
    if (!data) return [];
    return METHODS.map(m => {
      const expected = data.expected[m.key] || 0;
      const countedAmt = parseFloat(counted[m.key]) || 0;
      const variance = countedAmt - expected;
      const ann = Math.abs(expected) > 0.005 ? (variance / expected) * 100 : 0;
      return { ...m, expected, variance, ann };
    });
  }, [data, counted]);

  const totals = useMemo(() => {
    const expected = rows.reduce((s, r) => s + r.expected, 0);
    const countedAmt = rows.reduce((s, r) => s + (parseFloat(counted[r.key]) || 0), 0);
    return { expected, counted: countedAmt, variance: countedAmt - expected };
  }, [rows, counted]);

  const handleSave = async () => {
    if (!data) { toast.error('Load a reconciliation first'); return; }
    setSaving(true);
    try {
      await reconciliationService.createReconciliation({
        shiftDate: date,
        cashierId: cashierId || undefined,
        expectedCash: data.expected.cash || 0,
        expectedCard: data.expected.card || 0,
        expectedUpi: data.expected.upi || 0,
        countedCash: parseFloat(counted.cash) || 0,
        countedCard: parseFloat(counted.card) || 0,
        countedUpi: parseFloat(counted.upi) || 0,
        notes: notes.trim() || undefined
      });
      toast.success('Reconciliation saved');
      loadHistory();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to save reconciliation');
    } finally {
      setSaving(false);
    }
  };

  const selectedCashier = users.find(u => String(u.id) === String(cashierId));

  return (
    <Layout>
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Header */}
        <div>
          <p className="text-xs uppercase tracking-[0.3em] text-sky-400/70 font-semibold mb-1">Operations</p>
          <h1 className="text-3xl font-semibold text-white">Shift / Register Reconciliation</h1>
          <p className="text-slate-400 text-sm mt-1">
            Expected drawer contents per payment method for a date, after sales and refunds.
            Compare against the physically counted amount to spot shortfalls.
          </p>
        </div>

        {/* Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <FormInput label="Shift Date *" type="date" id="recon-date" value={date}
            onChange={e => setDate(e.target.value)} />
          <FormSelect label="Cashier (optional)" id="recon-cashier" value={cashierId}
            onChange={e => setCashierId(e.target.value)}>
            <option value="">All cashiers</option>
            {users.filter(u => u.role === 'staff' || u.role === 'admin').map(u => (
              <option key={u.id} value={u.id}>{u.username}</option>
            ))}
          </FormSelect>
          <div className="flex items-end">
            <Button id="recon-refresh" variant="outline" onClick={fetchRecon} loading={loading}
              disabled={!date} className="w-full">Refresh</Button>
          </div>
        </div>

        {/* Comparison table */}
        {data && (
          <div className="rounded-2xl border border-white/10 bg-slate-900/60 overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-slate-400 border-b border-white/10">
                  <th className="px-4 py-3 font-medium">Method</th>
                  <th className="px-4 py-3 font-medium text-right">Expected</th>
                  <th className="px-4 py-3 font-medium text-right">Counted</th>
                  <th className="px-4 py-3 font-medium text-right">Variance</th>
                  <th className="px-4 py-3 font-medium text-right">Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(r => (
                  <tr key={r.key} className="border-b border-white/5">
                    <td className="px-4 py-3 text-slate-100 font-medium">{r.icon} {r.label}</td>
                    <td className="px-4 py-3 text-slate-300 text-right">{formatCurrency(r.expected)}</td>
                    <td className="px-4 py-3 text-right">
                      <input
                        type="number" min="0" step="0.01" aria-label={`Counted ${r.label} amount`}
                        id={`counted-${r.key}`}
                        value={counted[r.key]}
                        onChange={e => setCounted(c => ({ ...c, [r.key]: e.target.value }))}
                        placeholder="0.00"
                        className="w-28 text-right rounded-xl border border-slate-700 bg-slate-950/80 px-2 py-1.5 text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
                      />
                    </td>
                    <td className={`px-4 py-3 text-right font-medium ${Math.abs(r.variance) < 0.005 ? 'text-slate-400' : r.variance > 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {r.variance >= 0 ? '+' : ''}{formatCurrency(r.variance)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Badge variant={Math.abs(r.variance) < 0.005 ? 'success' : Math.abs(r.ann) < 5 ? 'warning' : 'danger'}>
                        {Math.abs(r.variance) < 0.005 ? 'Balanced' : `${Math.abs(r.ann).toFixed(1)}% off`}
                      </Badge>
                    </td>
                  </tr>
                ))}
                <tr className="text-white">
                  <td className="px-4 py-3 font-semibold">Total</td>
                  <td className="px-4 py-3 text-right font-semibold">{formatCurrency(totals.expected)}</td>
                  <td className="px-4 py-3 text-right font-semibold">{formatCurrency(totals.counted)}</td>
                  <td className={`px-4 py-3 text-right font-bold ${Math.abs(totals.variance) < 0.005 ? 'text-slate-300' : totals.variance > 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {totals.variance >= 0 ? '+' : ''}{formatCurrency(totals.variance)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Badge variant={Math.abs(totals.variance) < 0.005 ? 'success' : 'danger'}>
                      {Math.abs(totals.variance) < 0.005 ? 'Balanced' : 'Shortage/Over'}
                    </Badge>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        )}

        {/* Save section — only shown once data is loaded */}
        {data && (
          <div className="rounded-2xl border border-white/10 bg-slate-900/60 p-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-200 uppercase tracking-wide">
              Save this reconciliation
            </h2>
            <FormTextarea
              label="Notes (optional)"
              id="recon-notes"
              value={notes}
              onChange={e => setNotes(e.target.value)}
              placeholder="e.g. Cash shortfall due to change error at 14:30. Reported to manager."
              rows={3}
            />
            <div className="flex items-center gap-3">
              <Button
                id="recon-save"
                variant="primary"
                onClick={handleSave}
                loading={saving}
                disabled={saving}
              >
                {saving ? 'Saving…' : 'Save Reconciliation'}
              </Button>
              {selectedCashier && (
                <span className="text-xs text-slate-500">
                  Cashier: <span className="text-slate-300">{selectedCashier.username}</span>
                </span>
              )}
              <span className="text-xs text-slate-500">
                Variance: <span className={Math.abs(totals.variance) < 0.005 ? 'text-emerald-400' : 'text-rose-400'}>
                  {totals.variance >= 0 ? '+' : ''}{formatCurrency(totals.variance)}
                </span>
              </span>
            </div>
          </div>
        )}

        {/* History table */}
        <div className="space-y-3">
          <h2 className="text-sm font-semibold text-slate-400 uppercase tracking-wide">
            Recent reconciliation history
          </h2>

          {historyLoading ? (
            <div className="text-slate-500 text-sm py-6 text-center">Loading history…</div>
          ) : history.length === 0 ? (
            <div className="rounded-2xl border border-white/10 bg-slate-900/40 py-8 text-center text-slate-500 text-sm">
              No saved reconciliations yet. Save the current one above to start the record.
            </div>
          ) : (
            <div className="rounded-2xl border border-white/10 bg-slate-900/60 overflow-hidden">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-slate-400 border-b border-white/10">
                    <th className="px-4 py-3 font-medium">Date</th>
                    <th className="px-4 py-3 font-medium">Cashier</th>
                    <th className="px-4 py-3 font-medium text-right">Expected</th>
                    <th className="px-4 py-3 font-medium text-right">Counted</th>
                    <th className="px-4 py-3 font-medium text-right">Variance</th>
                    <th className="px-4 py-3 font-medium">Notes</th>
                    <th className="px-4 py-3 font-medium text-right">Saved by</th>
                    <th className="px-4 py-3 font-medium text-right">Saved at</th>
                  </tr>
                </thead>
                <tbody>
                  {history.map(rec => {
                    const totalExpected = (rec.expected_cash || 0) + (rec.expected_card || 0) + (rec.expected_upi || 0);
                    const totalCounted = (rec.counted_cash || 0) + (rec.counted_card || 0) + (rec.counted_upi || 0);
                    const vt = rec.variance_total;
                    return (
                      <tr key={rec.id} className="border-b border-white/5 hover:bg-white/[0.02] transition-colors">
                        <td className="px-4 py-3 text-slate-200 font-medium whitespace-nowrap">{rec.shift_date}</td>
                        <td className="px-4 py-3 text-slate-300">{rec.cashier_name || <span className="text-slate-600">All</span>}</td>
                        <td className="px-4 py-3 text-slate-300 text-right">{formatCurrency(totalExpected)}</td>
                        <td className="px-4 py-3 text-slate-300 text-right">{formatCurrency(totalCounted)}</td>
                        <td className={`px-4 py-3 text-right font-semibold ${Math.abs(vt) < 0.005 ? 'text-slate-400' : vt > 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                          {vt >= 0 ? '+' : ''}{formatCurrency(vt)}
                        </td>
                        <td className="px-4 py-3 text-slate-400 max-w-[200px] truncate" title={rec.notes || ''}>
                          {rec.notes || <span className="text-slate-700">—</span>}
                        </td>
                        <td className="px-4 py-3 text-slate-400 text-right">{rec.created_by_name}</td>
                        <td className="px-4 py-3 text-slate-500 text-right text-xs whitespace-nowrap">
                          {formatDate(rec.created_at)} {formatTime(rec.created_at)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
};