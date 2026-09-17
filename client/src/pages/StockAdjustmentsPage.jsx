import { useState, useEffect } from 'react';
import { toast } from 'react-toastify';
import { Layout } from '../components/Layout';
import { DataTable } from '../components/DataTable';
import { Button, FormSelect, FormInput } from '../components/FormElements';
import { stockAdjustmentService } from '../services';
import { formatDate } from '../utils/helpers';

const REASON_LABELS = {
  purchase: { label: 'Purchase', color: 'text-emerald-300 bg-emerald-500/10' },
  sale: { label: 'Sale', color: 'text-sky-300 bg-sky-500/10' },
  sale_return: { label: 'Return', color: 'text-amber-300 bg-amber-500/10' },
  manual_adjustment: { label: 'Manual', color: 'text-slate-300 bg-slate-500/10' },
  damage: { label: 'Damage', color: 'text-rose-300 bg-rose-500/10' },
  count: { label: 'Count', color: 'text-violet-300 bg-violet-500/10' },
  other: { label: 'Other', color: 'text-slate-300 bg-slate-500/10' }
};

export const StockAdjustmentsPage = () => {
  const [adjustments, setAdjustments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [reason, setReason] = useState('');
  const [startDate, setStartDate] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const filters = { limit: 200 };
      if (reason) filters.reason = reason;
      if (startDate) filters.startDate = startDate;
      const res = await stockAdjustmentService.getAll(filters);
      setAdjustments(res.data.data);
    } catch {
      toast.error('Failed to load stock adjustments');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const reasonBadge = (r) => {
    const cfg = REASON_LABELS[r] || REASON_LABELS.other;
    return <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${cfg.color}`}>{cfg.label}</span>;
  };

  const columns = [
    { key: 'created_at', label: 'Date', render: (v) => <span className="text-slate-400 text-sm">{formatDate(v)}</span> },
    { key: 'product_name', label: 'Product', render: (v) => <span className="text-slate-100 font-medium">{v || '—'}</span> },
    { key: 'reason', label: 'Reason', render: (v) => reasonBadge(v) },
    {
      key: 'quantity_change', label: 'Change',
      render: (v) => v > 0
        ? <span className="text-emerald-300 font-semibold">+{v}</span>
        : <span className="text-rose-300 font-semibold">{v}</span>
    },
    { key: 'previous_quantity', label: 'Before', render: (v) => <span className="text-slate-400 text-sm">{v}</span> },
    { key: 'new_quantity', label: 'After', render: (v) => <span className="text-slate-100 font-semibold">{v}</span> },
    { key: 'reference_id', label: 'Reference', render: (v) => v ? <span className="text-sky-300 font-mono text-xs">{v.slice(0, 12)}…</span> : <span className="text-slate-600">—</span> },
    { key: 'adjusted_by_name', label: 'By', render: (v) => <span className="text-slate-400 text-sm">{v || '—'}</span> },
    { key: 'notes', label: 'Notes', render: (v) => <span className="text-slate-400 text-xs">{v || '—'}</span> }
  ];

  return (
    <Layout>
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-[0.3em] text-sky-400/70 font-semibold mb-1">Inventory</p>
            <h1 className="text-3xl font-semibold text-white">Stock Adjustment Log</h1>
            <p className="text-slate-400 text-sm mt-1">Audit trail of every stock change (purchases, sales, returns, manual)</p>
          </div>
        </div>

        <div className="flex gap-3 items-end flex-wrap">
          <div>
            <FormSelect id="adj-reason" label="Reason" value={reason} onChange={e => setReason(e.target.value)}>
              <option value="">All reasons</option>
              <option value="purchase">Purchase</option>
              <option value="sale">Sale</option>
              <option value="sale_return">Return</option>
              <option value="manual_adjustment">Manual</option>
              <option value="damage">Damage</option>
              <option value="count">Count</option>
              <option value="other">Other</option>
            </FormSelect>
          </div>
          <div>
            <FormInput id="adj-start-date" label="From" type="date" value={startDate} onChange={e => setStartDate(e.target.value)} />
          </div>
          <Button variant="outline" onClick={load}>Apply Filter</Button>
          {(reason || startDate) && (
            <Button variant="ghost" onClick={() => { setReason(''); setStartDate(''); setTimeout(load, 0); }}>Clear</Button>
          )}
        </div>

        <DataTable columns={columns} data={adjustments} loading={loading} emptyHint="Stock changes from purchases, sales, and returns appear here." />
      </div>
    </Layout>
  );
};
