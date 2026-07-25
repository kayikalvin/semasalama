import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Trash2,
  RefreshCw,
  AlertTriangle,
  Clock,
  MessageSquare,
  X,
  ChevronDown,
  ChevronUp,
  Lock,
} from 'lucide-react';
import useIncidentStore from './store';

export default function DeadLetterAdmin({ onClose }) {
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState(null);
  const [authError, setAuthError] = useState(false);
  const [tokenInput, setTokenInput] = useState('');
  const { adminToken, setAdminToken } = useIncidentStore();

  const fetchEntries = async () => {
    setLoading(true);
    setAuthError(false);
    try {
      const headers = {};
      if (adminToken) headers['Authorization'] = `Bearer ${adminToken}`;
      const res = await fetch('/api/admin/dead-letter', { headers });
      if (res.status === 401 || res.status === 403) {
        setAuthError(true);
        setLoading(false);
        return;
      }
      setEntries(await res.json());
    } catch (e) {
      console.error('Failed to fetch dead letters:', e);
    }
    setLoading(false);
  };

  useEffect(() => { fetchEntries(); }, [adminToken]);

  const deleteEntry = async (id) => {
    try {
      const headers = {};
      if (adminToken) headers['Authorization'] = `Bearer ${adminToken}`;
      await fetch(`/api/admin/dead-letter/${id}`, { method: 'DELETE', headers });
      setEntries((prev) => prev.filter((e) => e.id !== id));
    } catch (e) {
      console.error('Failed to delete:', e);
    }
  };

  const handleTokenSubmit = () => {
    setAdminToken(tokenInput);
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
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 20 }}
        className="relative bg-gray-900 border border-white/10 rounded-2xl shadow-2xl w-full max-w-2xl max-h-[80vh] overflow-hidden flex flex-col"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/5">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-red-500/10">
              <AlertTriangle size={16} className="text-red-400" />
            </div>
            <div>
              <h2 className="text-[15px] font-bold text-white">Dead Letter Queue</h2>
              <p className="text-[11px] text-gray-500">Messages that failed after {3} retries</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={fetchEntries}
              className="p-2 rounded-lg hover:bg-white/5 text-gray-400 hover:text-white transition-colors"
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            </button>
            <button
              onClick={onClose}
              className="p-2 rounded-lg hover:bg-white/5 text-gray-400 hover:text-white transition-colors"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          {authError && !adminToken ? (
            <div className="text-center py-12">
              <div className="w-12 h-12 rounded-xl bg-amber-500/10 flex items-center justify-center mx-auto mb-3">
                <Lock size={20} className="text-amber-400" />
              </div>
              <p className="text-gray-400 text-sm font-medium mb-3">Admin token required</p>
              <div className="flex gap-2 max-w-xs mx-auto">
                <input
                  type="password"
                  value={tokenInput}
                  onChange={(e) => setTokenInput(e.target.value)}
                  placeholder="Enter admin token..."
                  className="flex-1 bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-white/20"
                  onKeyDown={(e) => e.key === 'Enter' && handleTokenSubmit()}
                />
                <button
                  onClick={handleTokenSubmit}
                  className="px-4 py-2 bg-amber-500/20 text-amber-400 rounded-lg text-xs font-medium hover:bg-amber-500/30 transition-colors"
                >
                  Set
                </button>
              </div>
            </div>
          ) : entries.length === 0 ? (
            <div className="text-center py-12">
              <div className="w-12 h-12 rounded-xl bg-white/5 flex items-center justify-center mx-auto mb-3">
                <MessageSquare size={20} className="text-gray-700" />
              </div>
              <p className="text-gray-500 text-sm font-medium">No dead letters</p>
              <p className="text-gray-600 text-xs mt-1">All messages processed successfully</p>
            </div>
          ) : (
            entries.map((entry) => (
              <div
                key={entry.id}
                className="rounded-xl border border-white/5 bg-white/[0.02] overflow-hidden"
              >
                <div
                  className="flex items-center justify-between px-4 py-3 cursor-pointer hover:bg-white/[0.03] transition-colors"
                  onClick={() => setExpandedId(expandedId === entry.id ? null : entry.id)}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="text-[10px] font-mono text-gray-600 shrink-0 w-20 truncate">
                      {entry.id}
                    </span>
                    <span className="text-[12px] text-gray-300 truncate">
                      {entry.data.text || 'No text'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 ml-2">
                    <button
                      onClick={(e) => { e.stopPropagation(); deleteEntry(entry.id); }}
                      className="p-1.5 rounded-lg hover:bg-red-500/10 text-gray-600 hover:text-red-400 transition-colors"
                    >
                      <Trash2 size={12} />
                    </button>
                    {expandedId === entry.id ? (
                      <ChevronUp size={14} className="text-gray-600" />
                    ) : (
                      <ChevronDown size={14} className="text-gray-600" />
                    )}
                  </div>
                </div>

                <AnimatePresence>
                  {expandedId === entry.id && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.15 }}
                      className="overflow-hidden"
                    >
                      <div className="px-4 pb-4 space-y-3 border-t border-white/5 pt-3">
                        <div>
                          <span className="text-[10px] uppercase tracking-widest text-gray-600 font-semibold">Error</span>
                          <p className="text-[12px] text-red-400 mt-1 font-mono bg-red-500/5 rounded-lg px-3 py-2 border border-red-500/10">
                            {entry.error}
                          </p>
                        </div>
                        <div>
                          <span className="text-[10px] uppercase tracking-widest text-gray-600 font-semibold">Full payload</span>
                          <pre className="text-[11px] text-gray-400 mt-1 font-mono bg-white/5 rounded-lg px-3 py-2 overflow-x-auto border border-white/5">
                            {JSON.stringify(entry.data, null, 2)}
                          </pre>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-white/5 flex items-center justify-between">
          <span className="text-[11px] text-gray-600">{entries.length} entries</span>
          <button
            onClick={fetchEntries}
            className="text-[11px] font-medium text-gray-400 hover:text-white px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 transition-colors"
          >
            Refresh
          </button>
        </div>
      </motion.div>
    </div>
  );
}
