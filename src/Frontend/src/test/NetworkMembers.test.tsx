import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import { NetworkBadges, EntityNetworkManager } from '../components/EntityNetworkLinks';
import { apiService } from '../api/client';
import { Network, NetworkMember } from '../api/types';

const sampleNetworks: Network[] = [
  {
    id: 1,
    name: 'LAN',
    vlanId: 10,
    subnet: '10.0.10.0/24',
    gateway: '10.0.10.1',
    color: '#6366f1',
    notes: null,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
  {
    id: 2,
    name: 'Storage',
    vlanId: 30,
    subnet: '10.0.30.0/24',
    gateway: null,
    color: '#10b981',
    notes: null,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
];

const sampleMembers: NetworkMember[] = [
  {
    id: 100,
    networkId: 1,
    memberType: 'Hardware',
    memberId: 5,
    ipOnNetwork: '10.0.10.10',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
];

describe('EntityNetworkLinks', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders color-coded network badges for matching entity', () => {
    render(
      <NetworkBadges
        memberType="Hardware"
        memberId={5}
        networks={sampleNetworks}
        networkMembers={sampleMembers}
      />
    );

    expect(screen.getByText('LAN')).toBeInTheDocument();
    expect(screen.getByText('· 10.0.10.10')).toBeInTheDocument();
    expect(screen.queryByText('Storage')).not.toBeInTheDocument();
  });

  it('links an unattached network with trimmed IP and removes existing links', async () => {
    const createSpy = vi.spyOn(apiService, 'createNetworkMember').mockResolvedValue({
      id: 101,
      networkId: 2,
      memberType: 'Hardware',
      memberId: 5,
      ipOnNetwork: '10.0.30.10',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    });
    const deleteSpy = vi.spyOn(apiService, 'deleteNetworkMember').mockResolvedValue('Deleted');
    const onChanged = vi.fn().mockResolvedValue(undefined);

    render(
      <EntityNetworkManager
        memberType="Hardware"
        memberId={5}
        networks={sampleNetworks}
        networkMembers={sampleMembers}
        onChanged={onChanged}
      />
    );

    // Only unlinked network ('Storage') is offered in dropdown
    const select = screen.getByLabelText('Select network to link');
    fireEvent.change(select, { target: { value: '2' } });
    fireEvent.change(screen.getByLabelText('IP on network'), { target: { value: ' 10.0.30.10 ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Link' }));

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith({
        networkId: 2,
        memberType: 'Hardware',
        memberId: 5,
        ipOnNetwork: '10.0.30.10',
      });
      expect(onChanged).toHaveBeenCalledTimes(1);
    });

    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));

    await waitFor(() => {
      expect(deleteSpy).toHaveBeenCalledWith(100);
      expect(onChanged).toHaveBeenCalledTimes(2);
    });
  });
});
