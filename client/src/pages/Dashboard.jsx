import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth, formatCurrency } from '../utils/helpers';
import { reportService, productService } from '../services';
import { Layout } from '../components/Layout';
import { Badge } from '../components/FormElements';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer
} from 'recharts';

const StatCard = ({ title, value, icon, accent, linkTo, sub }) => {
  const accents = {
    emerald: { card: 'border-emerald-500/20', icon: 'bg-emerald-500/15 text-emerald-300' },
    sky:     { card: 'border-sky-500/20',     icon: 'bg-sky-500/15 text-sky-300' },
    amber:   { card: 'border-amber-500/20',   icon: 'bg-amber-500/15 text-amber-300' },
    rose:    { card: 'border-rose-500/20',    icon: 'bg-rose-500/15 text-rose-300' },
  };
  const a = accents[accent] || accents.sky;
  const inner = (
    <div className={`rounded-[24px] border ${a.card} bg-slate-900/80 p-5 shadow-xl hover:border-opacity-60 transition-all duration-200 h-full`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-slate-500 font-semibold">{title}</p>
          <p className="mt-2 text-2xl font-semibold text-white">{value}</p>
          {sub && <p className="text-xs text-slate-500 mt-1">{sub}</p>}
        </div>
        <div className={`flex h-11 w-11 items-center justify-center rounded-2xl text-xl ${a.icon}`}>{icon}</div>
      </div>
    </div>
  );
  return linkTo ? <Link to={linkTo} className="block">{inner}</Link> : inner;
};

export const Dashboard = () => {
  const { user } = useAuth();
  const [summary, setSummary] = useState(null);
  const [dailySales, setDailySales] = useState([]);
  const [lowStockItems, setLowStockItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  useEffect(() => { loadAll(); }, []);

  const loadAll = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const today = new Date().toISOString().split('T')[0];
      const from = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
      const [sumRes, dailyRes, lowRes] = await Promise.allSettled([
        reportService.getDashboardSummary(from, today),
        reportService.getDailySalesReport(14),
        productService.getLowStockProducts(5)
      ]);
      if (sumRes.status === 'fulfilled') {
        setSummary(sumRes.value.data.data);
      } else {
        console.error('Dashboard summary load error:', sumRes.reason);
        setLoadError('Could not load the dashboard summary. Showing the last successful data where available.');
      }
      if (dailyRes.status === 'fulfilled') {
        setDailySales((dailyRes.value.data.data?.report || []).map(d => ({
          date: (d.date || d.sale_date || '').slice(5),
          revenue: d.total || d.revenue || 0
        })));
      }
      if (lowRes.status === 'fulfilled') {
        setLowStockItems(lowRes.value.data.data || []);
      }
    } catch (err) {
      console.error('Dashboard load error:', err);
      setLoadError('Could not load the dashboard. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const s = summary;
  const now = new Date();
  const greeting = now.getHours() < 12 ? 'Good morning' : now.getHours() < 18 ? 'Good afternoon' : 'Good evening';

  if (loading) {
    return (
      <Layout>
        <div className="flex items-center justify-center h-64 text-slate-400 animate-pulse">Loading dashboard...</div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="max-w-7xl mx-auto space-y-8">
        {/* Load error banner */}
        {loadError && (
          <div role="alert" className="rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200 flex items-center justify-between gap-4">
            <span>⚠️ {loadError}</span>
            <button onClick={loadAll} className="shrink-0 font-semibold text-rose-200 underline underline-offset-2 hover:text-white">
              Retry
            </button>
          </div>
        )}

        {/* Welcome header */}
        <div className="rounded-[32px] border border-white/10 bg-slate-900/80 p-7 shadow-glow backdrop-blur-xl">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <p className="text-sm uppercase tracking-[0.32em] text-sky-300/75">{greeting}</p>
              <h1 className="mt-2 text-4xl font-semibold text-white">{user?.username} 👋</h1>
              <p className="mt-2 text-slate-400 max-w-xl">
                Here's a 30-day overview of sales, inventory, and alerts.
              </p>
            </div>
            <Link to="/pos"
              className="inline-flex items-center gap-2 rounded-2xl bg-sky-500 px-6 py-3 text-sm font-semibold text-slate-950 shadow-lg shadow-sky-500/20 hover:bg-sky-400 transition-colors">
              🛒 Open POS
            </Link>
          </div>
        </div>

        {/* KPI cards */}
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
          <StatCard icon="💰" title="Revenue" accent="emerald"
            value={formatCurrency(s?.sales?.total || 0)}
            sub={`${s?.sales?.transactions || 0} transactions`}
            linkTo="/sales" />
          <StatCard icon="📦" title="Stock Value" accent="sky"
            value={formatCurrency(s?.inventory?.totalValue || 0)}
            sub={`${s?.inventory?.totalProducts || 0} products`}
            linkTo="/products" />
          <StatCard icon="⚠️" title="Low Stock" accent="amber"
            value={s?.alerts?.lowStock || 0}
            sub="items below threshold"
            linkTo="/products" />
          <StatCard icon="🚨" title="Expiring Soon" accent="rose"
            value={s?.alerts?.expiringSoon || 0}
            sub="within 30 days"
            linkTo="/reports" />
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-[1fr_320px] gap-6">
          {/* Revenue sparkline */}
          {dailySales.length > 0 && (
            <div className="rounded-[28px] border border-white/10 bg-slate-900/80 p-6">
              <h2 className="text-lg font-semibold text-slate-100 mb-5">Revenue — Last 14 Days</h2>
              <ResponsiveContainer width="100%" height={200}>
                <AreaChart data={dailySales}>
                  <defs>
                    <linearGradient id="dash-grad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#38bdf8" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#38bdf8" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                  <XAxis dataKey="date" tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false}
                    tickFormatter={v => `₹${(v / 1000).toFixed(0)}k`} />
                  <Tooltip
                    contentStyle={{ background: '#0f172a', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 16 }}
                    labelStyle={{ color: '#64748b' }}
                    itemStyle={{ color: '#38bdf8' }}
                    formatter={v => formatCurrency(v)}
                  />
                  <Area type="monotone" dataKey="revenue" stroke="#38bdf8" fill="url(#dash-grad)" strokeWidth={2} dot={false} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}

          {/* Low stock panel */}
          <div className="rounded-[28px] border border-white/10 bg-slate-900/80 p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-slate-100">Low Stock</h2>
              <Link to="/products" className="text-xs text-sky-400 hover:text-sky-300 transition-colors">View all →</Link>
            </div>
            {lowStockItems.length === 0 ? (
              <p className="text-slate-500 text-sm">All products are well-stocked ✓</p>
            ) : (
              <div className="space-y-3">
                {lowStockItems.map((p, i) => (
                  <div key={i} className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-100 truncate">{p.name}</p>
                      <p className="text-xs text-slate-500">{p.category_name || 'Uncategorised'}</p>
                    </div>
                    <Badge variant={p.quantity_in_stock === 0 ? 'danger' : 'warning'}>
                      {p.quantity_in_stock} {p.unit}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Quick links */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { to: '/pos', icon: '🛒', label: 'New Sale' },
            { to: '/products', icon: '📦', label: 'Products' },
            { to: '/purchases', icon: '🧾', label: 'Record Purchase' },
            { to: '/reports', icon: '📈', label: 'Full Reports' },
          ].map(({ to, icon, label }) => (
            <Link key={to} to={to}
              className="rounded-2xl border border-white/10 bg-slate-900/60 p-4 text-center hover:border-sky-500/30 hover:bg-sky-500/5 transition-all group">
              <div className="text-2xl mb-2">{icon}</div>
              <p className="text-sm font-medium text-slate-400 group-hover:text-slate-100 transition-colors">{label}</p>
            </Link>
          ))}
        </div>
      </div>
    </Layout>
  );
};
