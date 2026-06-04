import { create } from 'zustand';

const useIncidentStore = create((set) => ({
  incidents: [],
  addIncident: (incident) =>
    set((state) => ({ incidents: [incident, ...state.incidents] })),
  setIncidents: (incidents) => set({ incidents }),
  fetchIncidents: async () => {
    try {
      const res = await fetch('/api/incidents');
      const data = await res.json();
      set({ incidents: data });
    } catch (e) {
      console.error('Failed to fetch incidents:', e);
    }
  },
}));

export default useIncidentStore;