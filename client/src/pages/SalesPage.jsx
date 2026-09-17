import { useState, useEffect, useRef } from 'react';
import { toast } from 'react-toastify';
import { Layout } from '../components/Layout';
import { DataTable } from '../components/DataTable';
import { Modal } from '../components/Modal';
import { Button, Badge, FormTextarea } from '../components/FormElements';
import { saleService, refundService, generateIdempotencyKey } from '../services';
import { formatCurrency, formatDate } from '../utils/helpers';
import { exportCSV, exportPDF } from '../utils/export';

export const SalesPage = () => {
  const [sales, setSales] = useState([]);
  const [loading, setLoading] = useState(true);
  const [detailSale, setDetailSale] = useState(null);

  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const [refundSale, setRefundSale] = useState(null);
  const [refundItems, setRefundItems] = useState([]);
  const [refundReason, setRefundReason] = useState('');
  const [refundQuantities, setRefundQuantities] = useState({});
  const [refundLoading, setRefundLoading] = useState(false);
  const [refundRecords, setRefundRecords] = useState([]);
  // One stable key per refund intent; reused if the user hits Submit again after
  // a transient failure, cleared only when the refund actually commits.
  const refundKeyRef = useRef(null);

  useEffect(() => { load(); }, []);

  const load = async () => {
    setLoading(true);
    try {
      const filters = {};
      if (startDate) filters.startDate = startDate;
      if (endDate) filters.endDate = endDate;
      const res = await saleService.getSales({ ...filters, limit: 200 });
      setSales(res.data.data);
    } catch {
      toast.error('Failed to load sales');
    } finally {
      setLoading(false);
    }
  };

  const openDetail = async (sale) => {
    try {
      const res = await saleService.getSale(sale.id);
      const refundRes = await refundService.getRefundsBySale(sale.id).catch(() => ({ data: { data: [] } }));
      setDetailSale(res.data.data);
      setRefundRecords(refundRes.data.data || []);
    } catch {
      toast.error('Failed to load sale details');
    }
  };

  const openRefund = async (sale) => {
    try {
      const res = await refundService.getSaleRefundableItems(sale.id);
      const refundableItems = res.data.data.items || [];
      if (refundableItems.every(i => i.refundable_quantity <= 0)) {
        toast.info('This sale has already been fully refunded');
        return;
      }
      setRefundSale(res.data.data.sale);
      const items = res.data.data.items;
      setRefundItems(items.filter(i => i.refundable_quantity > 0));
      setRefundQuantities({});
      setRefundReason('');
      // Fresh intent — assign a new idempotency key for this refund session.
      refundKeyRef.current = generateIdempotencyKey('refund');
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to load refund options');
    }
  };

  const setRefundQty = (saleItemId, max) => (e) => {
    const val = parseInt(e.target.value) || 0;
    setRefundQuantities(prev => ({
      ...prev,
      [saleItemId]: Math.max(0, Math.min(val, max))
    }));
  };

  const selectedRefundTotal = refundItems.reduce((sum, item) => {
    const qty = refundQuantities[item.id] || 0;
    return sum + qty * item.unit_price;
  }, 0);

  const handleSubmitRefund = async () => {
    const selected = refundItems
      .filter(item => (refundQuantities[item.id] || 0) > 0)
      .map(item => ({ saleItemId: item.id, quantity: refundQuantities[item.id] }));

    if (selected.length === 0) {
      toast.error('Select at least one item quantity');
      return;
    }

    setRefundLoading(true);
    try {
      await refundService.createRefund({
        saleId: refundSale.id,
        items: selected,
        reason: refundReason || null
      }, refundKeyRef.current);
      // Key consumed — clear so any re-open of the dialog gets a fresh one.
      refundKeyRef.current = null;
      toast.success('Refund processed successfully');
      setRefundSale(null);
      load();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Refund failed');
    } finally {
      setRefundLoading(false);
    }
  };

  const totalRevenue = sales.reduce((sum, s) => sum + (s.total_amount || 0), 0);

  const exportRows = () => sales.map(s => [
    s.invoice_number, s.sale_date, s.created_by_name || '—',
    s.subtotal.toFixed(2), s.tax_amount.toFixed(2), s.discount_amount.toFixed(2),
    s.total_amount.toFixed(2), s.payment_method || 'cash',
    (s.payments || []).map(p => `${p.method} ${p.amount.toFixed(2)}`).join(' + ')
  ]);
  const exportColumns = ['Invoice #', 'Date', 'Cashier', 'Subtotal', 'Tax', 'Discount', 'Total', 'Primary Method', 'Payments'];
  const exportSales = () => {
    if (sales.length === 0) { toast.info('Nothing to export yet'); return; }
    const windowDesc = [startDate, endDate].filter(Boolean).join(' to ') || 'all time';
    exportCSV('sales-history', exportColumns, exportRows());
    exportPDF('sales-history', 'Sales History', exportColumns, exportRows(), `Period: ${windowDesc} · ${sales.length} transactions · Total ${formatCurrency(totalRevenue)}`);
  };

  const paymentBadge = (method) => {
    const map = { cash: 'success', card: 'info', upi: 'warning' };
    return <Badge variant={map[method] || 'default'}>{method || 'cash'}</Badge>;
  };

  const columns = [
    { key: 'invoice_number', label: 'Invoice #', render: (v) => <span className="font-mono text-sky-300 text-sm">{v}</span> },
    { key: 'total_amount', label: 'Total', render: (v) => <span className="font-semibold text-emerald-300">{formatCurrency(v)}</span> },
    { key: 'subtotal', label: 'Subtotal', render: (v) => <span className="text-slate-400 text-sm">{formatCurrency(v)}</span> },
    { key: 'payment_method', label: 'Payment', render: (v) => paymentBadge(v) },
    { key: 'sale_date', label: 'Date', render: (v) => <span className="text-slate-400 text-sm">{formatDate(v)}</span> },
    { key: 'created_by_name', label: 'Cashier', render: (v) => <span className="text-slate-400 text-sm">{v || '—'}</span> },
    {
      key: 'actions', label: '',
      render: (_, row) => (
        <div className="flex gap-2 justify-end">
          <Button size="sm" variant="outline" onClick={(e) => { e.stopPropagation(); openDetail(row); }}>View</Button>
          <Button size="sm" variant="success" onClick={(e) => { e.stopPropagation(); openRefund(row); }}>Refund</Button>
        </div>
      )
    }
  ];

  return (
    <Layout>
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-[0.3em] text-sky-400/70 font-semibold mb-1">Transactions</p>
            <h1 className="text-3xl font-semibold text-white">Sales History</h1>
            <p className="text-slate-400 text-sm mt-1">
              {sales.length} transactions · Revenue: <span className="text-emerald-400 font-semibold">{formatCurrency(totalRevenue)}</span>
            </p>
          </div>
        </div>

        {/* Date filter */}
        <div className="flex gap-3 items-end flex-wrap">
          <div>
            <label htmlFor="sale-filter-from" className="block text-xs text-slate-400 mb-1">From</label>
            <input id="sale-filter-from" type="date" value={startDate} onChange={e => setStartDate(e.target.value)}
              className="rounded-2xl border border-slate-700 bg-slate-900/80 px-4 py-2.5 text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500 text-sm" />
          </div>
          <div>
            <label htmlFor="sale-filter-to" className="block text-xs text-slate-400 mb-1">To</label>
            <input id="sale-filter-to" type="date" value={endDate} onChange={e => setEndDate(e.target.value)}
              className="rounded-2xl border border-slate-700 bg-slate-900/80 px-4 py-2.5 text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500 text-sm" />
          </div>
          <Button variant="outline" onClick={load}>Apply Filter</Button>
          {(startDate || endDate) && (
            <Button variant="ghost" onClick={() => { setStartDate(''); setEndDate(''); setTimeout(load, 0); }}>Clear</Button>
          )}
          <div className="ml-auto flex gap-2">
            <Button variant="outline" onClick={exportSales} disabled={sales.length === 0}>⬇ Export CSV/PDF</Button>
          </div>
        </div>

        <DataTable columns={columns} data={sales} loading={loading} onRowClick={openDetail} emptyHint="No sales yet — process a sale from the Point of Sale page." />
      </div>

      {/* Detail Modal */}
      {detailSale && (
        <Modal
          title={`Invoice: ${detailSale.invoice_number}`}
          open={!!detailSale}
          onClose={() => setDetailSale(null)}
          onSubmit={() => { window.print(); }}
          submitLabel="🖨️ Print Receipt"
          size="lg"
        >
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div><p className="text-slate-500">Date</p><p className="text-slate-100 font-semibold">{formatDate(detailSale.sale_date)}</p></div>
              <div><p className="text-slate-500">Cashier</p><p className="text-slate-100 font-semibold">{detailSale.created_by_name}</p></div>
              <div><p className="text-slate-500">Payment</p><p className="text-slate-100 font-semibold capitalize">{detailSale.payment_method || 'cash'}</p></div>
              <div><p className="text-slate-500">Invoice #</p><p className="text-sky-300 font-mono text-xs">{detailSale.invoice_number}</p></div>
            </div>

            {refundRecords.length > 0 && (
              <>
                <hr className="border-white/10" />
                <div>
                  <p className="text-sm font-semibold text-slate-200 mb-2">Refunds on this sale</p>
                  <div className="space-y-2">
                    {refundRecords.map(r => (
                      <div key={r.id} className="flex justify-between items-center rounded-2xl bg-amber-500/5 border border-amber-500/20 px-3 py-2 text-sm">
                        <div>
                          <span className="text-amber-300 font-mono text-xs block">{r.refund_number}</span>
                          <span className="text-slate-500 text-xs">{formatDate(r.created_at)} · {r.processed_by_name || '—'}</span>
                        </div>
                        <span className="text-amber-300 font-semibold">-{formatCurrency(r.refund_amount)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}

            <hr className="border-white/10" />
            <div className="space-y-2">
              {(detailSale.items || []).map((item, i) => (
                <div key={i} className="flex justify-between items-center py-2 border-b border-white/5">
                  <div>
                    <p className="text-slate-100 font-medium">{item.product_name}</p>
                    <p className="text-slate-500 text-xs">{item.quantity} × {formatCurrency(item.unit_price)}</p>
                  </div>
                  <p className="text-emerald-300 font-semibold">{formatCurrency(item.total_price)}</p>
                </div>
              ))}
            </div>
            <hr className="border-white/10" />
            <div className="space-y-1 text-sm">
              <div className="flex justify-between"><span className="text-slate-400">Subtotal</span><span>{formatCurrency(detailSale.subtotal)}</span></div>
              <div className="flex justify-between"><span className="text-slate-400">Tax</span><span>{formatCurrency(detailSale.tax_amount)}</span></div>
              <div className="flex justify-between"><span className="text-slate-400">Discount</span><span>-{formatCurrency(detailSale.discount_amount)}</span></div>
              <div className="flex justify-between text-base font-semibold pt-2 border-t border-white/10">
                <span className="text-slate-100">Total</span>
                <span className="text-emerald-300">{formatCurrency(detailSale.total_amount)}</span>
              </div>
            </div>
          </div>
        </Modal>
      )}

      {/* Refund Modal */}
      {refundSale && (
        <Modal
          title={`Refund — ${refundSale.invoice_number}`}
          open={!!refundSale}
          onClose={() => setRefundSale(null)}
          onSubmit={handleSubmitRefund}
          submitLabel={refundLoading ? 'Processing...' : `Refund ${formatCurrency(selectedRefundTotal)}`}
          size="lg"
        >
          <div className="space-y-4">
            {refundItems.length === 0 ? (
              <p className="text-slate-400 text-sm">No items available to refund on this sale.</p>
            ) : (
              <>
                <p className="text-sm text-slate-400">Select how many of each item to return. Only the remaining returned quantity per item is shown.</p>
                <div className="space-y-2">
                  {refundItems.map(item => (
                    <div key={item.id} className="flex items-center gap-3 py-2 border-b border-white/5">
                      <div className="flex-1 min-w-0">
                        <p className="text-slate-100 font-medium text-sm truncate">{item.product_name}</p>
                        <p className="text-slate-500 text-xs">{formatCurrency(item.unit_price)} × {item.refundable_quantity} available</p>
                      </div>
                      <input
                        type="number"
                        min="0"
                        max={item.refundable_quantity}
                        value={refundQuantities[item.id] || ''}
                        onChange={setRefundQty(item.id, item.refundable_quantity)}
                        placeholder="0"
                        className="w-20 rounded-2xl border border-slate-700 bg-slate-900/80 px-3 py-2 text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
                      />
                      <p className="text-emerald-300 text-sm font-semibold w-24 text-right">
                        {formatCurrency((refundQuantities[item.id] || 0) * item.unit_price)}
                      </p>
                    </div>
                  ))}
                </div>
                <FormTextarea
                  label="Reason (optional)"
                  value={refundReason}
                  onChange={e => setRefundReason(e.target.value)}
                  placeholder="e.g. Wrong item, damaged, customer return..."
                />
              </>
            )}
          </div>
        </Modal>
      )}
    </Layout>
  );
};
