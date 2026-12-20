import React, { useState } from 'react';
import { apiService } from '../api/client';
import { Network, NetworkMember } from '../api/types';
import { getErrorMessage } from '../utils/errors';

interface NetworkBadgesProps {
  memberType: 'Hardware' | 'VM' | 'App';
  memberId: number;
  networks: Network[];
  networkMembers: NetworkMember[];
}

/**
 * Renders color-coded network membership pills (with optional IP) for an inventory entity.
 */
export const NetworkBadges: React.FC<NetworkBadgesProps> = ({
  memberType,
  memberId,
  networks,
  networkMembers,
}) => {
  const links = networkMembers.filter(
    m => m.memberType.toLowerCase() === memberType.toLowerCase() && m.memberId === memberId
  );
  if (links.length === 0) return null;

  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginTop: '0.35rem' }}>
      {links.map(link => {
        const net = networks.find(n => n.id === link.networkId);
        if (!net) return null;
        const color = net.color ?? '#6366f1';
        return (
          <span
            key={link.id}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.3rem',
              padding: '0.12rem 0.45rem',
              borderRadius: '999px',
              fontSize: '0.72rem',
              fontFamily: 'var(--font-mono)',
              backgroundColor: 'rgba(255, 255, 255, 0.05)',
              border: `1px solid ${color}`,
              color: 'var(--text-primary)',
            }}
          >
            <span
              style={{
                width: '7px',
                height: '7px',
                borderRadius: '50%',
                backgroundColor: color,
                flexShrink: 0,
              }}
            />
            <span>{net.name}</span>
            {link.ipOnNetwork && (
              <span style={{ color: 'var(--text-muted)' }}>· {link.ipOnNetwork}</span>
            )}
          </span>
        );
      })}
    </div>
  );
};

interface EntityNetworkManagerProps {
  memberType: 'Hardware' | 'VM' | 'App';
  memberId: number;
  networks: Network[];
  networkMembers: NetworkMember[];
  onChanged: () => Promise<void>;
}

/**
 * Inline manager for attaching/detaching networks and assigning per-network IPs
 * inside an entity's Edit modal (kept form-free to avoid nested HTML forms).
 */
export const EntityNetworkManager: React.FC<EntityNetworkManagerProps> = ({
  memberType,
  memberId,
  networks,
  networkMembers,
  onChanged,
}) => {
  const [selectedNetworkId, setSelectedNetworkId] = useState<string>('');
  const [ipOnNetwork, setIpOnNetwork] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const currentLinks = networkMembers.filter(
    m => m.memberType.toLowerCase() === memberType.toLowerCase() && m.memberId === memberId
  );
  const linkedNetworkIds = new Set(currentLinks.map(l => l.networkId));
  const availableNetworks = networks.filter(n => !linkedNetworkIds.has(n.id));

  const handleAdd = async () => {
    const netId = parseInt(selectedNetworkId, 10);
    if (!netId) return;
    setBusy(true);
    setError(null);
    try {
      const trimmedIp = ipOnNetwork.trim();
      await apiService.createNetworkMember({
        networkId: netId,
        memberType,
        memberId,
        ipOnNetwork: trimmedIp === '' ? null : trimmedIp,
      });
      await onChanged();
      setSelectedNetworkId('');
      setIpOnNetwork('');
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Failed to link network.'));
    } finally {
      setBusy(false);
    }
  };

  const handleRemove = async (id: number) => {
    setBusy(true);
    setError(null);
    try {
      await apiService.deleteNetworkMember(id);
      await onChanged();
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Failed to remove network link.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ marginTop: '1.25rem', paddingTop: '1rem', borderTop: '1px solid var(--border-color)' }}>
      <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.5rem' }}>
        Network Memberships
      </label>

      {error && (
        <div style={{ color: 'var(--accent-danger)', fontSize: '0.85rem', marginBottom: '0.5rem' }}>
          {error}
        </div>
      )}

      {currentLinks.length > 0 ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', marginBottom: '0.75rem' }}>
          {currentLinks.map(link => {
            const net = networks.find(n => n.id === link.networkId);
            return (
              <div
                key={link.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '0.4rem 0.65rem',
                  borderRadius: 'var(--radius-sm)',
                  backgroundColor: 'rgba(255, 255, 255, 0.03)',
                  border: '1px solid var(--border-color)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <span
                    style={{
                      width: '8px',
                      height: '8px',
                      borderRadius: '50%',
                      backgroundColor: net?.color ?? '#6366f1',
                    }}
                  />
                  <span style={{ fontWeight: 500 }}>{net?.name ?? `Network #${link.networkId}`}</span>
                  {link.ipOnNetwork && (
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                      {link.ipOnNetwork}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  className="btn btn-danger btn-xs"
                  onClick={() => handleRemove(link.id)}
                  disabled={busy}
                >
                  Remove
                </button>
              </div>
            );
          })}
        </div>
      ) : (
        <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '0.75rem' }}>
          Not linked to any networks yet.
        </p>
      )}

      {availableNetworks.length > 0 && (
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          <select
            className="form-control"
            aria-label="Select network to link"
            value={selectedNetworkId}
            onChange={e => setSelectedNetworkId(e.target.value)}
            disabled={busy}
            style={{ flex: 1 }}
          >
            <option value="">— Link a network —</option>
            {availableNetworks.map(n => (
              <option key={n.id} value={n.id}>
                {n.name}{n.subnet ? ` (${n.subnet})` : ''}
              </option>
            ))}
          </select>
          <input
            type="text"
            className="form-control"
            aria-label="IP on network"
            placeholder="IP (optional)"
            value={ipOnNetwork}
            onChange={e => setIpOnNetwork(e.target.value)}
            disabled={busy}
            style={{ width: '150px', fontFamily: 'var(--font-mono)' }}
          />
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleAdd}
            disabled={busy || !selectedNetworkId}
          >
            Link
          </button>
        </div>
      )}
    </div>
  );
};
