import { create } from 'zustand';

const useIncidentStore = create((set, get) => ({
  incidents: [],
  filterUrgency: null,
  filterDisaster: null,
  analytics: null,
  responders: [],
  adminToken: localStorage.getItem('semasalama_admin_token') || '',
  setAdminToken: (token) => {
    localStorage.setItem('semasalama_admin_token', token);
    set({ adminToken: token });
  },
  addIncident: (incident) =>
    set((state) => ({ incidents: [incident, ...state.incidents] })),
  setIncidents: (incidents) => set({ incidents }),
  setFilterUrgency: (urgency) => set({ filterUrgency: urgency }),
  setFilterDisaster: (disaster) => set({ filterDisaster: disaster }),
  fetchIncidents: async () => {
    try {
      const res = await fetch('/api/incidents');
      const data = await res.json();
      set({ incidents: data });
    } catch (e) {
      console.error('Failed to fetch incidents:', e);
    }
  },
  fetchAnalytics: async () => {
    try {
      const res = await fetch('/api/analytics/summary');
      const data = await res.json();
      set({ analytics: data });
    } catch (e) {
      console.error('Failed to fetch analytics:', e);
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
        set((state) => ({
          incidents: state.incidents.filter((inc) => inc.id !== id),
        }));
        return true;
      }
      return false;
    } catch (e) {
      console.error('Failed to resolve incident:', e);
      return false;
    }
  },
}));

export default useIncidentStore;
