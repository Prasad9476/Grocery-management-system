import { useState, useEffect } from 'react';
import { toast } from 'react-toastify';
import { Layout } from '../components/Layout';
import { Button, FormInput, Badge } from '../components/FormElements';
import { whatsappService } from '../services';
import { formatCurrency } from '../utils/helpers';

export const WhatsAppSettingsPage = () => {
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(true);
  const [recipient, setRecipient] = useState(process.env.VITE_WHATSAPP_DEFAULT_TO || '');
  const [message, setMessage] = useState('');

  useEffect(() => { loadStatus(); }, []);

  const loadStatus = async () => {
    try {
      const res = await whatsappService.getStatus();
      setStatus(res.data.data || res.data);
    } catch {
      setStatus({ configured: false });
    } finally {
      setChecking(false);
    }
  };

  const sendTest = async () => {
    if (!recipient) {
      toast.error('Enter a recipient phone number');
      return;
    }
    setLoading(true);
    try {
      await whatsappService.sendMessage(recipient, message || 'Hello from Grocery Management — WhatsApp integration is working.');
      toast.success('Test message sent');
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to send message');
    } finally {
      setLoading(false);
    }
  };

  const sendLowStock = async () => {
    if (!recipient) {
      toast.error('Enter a recipient phone number');
      return;
    }
    setLoading(true);
    try {
      const res = await whatsappService.sendLowStockAlert(recipient);
      toast.success(res.data.message || 'Low-stock alert sent');
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to send alert');
    } finally {
      setLoading(false);
    }
  };

  if (checking) {
    return (
      <Layout>
        <div className="max-w-2xl mx-auto py-12 text-center text-slate-400">Loading WhatsApp status…</div>
      </Layout>
    );
  }

  const configured = status?.configured;

  return (
    <Layout>
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-[0.3em] text-sky-400/70 font-semibold mb-1">Integrations</p>
            <h1 className="text-3xl font-semibold text-white">WhatsApp</h1>
            <p className="text-slate-400 text-sm mt-1">
              Send invoices, purchase-order suggestions and low-stock alerts via WhatsApp Cloud API.
            </p>
          </div>
          <Badge variant={configured ? 'success' : 'danger'}>
            {configured ? 'Configured' : 'Not configured'}
          </Badge>
        </div>

        {!configured && (
          <div className="rounded-2xl border border-rose-500/20 bg-rose-500/5 p-5">
            <p className="text-rose-300 text-sm font-semibold mb-2">Not configured</p>
            <p className="text-rose-200/90 text-xs leading-relaxed mb-3">
              Set these in server/.env (or your platform env vars) and restart the server:
            </p>
            <ul className="text-rose-200/80 text-xs space-y-1 list-disc pl-5 mb-3">
              <li>WHATSAPP_ENABLED=true</li>
              <li>WHATSAPP_ACCESS_TOKEN</li>
              <li>WHATSAPP_PHONE_NUMBER_ID</li>
              <li>WHATSAPP_ALERT_RECIPIENTS</li>
            </ul>
            <p className="text-rose-400 text-xs">
              Get a token and phone-number ID from the Meta for Developers WhatsApp Cloud API.
            </p>
          </div>
        )}

        <div className="rounded-2xl border border-white/10 bg-slate-900/80 p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-lg font-semibold text-slate-100">Send a message</h2>
              <p className="text-xs text-slate-500">Use any WhatsApp number in international format (e.g. 919876543210).</p>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <FormInput
              label="Phone number"
              placeholder="919876543210"
              value={recipient}
              onChange={(e) => setRecipient(e.target.value)}
            />
            <FormInput
              label="Message"
              placeholder="Type your message"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />
            <Button onClick={sendTest} disabled={loading || !configured} variant="primary">
              {loading ? 'Sending…' : 'Send'}
            </Button>
          </div>
        </div>

        <div className="rounded-2xl border border-white/10 bg-slate-900/80 p-5">
          <h2 className="text-lg font-semibold text-slate-100 mb-3">Low-stock alert</h2>
          <p className="text-xs text-slate-500 mb-3">
            Message the configured recipient with the current low-stock product list (from PO Suggestions).
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <FormInput
              label="Phone number (optional — uses configured default)"
              placeholder="919876543210"
              value={recipient}
              onChange={(e) => setRecipient(e.target.value)}
            />
            <Button onClick={sendLowStock} disabled={loading || !configured} variant="outline">
              {loading ? 'Sending…' : 'Send Low-Stock Alert'}
            </Button>
          </div>
        </div>

        <div className="rounded-2xl border border-white/10 bg-slate-900/80 p-5">
          <h2 className="text-lg font-semibold text-slate-100 mb-3">Incoming webhook</h2>
          <p className="text-xs text-slate-500 mb-3">
            Configure your WhatsApp Cloud API webhook callback URL to:
          </p>
            <p className="text-xs font-mono text-emerald-300 mb-3 break-all">
              {window.location.origin}/api/whatsapp/webhook
            </p>
          <p className="text-xs text-slate-500">
            Set WHATSAPP_VERIFY_TOKEN in .env to match your webhook verify token.
          </p>
        </div>
      </div>
    </Layout>
  );
};
