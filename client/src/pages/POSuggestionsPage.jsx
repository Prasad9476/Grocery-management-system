import { useState, useEffect } from 'react';
import { toast } from 'react-toastify';
import { Layout } from '../components/Layout';
import { Button, Badge } from '../components/FormElements';
import { reportService, whatsappService } from '../services';
import { formatCurrency } from '../utils/helpers';
import api from '../services/api';

export const POSuggestionsPage = () => {
  const [suggestions, setSuggestions] = useState([]);
  const [forecast, setForecast] = useState(null);
  const [productForecast, setProductForecast] = useState(null);
  const [loading, setLoading] = useState(true);
  const [whatsappRecipient, setWhatsappRecipient] = useState('');

  useEffect(() => { load(); }, []);

  const load = async () => {
    setLoading(true);
    try {
      const [poRes, fcRes, pfRes] = await Promise.allSettled([
        reportService.getLowStockPOSuggestions(),
        reportService.getSalesForecast(7, 30),
        reportService.getProductDemandForecast(7, 30)
      ]);
      if (poRes.status === 'fulfilled') setSuggestions(poRes.value.data.data || []);
      if (fcRes.status === 'fulfilled') setForecast(fcRes.value.data.data);
      if (pfRes.status === 'fulfilled') setProductForecast(pfRes.value.data.data);
    } catch {
      toast.error('Failed to load PO suggestions');
    } finally {
      setLoading(false);
    }
  };

  const totalCost = suggestions.reduce((s, g) => s + (g.total_cost || 0), 0);

  const copySuggestions = async () => {
    const text = suggestions.map(g =>
      `[${g.supplier_name || 'No Supplier'}]\n` +
      g.items.map(i =>
        `  ${i.name} — order ${i.suggested_quantity} ${i.unit} (stock: ${i.quantity_in_stock}, threshold: ${i.low_stock_threshold})`
      ).join('\n')
    ).join('\n\n');
    try {
      await navigator.clipboard.writeText(text);
      toast.success('PO suggestions copied to clipboard');
    } catch { toast.error('Could not copy'); }
  };

  const sendToWhatsApp = async () => {
    if (!whatsappRecipient) {
      toast.error('Enter a recipient phone number');
      return;
    }
    const text =
      `🛒 *Purchase Order Suggestions*\n` +
      `Total estimated cost: ${formatCurrency(totalCost)}\n\n` +
      suggestions.map(g =>
        `[${g.supplier_name || 'No Supplier'}]\n` +
        g.items.map(i =>
          `• ${i.name} — order ${i.suggested_quantity} ${i.unit} (stock: ${i.quantity_in_stock})`
        ).join('\n')
      ).join('\n\n');
    try {
      await whatsappService.sendMessage(whatsappRecipient, text);
      toast.success('PO suggestions sent via WhatsApp');
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to send via WhatsApp');
    }
  };

  return (
    <Layout>
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-[0.3em] text-sky-400/70 font-semibold mb-1">Inventory</p>
            <h1 className="text-3xl font-semibold text-white">PO Suggestions</h1>
            <p className="text-slate-400 text-sm mt-1">
              {suggestions.reduce((s, g) => s + g.items.length, 0)} low-stock items across {suggestions.length} supplier{suggestions.length !== 1 ? 's' : ''}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <input
              className="rounded-lg border border-white/10 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-sky-400 focus:outline-none w-40 md:w-48"
              placeholder="WhatsApp number"
              value={whatsappRecipient}
              onChange={(e) => setWhatsappRecipient(e.target.value)}
            />
            {suggestions.length > 0 && (
              <>
                <Button variant="outline" onClick={copySuggestions}>📋 Copy list</Button>
                <Button onClick={sendToWhatsApp} disabled={loading} variant="outline">
                  💬 WhatsApp
                </Button>
              </>
            )}
            <Button onClick={load} disabled={loading}>↻ Refresh</Button>
          </div>
        </div>

        {loading && (
          <div className="flex items-center justify-center h-48 text-slate-400 animate-pulse">Loading suggestions...</div>
        )}

        {!loading && suggestions.length === 0 && (
          <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-6 text-center">
            <p className="text-emerald-300 text-lg font-semibold">All products are well-stocked ✓</p>
            <p className="text-slate-400 text-sm mt-1">No purchase order suggestions at this time.</p>
          </div>
        )}

        {suggestions.map((group, gi) => (
          <div key={gi} className="rounded-2xl border border-white/10 bg-slate-900/80 p-5">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h2 className="text-lg font-semibold text-slate-100">{group.supplier_name || 'No Supplier'}</h2>
                {group.contact_person && <p className="text-xs text-slate-500">Contact: {group.contact_person} {group.phone || ''}</p>}
              </div>
              <div className="text-right">
                <Badge variant="info">{group.items.length} items</Badge>
                <p className="text-sm text-amber-300 font-semibold mt-1">Est. {formatCurrency(group.total_cost)}</p>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-xs uppercase tracking-wider text-slate-500 border-b border-white/5">
                    <th className="py-2 pr-3 text-left font-semibold">Product</th>
                    <th className="py-2 pr-3 text-left font-semibold">Stock</th>
                    <th className="py-2 pr-3 text-left font-semibold">Threshold</th>
                    <th className="py-2 pr-3 text-left font-semibold">Suggested Order</th>
                    <th className="py-2 pr-3 text-right font-semibold">Cost</th>
                  </tr>
                </thead>
                <tbody>
                  {group.items.map((item, ii) => (
                    <tr key={ii} className="border-b border-white/5 last:border-0">
                      <td className="py-2 pr-3">
                        <span className="text-slate-100 font-medium">{item.name}</span>
                        {item.barcode && <span className="text-[10px] text-slate-600 ml-2 font-mono">{item.barcode}</span>}
                      </td>
                      <td className="py-2 pr-3">
                        <Badge variant={item.quantity_in_stock === 0 ? 'danger' : 'warning'}>
                          {item.quantity_in_stock} {item.unit}
                        </Badge>
                      </td>
                      <td className="py-2 pr-3 text-slate-400">{item.low_stock_threshold}</td>
                      <td className="py-2 pr-3 text-amber-300 font-semibold">{item.suggested_quantity} {item.unit}</td>
                      <td className="py-2 pr-3 text-right text-emerald-300">{formatCurrency(item.suggested_cost)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t border-white/10">
                    <td colSpan={4} className="py-2 text-right font-semibold text-slate-300">Total estimated cost</td>
                    <td className="py-2 text-right text-emerald-300 font-bold">{formatCurrency(group.total_cost)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        ))}

        {/* Grand total */}
        {suggestions.length > 0 && (
          <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 flex items-center justify-between">
            <p className="text-amber-300 font-semibold">Total across all suppliers</p>
            <p className="text-amber-200 text-xl font-bold">{formatCurrency(totalCost)}</p>
          </div>
        )}

        {/* Sales forecast */}
        {forecast && forecast.forecast?.length > 0 && (
          <div className="rounded-2xl border border-white/10 bg-slate-900/80 p-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-lg font-semibold text-slate-100">Sales Forecast — Next 7 Days</h2>
                <p className="text-xs text-slate-500">Method: Weighted Moving Average · Confidence: {forecast.confidence} · Based on {forecast.based_on_days} days</p>
              </div>
              <Badge variant={forecast.confidence === 'high' ? 'success' : forecast.confidence === 'medium' ? 'warning' : 'danger'}>
                {forecast.confidence} confidence
              </Badge>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-xs uppercase tracking-wider text-slate-500 border-b border-white/5">
                    <th className="py-2 text-left font-semibold">Date</th>
                    <th className="py-2 text-right font-semibold">Predicted Revenue</th>
                  </tr>
                </thead>
                <tbody>
                  {forecast.forecast.map((f, i) => (
                    <tr key={i} className="border-b border-white/5 last:border-0">
                      <td className="py-2 text-slate-300">{f.date}</td>
                      <td className="py-2 text-right text-emerald-300 font-semibold">{formatCurrency(f.predicted_revenue)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t border-white/10">
                    <td className="py-2 font-semibold text-slate-300">Total (7 days)</td>
                    <td className="py-2 text-right text-emerald-300 font-bold">{formatCurrency(forecast.total_forecast)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
            <p className="text-xs text-slate-400 mt-3">{forecast.explanation}</p>
            <p className="text-xs text-slate-500 mt-1">Trend: {forecast.trend} · Peak day: {forecast.peak_day}</p>
          </div>
        )}

        {/* Product demand forecast */}
        {productForecast && productForecast.products?.length > 0 && (
          <div className="rounded-2xl border border-white/10 bg-slate-900/80 p-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-lg font-semibold text-slate-100">Demand Forecast — Next 7 Days</h2>
                <p className="text-xs text-slate-500">
                  Predicted units demanded from historical sales velocity · Est. reorder cost {formatCurrency(productForecast.total_cost)}
                </p>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-xs uppercase tracking-wider text-slate-500 border-b border-white/5">
                    <th className="py-2 text-left font-semibold">Product</th>
                    <th className="py-2 text-center font-semibold">Stock</th>
                    <th className="py-2 text-center font-semibold">Avg/day</th>
                    <th className="py-2 text-center font-semibold">Predicted demand</th>
                    <th className="py-2 text-center font-semibold">Suggested reorder</th>
                    <th className="py-2 text-right font-semibold">Est. cost</th>
                    <th className="py-2 text-left font-semibold">Supplier</th>
                  </tr>
                </thead>
                <tbody>
                  {productForecast.products.map((p, i) => (
                    <tr key={i} className="border-b border-white/5 last:border-0">
                      <td className="py-2 text-slate-300 font-medium">{p.name}</td>
                      <td className="py-2 text-center text-slate-400">{p.quantity_in_stock}</td>
                      <td className="py-2 text-center text-slate-400">{p.avg_daily_demand}</td>
                      <td className="py-2 text-center text-amber-300 font-semibold">{p.predicted_demand}</td>
                      <td className="py-2 text-center text-emerald-300 font-semibold">{p.suggested_reorder}</td>
                      <td className="py-2 text-right text-emerald-300">{formatCurrency(p.suggested_cost)}</td>
                      <td className="py-2 text-slate-400 text-xs">{p.supplier_name || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
};
