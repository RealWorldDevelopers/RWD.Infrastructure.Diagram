import React, { useEffect, useState } from 'react';
import { useStore } from '../store/useStore';
import { apiService } from '../api/client';
import { NetworkRequest, Network, NetworkMember } from '../api/types';
import { getErrorMessage } from '../utils/errors';
import { SubnetIpModal } from '../components/SubnetIpModal';

// Tailored HSL colour swatches for the colour picker
const PRESET_COLORS = [
  { label: 'Indigo',  value: '#6366f1' },
  { label: 'Cyan',   value: '#06b6d4' },
  { label: 'Emerald',value: '#10b981' },
  { label: 'Amber',  value: '#f59e0b' },
  { label: 'Rose',   value: '#f43f5e' },
  { label: 'Violet', value: '#8b5cf6' },
  { label: 'Orange', value: '#f97316' },
  { label: 'Teal',   value: '#14b8a6' },
];

const Networks: React.FC = () => {
  const {
    networks,
    networkMembers,
    hardware,
    vms,
    apps,
    fetchNetworks,
    fetchNetworkMembers,
    fetchHardware,
    fetchVMs,
    fetchApps,
    loading,
    errors,
  } = useStore();
  const [searchTerm, setSearchTerm] = useState('');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingNetwork, setEditingNetwork] = useState<Network | null>(null);
  const [formData, setFormData] = useState<NetworkRequest>({
    name: '',
    vlanId: null,
    subnet: null,
    gateway: null,
    color: '#6366f1',
    notes: null,
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Members modal state
  const [managingNetwork, setManagingNetwork] = useState<Network | null>(null);
  const [newMemberType, setNewMemberType] = useState<'Hardware' | 'VM' | 'App'>('Hardware');
  const [newMemberId, setNewMemberId] = useState<string>('');
  const [newMemberIp, setNewMemberIp] = useState<string>('');
  const [editingIpById, setEditingIpById] = useState<Record<number, string>>({});
  const [memberError, setMemberError] = useState<string | null>(null);
  const [memberBusy, setMemberBusy] = useState(false);

  // Subnet IP list modal state
  const [ipModalNetwork, setIpModalNetwork] = useState<Network | null>(null);

  useEffect(() => {
    fetchNetworks();
    fetchNetworkMembers();
    fetchHardware();
    fetchVMs();
    fetchApps();
  }, [fetchNetworks, fetchNetworkMembers, fetchHardware, fetchVMs, fetchApps]);

  const openAddModal = () => {
    setEditingNetwork(null);
    setFormData({ name: '', vlanId: null, subnet: null, gateway: null, color: '#6366f1', notes: null });
    setFormError(null);
    setIsModalOpen(true);
  };

  const openEditModal = (n: Network) => {
    setEditingNetwork(n);
    setFormData({ name: n.name, vlanId: n.vlanId, subnet: n.subnet, gateway: n.gateway, color: n.color ?? '#6366f1', notes: n.notes });
    setFormError(null);
    setIsModalOpen(true);
  };

  const closeModal = () => { setIsModalOpen(false); setEditingNetwork(null); setFormError(null); };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: name === 'vlanId'
        ? value === '' ? null : parseInt(value, 10)
        : value === '' ? null : value,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim()) { setFormError('Name is required'); return; }
    setSubmitting(true);
    setFormError(null);
    try {
      if (editingNetwork) {
        await apiService.updateNetwork(editingNetwork.id, formData);
      } else {
        await apiService.createNetwork(formData);
      }
      await fetchNetworks();
      closeModal();
    } catch (err: unknown) {
      setFormError(getErrorMessage(err, 'Operation failed.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: number, name: string) => {
    if (window.confirm(`Delete network "${name}"? This will also remove all member associations.`)) {
      try {
        await apiService.deleteNetwork(id);
        await Promise.all([fetchNetworks(), fetchNetworkMembers()]);
      }
      catch (err: unknown) { alert(getErrorMessage(err, 'Failed to delete.')); }
    }
  };

  const openMembersModal = (n: Network) => {
    setManagingNetwork(n);
    setNewMemberType('Hardware');
    setNewMemberId('');
    setNewMemberIp('');
    setMemberError(null);
    const initialIps: Record<number, string> = {};
    networkMembers
      .filter(m => m.networkId === n.id)
      .forEach(m => { initialIps[m.id] = m.ipOnNetwork ?? ''; });
    setEditingIpById(initialIps);
  };

  const closeMembersModal = () => {
    setManagingNetwork(null);
    setMemberError(null);
  };

  const resolveMemberName = (memberType: string, memberId: number): string => {
    const t = memberType.toLowerCase();
    if (t === 'hardware') return hardware.find(h => h.id === memberId)?.name ?? `Hardware #${memberId}`;
    if (t === 'vm') return vms.find(v => v.id === memberId)?.name ?? `VM #${memberId}`;
    if (t === 'app') return apps.find(a => a.id === memberId)?.name ?? `App #${memberId}`;
    return `${memberType} #${memberId}`;
  };

  const getCandidateEntities = (networkId: number, memberType: 'Hardware' | 'VM' | 'App') => {
    const existingIds = new Set(
      networkMembers
        .filter(m => m.networkId === networkId && m.memberType.toLowerCase() === memberType.toLowerCase())
        .map(m => m.memberId)
    );
    if (memberType === 'Hardware') return hardware.filter(h => !existingIds.has(h.id));
    if (memberType === 'VM') return vms.filter(v => !existingIds.has(v.id));
    return apps.filter(a => !existingIds.has(a.id));
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!managingNetwork) return;
    const targetId = parseInt(newMemberId, 10);
    if (!targetId) { setMemberError('Select a host, VM, or app to add.'); return; }
    setMemberBusy(true);
    setMemberError(null);
    try {
      const trimmedIp = newMemberIp.trim();
      await apiService.createNetworkMember({
        networkId: managingNetwork.id,
        memberType: newMemberType,
        memberId: targetId,
        ipOnNetwork: trimmedIp === '' ? null : trimmedIp,
      });
      await fetchNetworkMembers();
      setNewMemberId('');
      setNewMemberIp('');
    } catch (err: unknown) {
      setMemberError(getErrorMessage(err, 'Failed to add member.'));
    } finally {
      setMemberBusy(false);
    }
  };

  const handleSaveMemberIp = async (member: NetworkMember) => {
    setMemberBusy(true);
    setMemberError(null);
    try {
      const trimmedIp = (editingIpById[member.id] ?? '').trim();
      await apiService.updateNetworkMember(member.id, {
        networkId: member.networkId,
        memberType: member.memberType,
        memberId: member.memberId,
        ipOnNetwork: trimmedIp === '' ? null : trimmedIp,
      });
      await fetchNetworkMembers();
    } catch (err: unknown) {
      setMemberError(getErrorMessage(err, 'Failed to update member IP.'));
    } finally {
      setMemberBusy(false);
    }
  };

  const handleRemoveMember = async (id: number) => {
    setMemberBusy(true);
    setMemberError(null);
    try {
      await apiService.deleteNetworkMember(id);
      await fetchNetworkMembers();
    } catch (err: unknown) {
      setMemberError(getErrorMessage(err, 'Failed to remove member.'));
    } finally {
      setMemberBusy(false);
    }
  };

  const filtered = networks.filter(n =>
    n.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (n.subnet ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
    (n.gateway ?? '').toLowerCase().includes(searchTerm.toLowerCase())
  );

  const vlanCount = networks.filter(n => n.vlanId != null).length;

  return (
    <div>
      <div className="page-header">
        <div className="page-title">
          <h1>Networks &amp; VLANs</h1>
          <p>Document subnets, VLAN assignments, gateways, and network routing configurations.</p>
        </div>
        <button className="btn btn-primary" onClick={openAddModal}>
          <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
          </svg>
          Add Network
        </button>
      </div>

      <div className="dashboard-grid">
        <div className="card stat-card">
          <div className="stat-icon">🔌</div>
          <div className="stat-info">
            <div className="stat-value">{networks.length}</div>
            <div className="stat-label">Total Networks</div>
          </div>
        </div>
        <div className="card stat-card">
          <div className="stat-icon">🏷️</div>
          <div className="stat-info">
            <div className="stat-value">{vlanCount}</div>
            <div className="stat-label">VLAN Segments</div>
          </div>
        </div>
        <div className="card stat-card">
          <div className="stat-icon">🌐</div>
          <div className="stat-info">
            <div className="stat-value">{networks.filter(n => n.gateway).length}</div>
            <div className="stat-label">Routed Networks</div>
          </div>
        </div>
      </div>

      <div className="mb-4">
        <div className="search-container">
          <svg className="search-icon" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <input type="text" placeholder="Search by name, subnet, gateway..." className="search-input" value={searchTerm} onChange={e => setSearchTerm(e.target.value)} />
        </div>
      </div>

      {errors['networks'] && (
        <div style={{ backgroundColor: 'rgba(239,68,68,0.1)', border: '1px solid var(--accent-danger)', padding: '1rem', borderRadius: 'var(--radius-md)', marginBottom: '1.5rem', color: 'var(--accent-danger)' }}>
          <strong>Error: </strong>{errors['networks']}
        </div>
      )}

      {loading['networks'] && networks.length === 0 ? (
        <div className="flex-center" style={{ padding: '3rem', color: 'var(--text-secondary)' }}>
          <div style={{ border: '3px solid var(--border-color)', borderTop: '3px solid var(--accent-primary)', borderRadius: '50%', width: '30px', height: '30px', animation: 'spin 1s linear infinite', marginRight: '1rem' }} />
          Loading networks...
          <style>{`@keyframes spin{0%{transform:rotate(0)}100%{transform:rotate(360deg)}}`}</style>
        </div>
      ) : filtered.length === 0 ? (
        <div className="card flex-center" style={{ padding: '4rem', flexDirection: 'column', color: 'var(--text-secondary)' }}>
          <span style={{ fontSize: '2.5rem', marginBottom: '1rem' }}>🔌</span>
          <h3>No Networks Found</h3>
          <p style={{ marginTop: '0.25rem' }}>{searchTerm ? 'No results match your query.' : 'Define your first network subnet or VLAN.'}</p>
          {!searchTerm && <button className="btn btn-primary mt-4" onClick={openAddModal}>Add Network</button>}
        </div>
      ) : (
        <div className="table-container">
          <table>
            <thead>
              <tr>
                <th>Network Name</th>
                <th>VLAN ID</th>
                <th>Subnet</th>
                <th>Gateway</th>
                <th>Members</th>
                <th>Colour Tag</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(n => (
                <tr key={n.id}>
                  <td style={{ fontWeight: 600, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                    <span style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: n.color ?? '#6366f1', display: 'inline-block', flexShrink: 0 }} />
                    {n.name}
                  </td>
                  <td>
                    {n.vlanId != null
                      ? <span className="badge badge-info">VLAN {n.vlanId}</span>
                      : <span style={{ color: 'var(--text-muted)' }}>—</span>}
                  </td>
                  <td style={{ fontFamily: 'var(--font-mono)' }}>{n.subnet || '—'}</td>
                  <td style={{ fontFamily: 'var(--font-mono)' }}>{n.gateway || '—'}</td>
                  <td>
                    {(() => {
                      const count = networkMembers.filter(m => m.networkId === n.id).length;
                      return (
                        <button
                          type="button"
                          className="badge badge-info"
                          style={{ cursor: 'pointer', border: 'none' }}
                          onClick={() => openMembersModal(n)}
                          title="Manage network members"
                        >
                          {count} {count === 1 ? 'member' : 'members'}
                        </button>
                      );
                    })()}
                  </td>
                  <td>
                    {n.color
                      ? (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <span style={{ width: '20px', height: '20px', borderRadius: '4px', backgroundColor: n.color, border: '1px solid var(--border-color)', display: 'inline-block' }} />
                          <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.8rem', color: 'var(--text-muted)' }}>{n.color}</span>
                        </div>
                      ) : <span style={{ color: 'var(--text-muted)' }}>—</span>}
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    <div style={{ display: 'inline-flex', gap: '0.5rem' }}>
                      <button className="btn btn-secondary btn-xs" onClick={() => setIpModalNetwork(n)}>IPs</button>
                      <button className="btn btn-secondary btn-xs" onClick={() => openMembersModal(n)}>Members</button>
                      <button className="btn btn-secondary btn-xs" onClick={() => openEditModal(n)}>Edit</button>
                      <button className="btn btn-danger btn-xs" onClick={() => handleDelete(n.id, n.name)}>Delete</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {isModalOpen && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header">
              <h2 className="modal-title">{editingNetwork ? 'Edit Network' : 'Add Network'}</h2>
              <button className="modal-close" onClick={closeModal}>&times;</button>
            </div>
            <form onSubmit={handleSubmit}>
              <div className="modal-body">
                {formError && (
                  <div style={{ backgroundColor: 'rgba(239,68,68,0.1)', border: '1px solid var(--accent-danger)', padding: '0.75rem', borderRadius: 'var(--radius-sm)', marginBottom: '1rem', color: 'var(--accent-danger)', fontSize: '0.9rem' }}>
                    {formError}
                  </div>
                )}

                <div className="form-group">
                  <label>Network Name *</label>
                  <input type="text" name="name" className="form-control" value={formData.name} onChange={handleInputChange} required placeholder="e.g. LAN, IoT, Management, DMZ" />
                </div>

                <div className="grid-2" style={{ gap: '1rem' }}>
                  <div className="form-group">
                    <label>Subnet (CIDR)</label>
                    <input type="text" name="subnet" className="form-control" value={formData.subnet ?? ''} onChange={handleInputChange} placeholder="192.168.1.0/24" />
                  </div>
                  <div className="form-group">
                    <label>Gateway IP</label>
                    <input type="text" name="gateway" className="form-control" value={formData.gateway ?? ''} onChange={handleInputChange} placeholder="192.168.1.1" />
                  </div>
                </div>

                <div className="form-group">
                  <label>VLAN ID</label>
                  <input type="number" name="vlanId" className="form-control" value={formData.vlanId ?? ''} onChange={handleInputChange} min={1} max={4094} placeholder="e.g. 10, 20, 100" />
                </div>

                {/* Color Picker */}
                <div className="form-group">
                  <label>Diagram Colour Tag</label>
                  <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.5rem' }}>
                    {PRESET_COLORS.map(c => (
                      <button
                        key={c.value}
                        type="button"
                        title={c.label}
                        onClick={() => setFormData(prev => ({ ...prev, color: c.value }))}
                        style={{
                          width: '28px',
                          height: '28px',
                          borderRadius: '50%',
                          backgroundColor: c.value,
                          border: formData.color === c.value ? '3px solid white' : '2px solid var(--border-color)',
                          cursor: 'pointer',
                          boxShadow: formData.color === c.value ? `0 0 8px ${c.value}` : 'none',
                          transition: 'all 0.15s ease',
                        }}
                      />
                    ))}
                    <input
                      type="color"
                      name="color"
                      value={formData.color ?? '#6366f1'}
                      onChange={handleInputChange}
                      title="Custom colour"
                      style={{ width: '28px', height: '28px', padding: '1px', borderRadius: '50%', border: '2px solid var(--border-color)', cursor: 'pointer', backgroundColor: 'transparent' }}
                    />
                  </div>
                  <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Used to color-code this network's nodes on the diagram map.</p>
                </div>

                <div className="form-group">
                  <label>Notes</label>
                  <textarea name="notes" className="form-control" value={formData.notes ?? ''} onChange={handleInputChange} placeholder="Firewall rules, DHCP range, purpose..." />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={closeModal} disabled={submitting}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={submitting}>
                  {submitting ? 'Saving...' : editingNetwork ? 'Save Changes' : 'Add Network'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {managingNetwork && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ maxWidth: '640px' }}>
            <div className="modal-header">
              <div>
                <h2 className="modal-title">Members — {managingNetwork.name}</h2>
                <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '0.2rem', fontFamily: 'var(--font-mono)' }}>
                  {managingNetwork.subnet || 'No subnet'}
                  {managingNetwork.vlanId != null ? ` · VLAN ${managingNetwork.vlanId}` : ''}
                </p>
              </div>
              <button className="modal-close" onClick={closeMembersModal}>&times;</button>
            </div>
            <div className="modal-body">
              {memberError && (
                <div style={{ backgroundColor: 'rgba(239,68,68,0.1)', border: '1px solid var(--accent-danger)', padding: '0.75rem', borderRadius: 'var(--radius-sm)', marginBottom: '1rem', color: 'var(--accent-danger)', fontSize: '0.9rem' }}>
                  {memberError}
                </div>
              )}

              <form onSubmit={handleAddMember} style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '1.25rem' }}>
                <select
                  className="form-control"
                  aria-label="Member type"
                  value={newMemberType}
                  onChange={e => {
                    setNewMemberType(e.target.value as 'Hardware' | 'VM' | 'App');
                    setNewMemberId('');
                  }}
                  disabled={memberBusy}
                  style={{ width: '125px' }}
                >
                  <option value="Hardware">Hardware</option>
                  <option value="VM">VM</option>
                  <option value="App">App</option>
                </select>
                <select
                  className="form-control"
                  aria-label="Target entity"
                  value={newMemberId}
                  onChange={e => setNewMemberId(e.target.value)}
                  disabled={memberBusy}
                  style={{ flex: 1, minWidth: '170px' }}
                >
                  <option value="">— Select {newMemberType} —</option>
                  {getCandidateEntities(managingNetwork.id, newMemberType).map(item => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  className="form-control"
                  aria-label="IP on network"
                  placeholder="IP (e.g. 10.0.10.10)"
                  value={newMemberIp}
                  onChange={e => setNewMemberIp(e.target.value)}
                  disabled={memberBusy}
                  style={{ width: '160px', fontFamily: 'var(--font-mono)' }}
                />
                <button type="submit" className="btn btn-primary" disabled={memberBusy || !newMemberId}>
                  Add
                </button>
              </form>

              {(() => {
                const membersForNetwork = networkMembers.filter(m => m.networkId === managingNetwork.id);
                if (membersForNetwork.length === 0) {
                  return (
                    <p style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '1.5rem 0' }}>
                      No members attached to this network yet.
                    </p>
                  );
                }
                return (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    {membersForNetwork.map(m => {
                      const currentDraft = editingIpById[m.id] ?? m.ipOnNetwork ?? '';
                      const isDirty = currentDraft.trim() !== (m.ipOnNetwork ?? '');
                      return (
                        <div
                          key={m.id}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.6rem',
                            padding: '0.55rem 0.75rem',
                            borderRadius: 'var(--radius-sm)',
                            border: '1px solid var(--border-color)',
                            backgroundColor: 'rgba(255,255,255,0.02)',
                          }}
                        >
                          <span className="badge badge-info">{m.memberType}</span>
                          <span style={{ fontWeight: 600, flex: 1 }}>
                            {resolveMemberName(m.memberType, m.memberId)}
                          </span>
                          <input
                            type="text"
                            className="form-control"
                            aria-label={`IP for ${resolveMemberName(m.memberType, m.memberId)}`}
                            placeholder="No IP"
                            value={currentDraft}
                            onChange={e => setEditingIpById(prev => ({ ...prev, [m.id]: e.target.value }))}
                            disabled={memberBusy}
                            style={{ width: '150px', fontFamily: 'var(--font-mono)', fontSize: '0.85rem' }}
                          />
                          {isDirty && (
                            <button
                              type="button"
                              className="btn btn-primary btn-xs"
                              onClick={() => handleSaveMemberIp(m)}
                              disabled={memberBusy}
                            >
                              Save
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn btn-danger btn-xs"
                            onClick={() => handleRemoveMember(m.id)}
                            disabled={memberBusy}
                          >
                            Remove
                          </button>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={closeMembersModal}>Close</button>
            </div>
          </div>
        </div>
      )}

      {ipModalNetwork && (
        <SubnetIpModal
          network={ipModalNetwork}
          networkMembers={networkMembers}
          hardware={hardware}
          vms={vms}
          apps={apps}
          onClose={() => setIpModalNetwork(null)}
          onAssigned={fetchNetworkMembers}
        />
      )}
    </div>
  );
};

export default Networks;
