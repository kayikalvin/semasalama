import { describe, it, expect, beforeEach } from 'vitest';
import useIncidentStore from '../store';

describe('useIncidentStore', () => {
  beforeEach(() => {
    useIncidentStore.setState({
      incidents: [],
      loading: true,
      toasts: [],
      filterUrgency: null,
      filterDisaster: null,
      showResolved: false,
    });
  });

  it('should start with empty incidents', () => {
    const { incidents } = useIncidentStore.getState();
    expect(incidents).toEqual([]);
  });

  it('should set incidents', () => {
    useIncidentStore.getState().setIncidents([{ id: 1, urgency: 'CRITICAL' }]);
    const { incidents } = useIncidentStore.getState();
    expect(incidents).toHaveLength(1);
    expect(incidents[0].id).toBe(1);
  });

  it('should add a toast on new incident', () => {
    useIncidentStore.getState().addIncident({
      id: 1,
      urgency: 'CRITICAL',
      primary_disaster_type: 'FLOOD',
    });
    const { toasts } = useIncidentStore.getState();
    expect(toasts).toHaveLength(1);
    expect(toasts[0].type).toBe('warning');
    expect(toasts[0].message).toContain('FLOOD');
  });

  it('should add and remove toasts', () => {
    useIncidentStore.getState().addToast('Test message', 'info');
    expect(useIncidentStore.getState().toasts).toHaveLength(1);

    const toastId = useIncidentStore.getState().toasts[0].id;
    useIncidentStore.getState().removeToast(toastId);
    expect(useIncidentStore.getState().toasts).toHaveLength(0);
  });

  it('should toggle urgency filter', () => {
    useIncidentStore.getState().setFilterUrgency('CRITICAL');
    expect(useIncidentStore.getState().filterUrgency).toBe('CRITICAL');

    useIncidentStore.getState().setFilterUrgency(null);
    expect(useIncidentStore.getState().filterUrgency).toBeNull();
  });

  it('should toggle disaster filter', () => {
    useIncidentStore.getState().setFilterDisaster('FIRE');
    expect(useIncidentStore.getState().filterDisaster).toBe('FIRE');
  });

  it('should set admin token in localStorage', () => {
    useIncidentStore.getState().setAdminToken('test-token');
    expect(useIncidentStore.getState().adminToken).toBe('test-token');
    expect(localStorage.getItem('semasalama_admin_token')).toBe('test-token');
  });
});
