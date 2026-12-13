import { useState } from 'react';
import { toast } from 'react-toastify';
import { Layout } from '../components/Layout';
import { Button, FormInput } from '../components/FormElements';
import api from '../services/api';

export const AISearchPage = () => {
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState(null);
  const [loading, setLoading] = useState(false);

  const examples = [
    'sales last 7 days',
    'top selling products',
    'low stock',
    'expiring soon',
    'anomaly scan',
    'dashboard summary'
  ];

  const ask = async () => {
    if (!question.trim()) return;
    setLoading(true);
    try {
      const res = await api.post('/ai/query', { q: question });
      setAnswer(res.data.data || res.data);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to get answer');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Layout>
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-[0.3em] text-sky-400/70 font-semibold mb-1">AI Assistant</p>
            <h1 className="text-3xl font-semibold text-white">Ask about your store</h1>
            <p className="text-slate-400 text-sm mt-1">
              Ask in plain English about sales, stock, expiry, and anomalies.
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-white/10 bg-slate-900/80 p-5">
          <FormInput
            label="Question"
            placeholder="e.g. sales last 7 days, low stock, top selling products"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
          />
          <div className="flex gap-2">
            <Button onClick={ask} disabled={loading} variant="primary">
              {loading ? 'Thinking…' : 'Ask'}
            </Button>
            <p className="text-xs text-slate-500 self-center">Try: {examples.join(', ')}</p>
          </div>
        </div>

        {answer && (
          <div className="rounded-2xl border border-white/10 bg-slate-900/80 p-5">
            <div className="flex items-center gap-2 mb-3">
              <span className="text-sky-400 font-bold">🤖</span>
              <span className="text-sm font-semibold text-slate-100 uppercase tracking-wider">Answer</span>
              <span className="ml-auto text-xs text-slate-500">{answer.intent}</span>
            </div>
            <div className="whitespace-pre-wrap text-slate-300 text-sm leading-relaxed mb-3">
              {answer.answer}
            </div>
            {answer.data && answer.chart === 'table' && Array.isArray(answer.data) && answer.data.length > 0 && (
              <div className="overflow-x-auto mt-3">
                <table className="w-full text-sm border-collapse">
                  <thead>
                    <tr className="text-xs uppercase tracking-wider text-slate-500 border-b border-white/5">
                      {Object.keys(answer.data[0]).map(k => (
                        <th key={k} className="py-2 text-left font-semibold">{k}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {answer.data.slice(0, 20).map((row, i) => (
                      <tr key={i} className="border-b border-white/5 last:border-0">
                        {Object.values(row).map((v, j) => (
                          <td key={j} className="py-2 text-slate-300">{v == null ? '—' : v}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
                {answer.data.length > 20 && (
                  <p className="text-xs text-slate-500 mt-2">Showing first 20 of {answer.data.length} rows.</p>
                )}
              </div>
            )}
            {answer.data && (answer.chart === 'stat') && (
              <div className="mt-3 text-slate-400 text-sm">Use the Reports pages for charts and trends.</div>
            )}
          </div>
        )}

        <div className="rounded-2xl border border-white/10 bg-slate-900/80 p-5 text-xs text-slate-500">
          <p className="mb-1">How it works</p>
          <p className="leading-relaxed">
            This is a deterministic query layer over your existing reports and anomaly engine — no
            external LLM key required. It maps phrases like "sales last 7 days" or "low stock" to
            the same APIs the Reports pages use. Connect an LLM (set AI_QUERY_LLM_ENABLED) to
            generate natural explanations and recommended actions.
          </p>
        </div>
      </div>
    </Layout>
  );
};
