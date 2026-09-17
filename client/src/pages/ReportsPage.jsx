import { useState, useEffect } from 'react';
import { toast } from 'react-toastify';
import {
  AreaChart, Area, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend
} from 'recharts';
import { Layout } from '../components/Layout';
import { Button, Badge } from '../components/FormElements';
import { reportService } from '../services';
import { formatCurrency, formatDate, formatTime } from '../utils/helpers';
import { exportCSV, exportPDF } from '../utils/export';

const COLORS = ['#38bdf8', '#34d399', '#fb923c', '#a78bfa', '#f472b6', '#facc15'];

const StatCard = ({ title, value, sub, icon, accent = 'sky' }) => {
  const accents = {
    sky:     'bg-sky-500/15 text-sky-300 border-sky-500/20',
    emerald: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/20',
    amber:   'bg-amber-500/15 text-amber-300 border-amber-500/20',
    rose:    'bg-rose-500/15 text-rose-300 border-rose-500/20',
  };
  return (
    <div className="rounded-[24px] border border-white/10 bg-slate-900/80 p-5 shadow-xl">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-slate-500 font-semibold">{title}</p>
          <p className="mt-2 text-2xl font-semibold text-white">{value}</p>
          {sub && <p className="text-xs text-slate-500 mt-1">{sub}</p>}
        </div>
        <div className={`flex h-11 w-11 items-center justify-center rounded-2xl border text-xl ${accents[accent]}`}>
          {icon}
        </div>
      </div>
    </div>
  );
};

const CustomTooltip = ({ active, payload, label, currency }) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-2xl border border-white/10 bg-slate-900/95 backdrop-blur px-4 py-3 text-sm shadow-xl">
      <p className="text-slate-400 mb-1">{label}</p>
      {payload.map((p, i) => (
        <p key={i} style={{ color: p.color || '#38bdf8' }} className="font-semibold">
          {p.name}: {currency ? formatCurrency(p.value) : p.value}
        </p>
      ))}
    </div>
  );
};

export const ReportsPage = () => {
  const [summary, setSummary] = useState(null);
  const [dailySales, setDailySales] = useState([]);
  const [categoryData, setCategoryData] = useState([]);
  const [lowStock, setLowStock] = useState([]);
  const [topProducts, setTopProducts] = useState([]);
  const [expiryLogs, setExpiryLogs] = useState([]);
  const [forecast, setForecast] = useState(null);
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState(30);

  useEffect(() => { loadAll(); }, [period]);

  const loadAll = async () => {
    setLoading(true);
    try {
      const today = new Date().toISOString().split('T')[0];
      const from = new Date(Date.now() - period * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

      const [sumRes, dailyRes, catRes, stockRes, topRes, expiryRes, fcRes] = await Promise.all([
        reportService.getDashboardSummary(from, today),
        reportService.getDailySalesReport(period),
        reportService.getCategorySalesReport(from, today),
        reportService.getLowStockReport(),
        reportService.getStockValueReport(),
        reportService.getExpiryCheckLogs(10),
        reportService.getSalesForecast(14)
      ]);

      setSummary(sumRes.data.data);
      setDailySales((dailyRes.data.data?.report || []).map(d => ({
        date: d.date?.slice(5) || d.sale_date?.slice(5),
        revenue: d.total || d.revenue || 0,
        transactions: d.count || d.transactions || 0
      })));
      setCategoryData((catRes.data.data?.report || []).map(c => ({
        name: c.category_name || c.category || 'Uncategorised',
        value: c.total_sales || 0
      })));
      setLowStock(stockRes.data.data?.lowStockProducts || []);
      setTopProducts((topRes.data.data?.products || []).slice(0, 10));
      setExpiryLogs(expiryRes.data.data || []);
      if (fcRes.status === 'fulfilled') setForecast(fcRes.value.data.data);
      else setForecast(null);
    } catch (err) {
      toast.error('Failed to load reports');
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <Layout>
        <div className="flex items-center justify-center h-64 text-slate-400 animate-pulse">Loading reports...</div>
      </Layout>
    );
  }

  const s = summary;

  const exportReports = () => {
    if (categoryData.length === 0 && dailySales.length === 0) { toast.info('Nothing to export yet'); return; }
    const periodLabel = `Last ${period} days`;

    const catCols = ['Category', 'Revenue'];
    const catRows = categoryData.map(c => [c.name, c.value.toFixed(2)]);
    const dayCols = ['Date (MM-DD)', 'Revenue', 'Transactions'];
    const dayRows = dailySales.map(d => [d.date, d.revenue.toFixed(2), d.transactions]);
    const stockCols = ['Product', 'Category', 'In Stock', 'Minimum'];
    const stockRows = lowStock.map(p => [p.name, p.category_name || '—', `${p.quantity_in_stock} ${p.unit}`, p.low_stock_threshold]);

    exportCSV(`category-sales-${period}d`, catCols, catRows);
    exportCSV(`daily-sales-${period}d`, dayCols, dayRows);
    if (stockRows.length) exportCSV(`low-stock-${period}d`, stockCols, stockRows);
    exportPDF(`reports-${period}d`, `Grocery Reports (${periodLabel})`, catCols, catRows,
      `Category sales · ${periodLabel}`);
  };

  return (
    <Layout>
      <div className="max-w-7xl mx-auto space-y-8">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div>
            <p className="text-xs uppercase tracking-[0.3em] text-sky-400/70 font-semibold mb-1">Analytics</p>
            <h1 className="text-3xl font-semibold text-white">Reports</h1>
          </div>
          <div className="flex gap-2">
            {[7, 30, 90].map(d => (
              <button key={d}
                onClick={() => setPeriod(d)}
                className={`rounded-2xl px-4 py-2 text-sm font-semibold transition-all ${
                  period === d
                    ? 'bg-sky-500 text-slate-950'
                    : 'border border-slate-700 text-slate-400 hover:text-white'
                }`}>
                {d}d
              </button>
            ))}
            <Button variant="outline" onClick={exportReports} disabled={categoryData.length === 0 && dailySales.length === 0}>
              ⬇ Export
            </Button>
          </div>
        </div>

        {/* KPI cards */}
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
          <StatCard icon="💰" title="Revenue" value={formatCurrency(s?.sales?.total || 0)} sub={`${s?.sales?.transactions || 0} transactions`} accent="emerald" />
          <StatCard icon="📦" title="Stock Value" value={formatCurrency(s?.inventory?.totalValue || 0)} sub={`${s?.inventory?.totalProducts || 0} products`} accent="sky" />
          <StatCard icon="⚠️" title="Low Stock" value={s?.alerts?.lowStock || 0} sub="items below threshold" accent="amber" />
          <StatCard icon="🚨" title="Expiring Soon" value={s?.alerts?.expiringSoon || 0} sub="within 30 days" accent="rose" />
        </div>

        {/* Daily Sales Chart */}
        {dailySales.length > 0 && (
          <div className="rounded-[28px] border border-white/10 bg-slate-900/80 p-6">
            <h2 className="text-lg font-semibold text-slate-100 mb-6">Daily Revenue</h2>
            <ResponsiveContainer width="100%" height={240}>
              <AreaChart data={dailySales}>
                <defs>
                  <linearGradient id="rev-grad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#38bdf8" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#38bdf8" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                <XAxis dataKey="date" tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={v => `₹${(v/1000).toFixed(0)}k`} />
                <Tooltip content={<CustomTooltip currency />} />
                <Area type="monotone" dataKey="revenue" name="Revenue" stroke="#38bdf8" fill="url(#rev-grad)" strokeWidth={2} dot={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}

        {/* Sales Forecast */}
        {forecast?.forecast?.length > 0 && (
          <div className="rounded-[28px] border border-violet-500/20 bg-slate-900/80 p-6">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h2 className="text-lg font-semibold text-slate-100">Sales Forecast</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Weighted moving average · {forecast.based_on_days} days history · {forecast.forecast.length}-day outlook
                </p>
              </div>
              <Badge variant={forecast.confidence === 'high' ? 'success' : forecast.confidence === 'medium' ? 'warning' : 'danger'}>
                {forecast.confidence} confidence
              </Badge>
            </div>
            <ResponsiveContainer width="100%" height={200}>
              <AreaChart data={forecast.forecast}>
                <defs>
                  <linearGradient id="fc-grad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#a78bfa" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#a78bfa" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                <XAxis dataKey="date" tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={v => `₹${(v/1000).toFixed(0)}k`} />
                <Tooltip content={<CustomTooltip currency />} />
                <Area type="monotone" dataKey="predicted_revenue" name="Predicted Revenue" stroke="#a78bfa" fill="url(#fc-grad)" strokeWidth={2} strokeDasharray="5 3" dot={false} />
              </AreaChart>
            </ResponsiveContainer>
            <p className="text-xs text-slate-500 mt-3 text-right font-medium">
              Total forecast: <span className="text-violet-300 font-semibold">{formatCurrency(forecast.total_forecast || 0)}</span>
            </p>
          </div>
        )}

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          {/* Category breakdown */}
          {categoryData.length > 0 && (
            <div className="rounded-[28px] border border-white/10 bg-slate-900/80 p-6">
              <h2 className="text-lg font-semibold text-slate-100 mb-6">Sales by Category</h2>
              <ResponsiveContainer width="100%" height={220}>
                <PieChart>
                  <Pie data={categoryData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={80} label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`} labelLine={false}>
                    {categoryData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                  </Pie>
                  <Tooltip content={<CustomTooltip currency />} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}

          {/* Low stock list */}
          {lowStock.length > 0 && (
            <div className="rounded-[28px] border border-white/10 bg-slate-900/80 p-6">
              <h2 className="text-lg font-semibold text-slate-100 mb-4">Low Stock Alert</h2>
              <div className="space-y-2 max-h-[220px] overflow-y-auto scrollbar-thin pr-1">
                {lowStock.map((p, i) => (
                  <div key={i} className="flex items-center justify-between py-2 border-b border-white/5">
                    <div>
                      <p className="text-sm font-medium text-slate-100">{p.name}</p>
                      <p className="text-xs text-slate-500">{p.category_name || 'No category'}</p>
                    </div>
                    <div className="text-right">
                      <Badge variant={p.quantity_in_stock === 0 ? 'danger' : 'warning'}>
                        {p.quantity_in_stock} {p.unit}
                      </Badge>
                      <p className="text-xs text-slate-600 mt-0.5">min {p.low_stock_threshold}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Transaction count chart */}
        {dailySales.length > 0 && (
          <div className="rounded-[28px] border border-white/10 bg-slate-900/80 p-6">
            <h2 className="text-lg font-semibold text-slate-100 mb-6">Daily Transactions</h2>
            <ResponsiveContainer width="100%" height={180}>
              <BarChart data={dailySales}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                <XAxis dataKey="date" tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} allowDecimals={false} />
                <Tooltip content={<CustomTooltip />} />
                <Bar dataKey="transactions" name="Transactions" fill="#34d399" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}

        {/* Expiry job activity */}
        {expiryLogs.length > 0 && (
          <div className="rounded-[28px] border border-white/10 bg-slate-900/80 p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-lg font-semibold text-slate-100">Expiry Check Activity</h2>
                <p className="text-xs text-slate-500 mt-0.5">Automatic background scans for expired & expiring stock</p>
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                Job active
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="text-xs uppercase tracking-wider text-slate-500 border-b border-white/5">
                    <th className="py-2 pr-4 font-semibold">Run Time</th>
                    <th className="py-2 pr-4 font-semibold">Store</th>
                    <th className="py-2 pr-4 font-semibold">Expired</th>
                    <th className="py-2 pr-4 font-semibold">Expiring (30d)</th>
                  </tr>
                </thead>
                <tbody>
                  {expiryLogs.map((log, i) => (
                    <tr key={i} className="border-b border-white/5 last:border-0">
                      <td className="py-2 pr-4 text-slate-300">{formatDate(log.fired_at)} {formatTime(log.fired_at)}</td>
                      <td className="py-2 pr-4 text-slate-400">{log.store_id ? `Store ${log.store_id}` : 'All stores'}</td>
                      <td className="py-2 pr-4">
                        <Badge variant={(log.expired_count || 0) > 0 ? 'danger' : 'success'}>
                          {log.expired_count || 0}
                        </Badge>
                      </td>
                      <td className="py-2 pr-4">
                        <Badge variant={(log.expiring_count || 0) > 0 ? 'warning' : 'success'}>
                          {log.expiring_count || 0}
                        </Badge>
                      </td>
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
