import { create } from 'zustand';

const useIncidentStore = create((set, get) => ({
  incidents: [],
  loading: true,
  toasts: [],
  filterUrgency: null,
  filterDisaster: null,
  showResolved: false,
  analytics: null,
  responders: [],
  adminToken: localStorage.getItem('semasalama_admin_token') || '',

  setAdminToken: (token) => {
    localStorage.setItem('semasalama_admin_token', token);
    set({ adminToken: token });
  },

  addIncident: (incident) => {
    set((state) => ({ incidents: [incident, ...state.incidents] }));
    get().addToast(`New ${incident.urgency} incident: ${incident.primary_disaster_type?.replace(/_/g, ' ') || 'Unknown'}`, 'warning');
  },

  setIncidents: (incidents) => set({ incidents }),

  setFilterUrgency: (urgency) => set({ filterUrgency: urgency }),
  setFilterDisaster: (disaster) => set({ filterDisaster: disaster }),

  setShowResolved: (show) => {
    set({ showResolved: show });
    get().fetchIncidents(show);
  },

  fetchIncidents: async (includeResolved) => {
    set({ loading: true });
    try {
      const show = includeResolved !== undefined ? includeResolved : get().showResolved;
      const url = show ? '/api/incidents?include_resolved=true&_limit=200' : '/api/incidents?_limit=200';
      const res = await fetch(url);
      const result = await res.json();
      set({ incidents: result.data || result });
    } catch (e) {
      console.error('Failed to fetch incidents:', e);
      get().addToast('Failed to load incidents', 'error');
    } finally {
      set({ loading: false });
    }
  },

  fetchAnalytics: async () => {
    try {
      const res = await fetch('/api/analytics/summary');
      const data = await res.json();
      set({ analytics: data });
    } catch (e) {
      console.error('Failed to fetch analytics:', e);
      get().addToast('Failed to load analytics', 'error');
    }
  },

  fetchResponders: async () => {
    try {
      const res = await fetch('/api/responders');
      const data = await res.json();
      set({ responders: data });
    } catch (e) {
      console.error('Failed to fetch responders:', e);
    }
  },

  resolveIncident: async (id, resolved = true, resolved_by = 'operator') => {
    const token = get().adminToken;
    try {
      const res = await fetch(`/api/incidents/${id}/resolve`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ resolved, resolved_by }),
      });
      if (res.ok) {
        await get().fetchIncidents();
        get().addToast(resolved ? 'Incident resolved' : 'Incident reopened', 'success');
        return true;
      }
      get().addToast('Failed to update incident', 'error');
      return false;
    } catch (e) {
      console.error('Failed to resolve incident:', e);
      get().addToast('Failed to update incident', 'error');
      return false;
    }
  },

  // ─── Toast system ─────────────────────────────────────────
  addToast: (message, type = 'info', duration = 4000) => {
    const id = Date.now() + Math.random();
    set((s) => ({ toasts: [...s.toasts, { id, message, type }] }));
    setTimeout(() => {
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
    }, duration);
  },

  removeToast: (id) => {
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
  },
}));

export default useIncidentStore;
