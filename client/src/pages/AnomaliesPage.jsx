import { useState, useEffect } from 'react';
import { toast } from 'react-toastify';
import { Layout } from '../components/Layout';
import { Button, Badge } from '../components/FormElements';
import { reportService } from '../services';
import { exportCSV } from '../utils/export';

const StatCard = ({ title, count, sub, icon, accent = 'rose' }) => {
  const accents = {
    rose:    'bg-rose-500/15 text-rose-300 border-rose-500/20',
    amber:   'bg-amber-500/15 text-amber-300 border-amber-500/20',
    sky:     'bg-sky-500/15 text-sky-300 border-sky-500/20',
    emerald: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/20',
  };

  return (
    <div className="rounded-[24px] border border-white/10 bg-slate-900/80 p-5 shadow-xl backdrop-blur-xl">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-slate-400 font-semibold">{title}</p>
          <p className="mt-2 text-3xl font-semibold text-white">{count}</p>
          {sub && <p className="text-xs text-slate-500 mt-1">{sub}</p>}
        </div>
        <div className={`flex h-12 w-12 items-center justify-center rounded-2xl border text-xl ${accents[accent]}`}>
          {icon}
        </div>
      </div>
    </div>
  );
};

export const AnomaliesPage = () => {
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [filterType, setFilterType] = useState('all');

  // Filter params
  const [days, setDays] = useState(30);
  const [startDate, setStartDate] = useState(() => {
    const d = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    return d.toISOString().split('T')[0];
  });
  const [endDate, setEndDate] = useState(() => {
    return new Date().toISOString().split('T')[0];
  });
  const [zThreshold, setZThreshold] = useState(3.0);
  const [minSamples, setMinSamples] = useState(3);

  const setPreset = (presetDays) => {
    setDays(presetDays);
    const start = new Date(Date.now() - presetDays * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    const end = new Date().toISOString().split('T')[0];
    setStartDate(start);
    setEndDate(end);
  };

  const loadAnomalies = async () => {
    setLoading(true);
    try {
      const res = await reportService.getAnomalyReport({
        startDate,
        endDate,
        zThreshold,
        minSamples
      });
      if (res.data.success) {
        setReport(res.data.data);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load anomaly detection report');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAnomalies();
  }, [startDate, endDate, zThreshold, minSamples]);

  const anomalies = report?.anomalies || [];
  const filteredAnomalies = filterType === 'all'
    ? anomalies
    : anomalies.filter(a => a.type === filterType);

  const refundAnomalies = anomalies.filter(a => a.type === 'refund-rate');
  const reconAnomalies = anomalies.filter(a => a.type === 'reconciliation-shortfall');
  const adjustAnomalies = anomalies.filter(a => a.type === 'manual-adjustment');

  const handleExport = () => {
    if (!filteredAnomalies.length) {
      toast.info('No anomaly data to export');
      return;
    }
    const exportData = filteredAnomalies.map(a => ({
      Severity: a.severity.toUpperCase(),
      Type: a.type,
      User: a.userName,
      UserID: a.userId,
      Metric: a.metric,
      ObservedValue: a.value,
      PopulationMean: a.mean ?? 'N/A',
      StdDev: a.stdDev ?? 'N/A',
      ZScore: a.zScore,
      Detail: a.detail
    }));
    exportCSV(exportData, `anomalies-report-${startDate}-to-${endDate}`);
    toast.success('Anomalies report exported to CSV');
  };

  const getTypeLabel = (type) => {
    switch (type) {
      case 'refund-rate': return 'Refund Rate Outlier';
      case 'reconciliation-shortfall': return 'Reconciliation Shortfall';
      case 'manual-adjustment': return 'Downward Stock Adjustment';
      default: return type;
    }
  };

  return (
    <Layout>
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs uppercase tracking-[0.3em] text-rose-400 font-semibold">Security & Audit</span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-500/20 text-rose-300 border border-rose-500/30">
                Statistical Outlier Detection
              </span>
            </div>
            <h1 className="text-3xl font-semibold text-white mt-1">Audit Anomalies</h1>
            <p className="text-slate-400 text-sm mt-1">
              Automated z-score surveillance over cashier refund ratios, shift register variances, and inventory write-downs.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              onClick={handleExport}
              disabled={loading || filteredAnomalies.length === 0}
              className="text-slate-300 border-white/10 hover:bg-white/5"
            >
              📥 Export CSV
            </Button>
            <Button
              onClick={loadAnomalies}
              disabled={loading}
              className="bg-sky-500 hover:bg-sky-400 text-white"
            >
              {loading ? 'Analyzing...' : '↻ Re-analyze'}
            </Button>
          </div>
        </div>

        {/* Filter Controls Bar */}
        <div className="rounded-[24px] border border-white/10 bg-slate-900/60 p-5 shadow-xl backdrop-blur-xl space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            {/* Quick Presets */}
            <div className="flex items-center gap-1.5 bg-slate-950/60 p-1.5 rounded-xl border border-white/5">
              {[
                { label: '7 Days', val: 7 },
                { label: '30 Days', val: 30 },
                { label: '90 Days', val: 90 },
              ].map(p => (
                <button
                  key={p.val}
                  onClick={() => setPreset(p.val)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                    days === p.val
                      ? 'bg-sky-500/20 text-sky-300 border border-sky-500/30'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            {/* Date Inputs */}
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-2 bg-slate-950/60 px-3 py-1.5 rounded-xl border border-white/5">
                <span className="text-xs text-slate-400 font-medium">From:</span>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => { setStartDate(e.target.value); setDays(null); }}
                  className="bg-transparent text-xs text-slate-200 focus:outline-none"
                />
              </div>
              <div className="flex items-center gap-2 bg-slate-950/60 px-3 py-1.5 rounded-xl border border-white/5">
                <span className="text-xs text-slate-400 font-medium">To:</span>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => { setEndDate(e.target.value); setDays(null); }}
                  className="bg-transparent text-xs text-slate-200 focus:outline-none"
                />
              </div>
            </div>

            {/* Threshold and Sensitivity Controls */}
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2 bg-slate-950/60 px-3 py-1.5 rounded-xl border border-white/5">
                <span className="text-xs text-slate-400" title="Z-Score standard deviations from peer mean">
                  Sensitivity Threshold:
                </span>
                <select
                  value={zThreshold}
                  onChange={(e) => setZThreshold(parseFloat(e.target.value))}
                  className="bg-transparent text-xs text-sky-300 font-semibold focus:outline-none"
                >
                  <option value="2.0" className="bg-slate-900 text-white">2.0σ (High Sensitivity)</option>
                  <option value="2.5" className="bg-slate-900 text-white">2.5σ (Moderate)</option>
                  <option value="3.0" className="bg-slate-900 text-white">3.0σ (Standard 99.7%)</option>
                  <option value="3.5" className="bg-slate-900 text-white">3.5σ (Strict Outliers)</option>
                </select>
              </div>

              <div className="flex items-center gap-2 bg-slate-950/60 px-3 py-1.5 rounded-xl border border-white/5">
                <span className="text-xs text-slate-400" title="Minimum transaction count to avoid low-sample false positives">
                  Min Samples:
                </span>
                <select
                  value={minSamples}
                  onChange={(e) => setMinSamples(parseInt(e.target.value, 10))}
                  className="bg-transparent text-xs text-sky-300 font-semibold focus:outline-none"
                >
                  <option value="2" className="bg-slate-900 text-white">2 events</option>
                  <option value="3" className="bg-slate-900 text-white">3 events</option>
                  <option value="5" className="bg-slate-900 text-white">5 events</option>
                  <option value="10" className="bg-slate-900 text-white">10 events</option>
                </select>
              </div>
            </div>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            title="Total Anomalies"
            count={anomalies.length}
            sub={anomalies.length === 0 ? 'Normal variance across all metrics' : `${anomalies.length} outliers require audit`}
            icon="🚨"
            accent={anomalies.length > 0 ? 'rose' : 'emerald'}
          />
          <StatCard
            title="Refund Outliers"
            count={refundAnomalies.length}
            sub="Cashiers with disproportionate refund ratios"
            icon="💳"
            accent={refundAnomalies.length > 0 ? 'rose' : 'sky'}
          />
          <StatCard
            title="Shortfall Outliers"
            count={reconAnomalies.length}
            sub="Recurring negative cash reconciliation variance"
            icon="🧮"
            accent={reconAnomalies.length > 0 ? 'amber' : 'sky'}
          />
          <StatCard
            title="Adjustment Outliers"
            count={adjustAnomalies.length}
            sub="Unusual net negative manual stock adjustments"
            icon="🔧"
            accent={adjustAnomalies.length > 0 ? 'amber' : 'sky'}
          />
        </div>

        {/* Filter Tabs */}
        <div className="flex items-center gap-2 border-b border-white/10 pb-2">
          {[
            { id: 'all', label: `All Anomalies (${anomalies.length})` },
            { id: 'refund-rate', label: `Refund Rates (${refundAnomalies.length})` },
            { id: 'reconciliation-shortfall', label: `Shortfalls (${reconAnomalies.length})` },
            { id: 'manual-adjustment', label: `Stock Adjustments (${adjustAnomalies.length})` },
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setFilterType(tab.id)}
              className={`px-3 py-2 rounded-xl text-xs font-medium transition-all ${
                filterType === tab.id
                  ? 'bg-white/10 text-white border border-white/15'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Main Content Table or Empty State */}
        {loading ? (
          <div className="rounded-[24px] border border-white/10 bg-slate-900/60 p-12 text-center shadow-xl">
            <div className="w-10 h-10 border-2 border-sky-400 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
            <p className="text-white font-medium">Running statistical anomaly detection models...</p>
            <p className="text-slate-400 text-xs mt-1">Comparing user behaviors against cohort population means.</p>
          </div>
        ) : filteredAnomalies.length === 0 ? (
          <div className="rounded-[24px] border border-white/10 bg-slate-900/60 p-12 text-center shadow-xl backdrop-blur-xl">
            <div className="w-16 h-16 rounded-full bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-3xl mx-auto mb-4">
              🛡️
            </div>
            <h3 className="text-xl font-semibold text-white">No Statistical Anomalies Detected</h3>
            <p className="text-slate-400 text-sm max-w-lg mx-auto mt-2">
              All cashiers, shift reconciliations, and manual stock entries in this window fall safely within the {zThreshold}σ standard deviation envelope.
            </p>
            <div className="flex items-center justify-center gap-4 mt-6">
              <Button variant="outline" onClick={() => setZThreshold(2.0)} className="text-xs">
                Increase sensitivity to 2.0σ
              </Button>
              <Button variant="outline" onClick={() => setPreset(90)} className="text-xs">
                Expand window to 90 days
              </Button>
            </div>
          </div>
        ) : (
          <div className="rounded-[24px] border border-white/10 bg-slate-900/80 shadow-xl overflow-hidden backdrop-blur-xl">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-950/60 text-xs uppercase tracking-wider text-slate-400 border-b border-white/10">
                  <tr>
                    <th className="px-5 py-4 font-semibold">Severity</th>
                    <th className="px-5 py-4 font-semibold">Anomaly Type</th>
                    <th className="px-5 py-4 font-semibold">User</th>
                    <th className="px-5 py-4 font-semibold">Observed vs Population</th>
                    <th className="px-5 py-4 font-semibold text-center">Z-Score</th>
                    <th className="px-5 py-4 font-semibold">Diagnostic Detail</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {filteredAnomalies.map((a) => {
                    const isHigh = a.severity === 'high';
                    return (
                      <tr key={a.id} className="hover:bg-white/[0.02] transition-colors">
                        <td className="px-5 py-4 whitespace-nowrap">
                          <span
                            className={`px-2.5 py-1 rounded-full text-xs font-semibold uppercase tracking-wider ${
                              isHigh
                                ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                                : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                            }`}
                          >
                            {a.severity}
                          </span>
                        </td>
                        <td className="px-5 py-4 whitespace-nowrap">
                          <div className="font-medium text-white">{getTypeLabel(a.type)}</div>
                          <div className="text-xs text-slate-500">{a.metric}</div>
                        </td>
                        <td className="px-5 py-4 whitespace-nowrap">
                          <div className="font-semibold text-sky-300">{a.userName}</div>
                          <div className="text-[11px] text-slate-500 font-mono">{a.userId}</div>
                        </td>
                        <td className="px-5 py-4 whitespace-nowrap">
                          <div className="text-white font-mono font-medium">
                            {typeof a.value === 'number' && a.type === 'refund-rate'
                              ? `${(a.value * 100).toFixed(2)}%`
                              : a.value}
                          </div>
                          {a.mean !== null && (
                            <div className="text-xs text-slate-500">
                              Cohort Mean: {a.type === 'refund-rate' ? `${(a.mean * 100).toFixed(2)}%` : a.mean}
                            </div>
                          )}
                        </td>
                        <td className="px-5 py-4 whitespace-nowrap text-center">
                          <span
                            className={`inline-block font-mono font-bold text-xs px-2.5 py-1 rounded-lg ${
                              Math.abs(a.zScore) >= 3.5
                                ? 'bg-rose-500/30 text-rose-200 border border-rose-500/40'
                                : 'bg-amber-500/30 text-amber-200 border border-amber-500/40'
                            }`}
                          >
                            {a.zScore > 0 ? `+${a.zScore}σ` : `${a.zScore}σ`}
                          </span>
                        </td>
                        <td className="px-5 py-4 text-xs text-slate-300 max-w-md">
                          <p className="leading-relaxed">{a.detail}</p>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
};
