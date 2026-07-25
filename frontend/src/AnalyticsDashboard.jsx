import { useEffect } from 'react';
import { motion } from 'framer-motion';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, AreaChart, Area, CartesianGrid,
} from 'recharts';
import { X, TrendingUp, BarChart3, PieChart as PieIcon } from 'lucide-react';
import useIncidentStore from './store';

const COLORS = ['#ef4444', '#f59e0b', '#3b82f6', '#22c55e', '#a855f7', '#6b7280'];
const URGENCY_COLORS = { CRITICAL: '#ef4444', MEDIUM: '#f59e0b', LOW: '#3b82f6' };

const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="glass rounded-lg px-3 py-2 text-xs">
      <div className="text-gray-400 mb-1">{label}</div>
      {payload.map((p, i) => (
        <div key={i} className="text-white font-medium">
          {p.name}: {p.value}
        </div>
      ))}
    </div>
  );
};

export default function AnalyticsDashboard({ onClose }) {
  const { analytics, fetchAnalytics } = useIncidentStore();

  useEffect(() => {
    fetchAnalytics();
    const iv = setInterval(fetchAnalytics, 30000);
    return () => clearInterval(iv);
  }, []);

  const totals = analytics?.totals || {};
  const byUrgency = (analytics?.by_urgency || []).map((d) => ({
    name: d.urgency_level,
    count: d.count,
    fill: URGENCY_COLORS[d.urgency_level] || '#6b7280',
  }));
  const byDisaster = analytics?.by_disaster || [];
  const hourly = analytics?.hourly || [];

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
        className="relative bg-gray-900 border border-white/10 rounded-2xl shadow-2xl w-full max-w-3xl max-h-[85vh] overflow-hidden flex flex-col"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/5">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-blue-500/10 flex items-center justify-center">
              <BarChart3 size={15} className="text-blue-400" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">Analytics Dashboard</h2>
              <p className="text-[10px] text-gray-500">Incident trends and breakdown</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded-lg hover:bg-white/5 text-gray-500 hover:text-white transition-colors">
            <X size={16} />
          </button>
        </div>

        <div className="overflow-y-auto p-5 space-y-5">
          {/* KPI Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: 'Total Incidents', value: totals.total || 0, color: 'text-white' },
              { label: 'Critical', value: totals.critical || 0, color: 'text-red-400' },
              { label: 'Resolved', value: totals.resolved || 0, color: 'text-green-400' },
              { label: 'Avg Confidence', value: `${((totals.avg_confidence || 0) * 100).toFixed(0)}%`, color: 'text-blue-400' },
            ].map((kpi) => (
              <div key={kpi.label} className="bg-white/[0.03] border border-white/5 rounded-xl p-3">
                <div className={`text-lg font-bold ${kpi.color}`}>{kpi.value}</div>
                <div className="text-[10px] text-gray-500 mt-0.5">{kpi.label}</div>
              </div>
            ))}
          </div>

          {/* Hourly Trend */}
          {hourly.length > 0 && (
            <div className="bg-white/[0.03] border border-white/5 rounded-xl p-4">
              <div className="flex items-center gap-2 mb-3">
                <TrendingUp size={13} className="text-gray-400" />
                <span className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider">24h Trend</span>
              </div>
              <ResponsiveContainer width="100%" height={160}>
                <AreaChart data={hourly}>
                  <defs>
                    <linearGradient id="colorCount" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                  <XAxis dataKey="hour" tick={{ fontSize: 10, fill: '#6b7280' }} tickFormatter={(v) => new Date(v).toLocaleTimeString([], { hour: '2-digit' })} />
                  <YAxis tick={{ fontSize: 10, fill: '#6b7280' }} width={30} />
                  <Tooltip content={<CustomTooltip />} />
                  <Area type="monotone" dataKey="count" stroke="#3b82f6" fill="url(#colorCount)" strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* By Urgency */}
            {byUrgency.length > 0 && (
              <div className="bg-white/[0.03] border border-white/5 rounded-xl p-4">
                <div className="flex items-center gap-2 mb-3">
                  <PieIcon size={13} className="text-gray-400" />
                  <span className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider">By Urgency</span>
                </div>
                <ResponsiveContainer width="100%" height={150}>
                  <PieChart>
                    <Pie data={byUrgency} dataKey="count" nameKey="name" cx="50%" cy="50%" outerRadius={55} innerRadius={30} paddingAngle={3}>
                      {byUrgency.map((entry, i) => (
                        <Cell key={i} fill={entry.fill} />
                      ))}
                    </Pie>
                    <Tooltip content={<CustomTooltip />} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="flex justify-center gap-4 mt-1">
                  {byUrgency.map((d) => (
                    <div key={d.name} className="flex items-center gap-1.5 text-[10px] text-gray-400">
                      <span className="w-2 h-2 rounded-full" style={{ background: d.fill }} />
                      {d.name}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* By Disaster Type */}
            {byDisaster.length > 0 && (
              <div className="bg-white/[0.03] border border-white/5 rounded-xl p-4">
                <div className="flex items-center gap-2 mb-3">
                  <BarChart3 size={13} className="text-gray-400" />
                  <span className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider">By Disaster Type</span>
                </div>
                <ResponsiveContainer width="100%" height={150}>
                  <BarChart data={byDisaster} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                    <XAxis type="number" tick={{ fontSize: 10, fill: '#6b7280' }} />
                    <YAxis dataKey="primary_disaster_type" type="category" tick={{ fontSize: 9, fill: '#9ca3af' }} width={100} />
                    <Tooltip content={<CustomTooltip />} />
                    <Bar dataKey="count" radius={[0, 4, 4, 0]}>
                      {byDisaster.map((_, i) => (
                        <Cell key={i} fill={COLORS[i % COLORS.length]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>
      </motion.div>
    </div>
  );
}
