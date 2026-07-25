import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { X, Users, Phone, Mail, MapPin, Plus, Trash2, CheckCircle, XCircle } from 'lucide-react';
import useIncidentStore from './store';

export default function ResponderManager({ onClose }) {
  const { responders, fetchResponders, adminToken, setAdminToken } = useIncidentStore();
  const [tokenInput, setTokenInput] = useState(adminToken);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ organization: '', phone: '', email: '' });
  const [saving, setSaving] = useState(false);

  useEffect(() => { fetchResponders(); }, []);

  const authHeaders = () => ({
    'Content-Type': 'application/json',
    ...(adminToken ? { Authorization: `Bearer ${adminToken}` } : {}),
  });

  const handleAdd = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/responders', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          organization: form.organization,
          contact_info: { phone: form.phone, email: form.email },
        }),
      });
      if (res.ok) {
        setForm({ organization: '', phone: '', email: '' });
        setShowAdd(false);
        fetchResponders();
      }
    } catch (e) { console.error(e); }
    setSaving(false);
  };

  const handleDelete = async (id) => {
    if (!confirm('Delete this responder?')) return;
    try {
      await fetch(`/api/responders/${id}`, { method: 'DELETE', headers: authHeaders() });
      fetchResponders();
    } catch (e) { console.error(e); }
  };

  const handleToggleActive = async (id, currentActive) => {
    try {
      await fetch(`/api/responders/${id}`, {
        method: 'PUT',
        headers: authHeaders(),
        body: JSON.stringify({ active: !currentActive }),
      });
      fetchResponders();
    } catch (e) { console.error(e); }
  };

  return (
    <div className="fixed inset-0 z-[2000] flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="absolute inset-0 bg-black/70 backdrop-blur-sm"
        onClick={onClose}
      />
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: -10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: -10 }}
        className="relative bg-gray-900 border border-white/10 rounded-2xl shadow-2xl w-full max-w-2xl max-h-[85vh] overflow-hidden flex flex-col"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/5">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-green-500/10 flex items-center justify-center">
              <Users size={15} className="text-green-400" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">Responder Management</h2>
              <p className="text-[10px] text-gray-500">{responders.length} registered responders</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {adminToken && (
              <span className="text-[10px] text-green-400 bg-green-500/10 px-2 py-0.5 rounded-full">Authenticated</span>
            )}
            <button onClick={onClose} className="p-2 rounded-lg hover:bg-white/5 text-gray-500 hover:text-white transition-colors">
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="overflow-y-auto p-5 space-y-4">
          {/* Auth token input */}
          {!adminToken && (
            <div className="bg-amber-500/5 border border-amber-500/20 rounded-xl p-3">
              <div className="text-[11px] text-amber-400 font-medium mb-2">Admin token required to manage responders</div>
              <div className="flex gap-2">
                <input
                  type="password"
                  value={tokenInput}
                  onChange={(e) => setTokenInput(e.target.value)}
                  placeholder="Enter admin token..."
                  className="flex-1 bg-white/5 border border-white/10 rounded-lg px-3 py-1.5 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-white/20"
                />
                <button
                  onClick={() => { setAdminToken(tokenInput); }}
                  className="px-3 py-1.5 bg-amber-500/20 text-amber-400 rounded-lg text-xs font-medium hover:bg-amber-500/30 transition-colors"
                >
                  Set
                </button>
              </div>
            </div>
          )}

          {/* Add button */}
          <div className="flex justify-end">
            <button
              onClick={() => setShowAdd(!showAdd)}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-500/10 text-blue-400 rounded-lg text-xs font-medium hover:bg-blue-500/20 transition-colors"
            >
              <Plus size={13} /> Add Responder
            </button>
          </div>

          {/* Add form */}
          {showAdd && (
            <motion.form
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              onSubmit={handleAdd}
              className="bg-white/[0.03] border border-white/5 rounded-xl p-4 space-y-3"
            >
              <input
                required
                value={form.organization}
                onChange={(e) => setForm({ ...form, organization: e.target.value })}
                placeholder="Organization name"
                className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-white/20"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  placeholder="Phone (+254...)"
                  className="bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-white/20"
                />
                <input
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="Email"
                  className="bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-white/20"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowAdd(false)} className="px-3 py-1.5 text-gray-400 text-xs hover:text-white transition-colors">Cancel</button>
                <button type="submit" disabled={saving} className="px-4 py-1.5 bg-blue-500 text-white rounded-lg text-xs font-medium hover:bg-blue-600 transition-colors disabled:opacity-50">
                  {saving ? 'Saving...' : 'Save'}
                </button>
              </div>
            </motion.form>
          )}

          {/* Responder list */}
          <div className="space-y-2">
            {responders.length === 0 && (
              <div className="text-center py-8 text-gray-500 text-xs">No responders registered</div>
            )}
            {responders.map((r) => (
              <div key={r.id} className="bg-white/[0.03] border border-white/5 rounded-xl p-3 flex items-center gap-3">
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${r.active ? 'bg-green-500/10' : 'bg-gray-500/10'}`}>
                  <Users size={14} className={r.active ? 'text-green-400' : 'text-gray-500'} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-medium text-white truncate">{r.organization}</div>
                  <div className="flex items-center gap-3 mt-0.5">
                    {r.contact_info?.phone && (
                      <span className="flex items-center gap-1 text-[10px] text-gray-500">
                        <Phone size={9} /> {r.contact_info.phone}
                      </span>
                    )}
                    {r.contact_info?.email && (
                      <span className="flex items-center gap-1 text-[10px] text-gray-500">
                        <Mail size={9} /> {r.contact_info.email}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => handleToggleActive(r.id, r.active)}
                    className="p-1.5 rounded-lg hover:bg-white/5 transition-colors"
                    title={r.active ? 'Deactivate' : 'Activate'}
                  >
                    {r.active ? (
                      <CheckCircle size={14} className="text-green-400" />
                    ) : (
                      <XCircle size={14} className="text-gray-500" />
                    )}
                  </button>
                  <button
                    onClick={() => handleDelete(r.id)}
                    className="p-1.5 rounded-lg hover:bg-white/5 text-gray-500 hover:text-red-400 transition-colors"
                    title="Delete"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </motion.div>
    </div>
  );
}
