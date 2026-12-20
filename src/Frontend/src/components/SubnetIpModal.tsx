import React, { useMemo, useState } from 'react';
import { apiService } from '../api/client';
import { App, Hardware, Network, NetworkMember, VirtualMachine } from '../api/types';
import { enumerateSubnetIps, getReservedRole, ipToInt, isIpInCidr, parseCidr } from '../utils/cidr';
import { getErrorMessage } from '../utils/errors';

const PAGE_SIZE = 128;
const MAX_FULL_SCAN = 4096;

interface IpAssignment {
  source: string;
  label: string;
}

interface SubnetIpModalProps {
  network: Network;
  networkMembers: NetworkMember[];
  hardware: Hardware[];
  vms: VirtualMachine[];
  apps: App[];
  onClose: () => void;
  onAssigned: () => Promise<void>;
}

/**
 * Displays used and available IPv4 host addresses for a network's CIDR subnet,
 * with filtering, pagination, and quick-assign to Hardware/VM/App.
 */
export const SubnetIpModal: React.FC<SubnetIpModalProps> = ({
  network,
  networkMembers,
  hardware,
  vms,
  apps,
  onClose,
  onAssigned,
}) => {
  const [filter, setFilter] = useState<'all' | 'used' | 'available'>('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);

  // Inline quick-assign state
  const [assigningIp, setAssigningIp] = useState<string | null>(null);
  const [assignType, setAssignType] = useState<'Hardware' | 'VM' | 'App'>('Hardware');
  const [assignId, setAssignId] = useState<string>('');
  const [assignBusy, setAssignBusy] = useState(false);
  const [assignError, setAssignError] = useState<string | null>(null);

  const parsed = useMemo(() => parseCidr(network.subnet), [network.subnet]);

  const resolveName = (memberType: string, memberId: number): string => {
    const t = memberType.toLowerCase();
    if (t === 'hardware') return hardware.find(h => h.id === memberId)?.name ?? `Hardware #${memberId}`;
    if (t === 'vm') return vms.find(v => v.id === memberId)?.name ?? `VM #${memberId}`;
    if (t === 'app') return apps.find(a => a.id === memberId)?.name ?? `App #${memberId}`;
    return `${memberType} #${memberId}`;
  };

  const usedByIp = useMemo(() => {
    const map = new Map<string, IpAssignment[]>();
    if (!parsed) return map;

    const addEntry = (ip: string | null | undefined, source: string, label: string) => {
      if (!ip) return;
      const trimmed = ip.trim();
      if (!isIpInCidr(trimmed, parsed)) return;
      const list = map.get(trimmed) ?? [];
      if (!list.some(item => item.source.toLowerCase() === source.toLowerCase() && item.label === label)) {
        list.push({ source, label });
        map.set(trimmed, list);
      }
    };

    if (network.gateway) {
      addEntry(network.gateway, 'Gateway', 'Network Gateway');
    }

    networkMembers
      .filter(m => m.networkId === network.id && m.ipOnNetwork)
      .forEach(m => addEntry(m.ipOnNetwork, m.memberType, resolveName(m.memberType, m.memberId)));

    hardware.forEach(h => addEntry(h.ipAddress, 'Hardware', h.name));
    vms.forEach(v => addEntry(v.ipAddress, 'VM', v.name));
    apps.forEach(a => addEntry(a.ipAddress, 'App', a.name));

    return map;
  }, [parsed, network, networkMembers, hardware, vms, apps]);

  const usedUsableCount = useMemo(() => {
    if (!parsed) return 0;
    let count = 0;
    for (const ip of usedByIp.keys()) {
      const n = ipToInt(ip);
      if (n !== null && n >= parsed.firstUsableInt && n <= parsed.lastUsableInt) {
        count++;
      }
    }
    return count;
  }, [parsed, usedByIp]);

  const { rows, totalMatching } = useMemo(() => {
    if (!parsed) return { rows: [] as string[], totalMatching: 0 };
    const q = search.trim().toLowerCase();

    if (filter === 'used') {
      const sortedUsed = Array.from(usedByIp.keys()).sort((a, b) => (ipToInt(a) ?? 0) - (ipToInt(b) ?? 0));
      const matched = q
        ? sortedUsed.filter(ip => {
            if (ip.toLowerCase().includes(q)) return true;
            const entries = usedByIp.get(ip) ?? [];
            return entries.some(e => e.label.toLowerCase().includes(q) || e.source.toLowerCase().includes(q));
          })
        : sortedUsed;
      return {
        rows: matched.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE),
        totalMatching: matched.length,
      };
    }

    if (filter === 'all' && !q) {
      return {
        rows: enumerateSubnetIps(parsed, page * PAGE_SIZE, PAGE_SIZE, true),
        totalMatching: parsed.totalAddresses,
      };
    }

    // For 'available' or search queries, scan up to MAX_FULL_SCAN addresses
    const includeReserved = filter === 'all';
    const scanLimit = Math.min(includeReserved ? parsed.totalAddresses : parsed.totalUsable, MAX_FULL_SCAN);
    const candidates = enumerateSubnetIps(parsed, 0, scanLimit, includeReserved);
    const matched = candidates.filter(ip => {
      const reservedRole = getReservedRole(ip, parsed);
      const isUsed = usedByIp.has(ip);
      if (filter === 'available' && (isUsed || reservedRole !== null)) return false;
      if (!q) return true;
      if (ip.toLowerCase().includes(q)) return true;
      if (reservedRole && reservedRole.toLowerCase().includes(q)) return true;
      const entries = usedByIp.get(ip) ?? [];
      return entries.some(e => e.label.toLowerCase().includes(q) || e.source.toLowerCase().includes(q));
    });

    return {
      rows: matched.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE),
      totalMatching: matched.length,
    };
  }, [parsed, filter, search, page, usedByIp]);

  const totalPages = Math.max(1, Math.ceil(totalMatching / PAGE_SIZE));

  const getCandidates = (type: 'Hardware' | 'VM' | 'App') => {
    if (type === 'Hardware') return hardware;
    if (type === 'VM') return vms;
    return apps;
  };

  const handleQuickAssign = async (ip: string) => {
    const targetId = parseInt(assignId, 10);
    if (!targetId) {
      setAssignError('Select a target entity to assign.');
      return;
    }
    setAssignBusy(true);
    setAssignError(null);
    try {
      await apiService.createNetworkMember({
        networkId: network.id,
        memberType: assignType,
        memberId: targetId,
        ipOnNetwork: ip,
      });
      await onAssigned();
      setAssigningIp(null);
      setAssignId('');
    } catch (err: unknown) {
      setAssignError(getErrorMessage(err, 'Failed to assign IP.'));
    } finally {
      setAssignBusy(false);
    }
  };

  const availableCount = parsed ? Math.max(0, parsed.totalUsable - usedUsableCount) : 0;
  const usedPct = parsed && parsed.totalUsable > 0
    ? Math.min(100, Math.round((usedUsableCount / parsed.totalUsable) * 100))
    : 0;

  return (
    <div className="modal-overlay">
      <div className="modal-content" style={{ maxWidth: '760px' }}>
        <div className="modal-header">
          <div>
            <h2 className="modal-title">Subnet IP Addresses — {network.name}</h2>
            <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '0.2rem', fontFamily: 'var(--font-mono)' }}>
              {network.subnet || 'No subnet configured'}
              {network.gateway ? ` · GW ${network.gateway}` : ''}
              {network.vlanId != null ? ` · VLAN ${network.vlanId}` : ''}
            </p>
          </div>
          <button className="modal-close" onClick={onClose}>&times;</button>
        </div>

        <div className="modal-body">
          {!parsed ? (
            <div style={{ padding: '2rem 1rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
              <p>This network does not have a valid IPv4 CIDR subnet (e.g. <code>192.168.1.0/24</code>).</p>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginTop: '0.4rem' }}>
                Edit the network and add a CIDR subnet to inspect used and available IP addresses.
              </p>
            </div>
          ) : (
            <>
              {/* Summary Bar */}
              <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', marginBottom: '0.75rem', alignItems: 'center' }}>
                <span className="badge badge-info">Total Usable: {parsed.totalUsable.toLocaleString()}</span>
                <span className="badge badge-warning">Used: {usedUsableCount.toLocaleString()} ({usedPct}%)</span>
                <span className="badge badge-success">Available: {availableCount.toLocaleString()}</span>
              </div>

              <div style={{ height: '6px', borderRadius: '999px', backgroundColor: 'rgba(255,255,255,0.08)', overflow: 'hidden', marginBottom: '1rem' }}>
                <div style={{ width: `${usedPct}%`, height: '100%', backgroundColor: usedPct > 85 ? 'var(--accent-danger)' : 'var(--accent-primary)', transition: 'width 0.2s ease' }} />
              </div>

              {parsed.totalUsable > MAX_FULL_SCAN && (filter === 'available' || search.trim() !== '') && (
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '0.75rem' }}>
                  Large subnet detected (/{parsed.prefix}). Filtering/searching scans the first {MAX_FULL_SCAN.toLocaleString()} host addresses.
                </div>
              )}

              {/* Filter & Search Controls */}
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '1rem', alignItems: 'center' }}>
                {(['all', 'used', 'available'] as const).map(tab => (
                  <button
                    key={tab}
                    type="button"
                    className={`btn btn-xs ${filter === tab ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => { setFilter(tab); setPage(0); }}
                  >
                    {tab === 'all' ? 'All' : tab === 'used' ? 'Used' : 'Available'}
                  </button>
                ))}
                <input
                  type="text"
                  className="form-control"
                  placeholder="Filter by IP or host name..."
                  value={search}
                  onChange={e => { setSearch(e.target.value); setPage(0); }}
                  style={{ flex: 1, minWidth: '180px' }}
                />
              </div>

              {assignError && (
                <div style={{ backgroundColor: 'rgba(239,68,68,0.1)', border: '1px solid var(--accent-danger)', padding: '0.6rem 0.75rem', borderRadius: 'var(--radius-sm)', marginBottom: '0.75rem', color: 'var(--accent-danger)', fontSize: '0.85rem' }}>
                  {assignError}
                </div>
              )}

              {/* IP Table */}
              <div style={{ maxHeight: '380px', overflowY: 'auto', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-sm)' }}>
                <table>
                  <thead>
                    <tr>
                      <th>IP Address</th>
                      <th>Status</th>
                      <th>Assigned To</th>
                      <th style={{ textAlign: 'right' }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.length === 0 ? (
                      <tr>
                        <td colSpan={4} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '1.5rem' }}>
                          No matching IP addresses found.
                        </td>
                      </tr>
                    ) : (
                      rows.map(ip => {
                        const reservedRole = parsed ? getReservedRole(ip, parsed) : null;
                        const assignments = usedByIp.get(ip) ?? [];
                        const isUsed = assignments.length > 0;
                        const isAssigning = assigningIp === ip;

                        return (
                          <tr key={ip}>
                            <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 600 }}>{ip}</td>
                            <td>
                              {reservedRole ? (
                                <span className="badge badge-info">Reserved</span>
                              ) : isUsed ? (
                                <span className="badge badge-warning">Used</span>
                              ) : (
                                <span className="badge badge-success">Available</span>
                              )}
                            </td>
                            <td>
                              {reservedRole ? (
                                <span className="badge badge-info">{reservedRole}</span>
                              ) : isUsed ? (
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                                  {assignments.map((a, idx) => (
                                    <span key={`${a.source}-${a.label}-${idx}`} className="badge badge-info">
                                      {a.source}: {a.label}
                                    </span>
                                  ))}
                                </div>
                              ) : (
                                <span style={{ color: 'var(--text-muted)' }}>—</span>
                              )}
                            </td>
                            <td style={{ textAlign: 'right' }}>
                              {!reservedRole && !isUsed && !isAssigning && (
                                <button
                                  type="button"
                                  className="btn btn-secondary btn-xs"
                                  onClick={() => {
                                    setAssigningIp(ip);
                                    setAssignType('Hardware');
                                    setAssignId('');
                                    setAssignError(null);
                                  }}
                                >
                                  Assign
                                </button>
                              )}
                              {isAssigning && (
                                <div style={{ display: 'inline-flex', gap: '0.35rem', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                                  <select
                                    className="form-control"
                                    aria-label="Assign member type"
                                    value={assignType}
                                    onChange={e => { setAssignType(e.target.value as 'Hardware' | 'VM' | 'App'); setAssignId(''); }}
                                    disabled={assignBusy}
                                    style={{ width: '95px', padding: '0.2rem 0.4rem', fontSize: '0.8rem' }}
                                  >
                                    <option value="Hardware">Hardware</option>
                                    <option value="VM">VM</option>
                                    <option value="App">App</option>
                                  </select>
                                  <select
                                    className="form-control"
                                    aria-label="Assign target entity"
                                    value={assignId}
                                    onChange={e => setAssignId(e.target.value)}
                                    disabled={assignBusy}
                                    style={{ width: '140px', padding: '0.2rem 0.4rem', fontSize: '0.8rem' }}
                                  >
                                    <option value="">— Select —</option>
                                    {getCandidates(assignType).map(item => (
                                      <option key={item.id} value={item.id}>{item.name}</option>
                                    ))}
                                  </select>
                                  <button
                                    type="button"
                                    className="btn btn-primary btn-xs"
                                    onClick={() => handleQuickAssign(ip)}
                                    disabled={assignBusy || !assignId}
                                  >
                                    Save
                                  </button>
                                  <button
                                    type="button"
                                    className="btn btn-secondary btn-xs"
                                    onClick={() => setAssigningIp(null)}
                                    disabled={assignBusy}
                                  >
                                    Cancel
                                  </button>
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              {totalPages > 1 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.75rem' }}>
                  <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                    Page {page + 1} of {totalPages} ({totalMatching.toLocaleString()} hosts)
                  </span>
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-xs"
                      disabled={page === 0}
                      onClick={() => setPage(p => Math.max(0, p - 1))}
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-xs"
                      disabled={page + 1 >= totalPages}
                      onClick={() => setPage(p => Math.min(totalPages - 1, p + 1))}
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
};
