import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import { SubnetIpModal } from '../components/SubnetIpModal';
import { apiService } from '../api/client';
import { Hardware, Network, NetworkMember } from '../api/types';

const network: Network = {
  id: 1,
  name: 'Lab',
  vlanId: 10,
  subnet: '10.0.10.0/30', // usable: 10.0.10.1, 10.0.10.2
  gateway: '10.0.10.1',
  color: '#6366f1',
  notes: null,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
};

const hardwareList: Hardware[] = [
  {
    id: 7,
    name: 'pve-01',
    hostname: 'pve01.local',
    ipAddress: null,
    macAddress: null,
    cpu: null,
    ramGb: null,
    os: null,
    make: null,
    model: null,
    serialNumber: null,
    location: null,
    notes: null,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
];

describe('SubnetIpModal', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shows used gateway and available host IPs and supports quick-assign', async () => {
    const createSpy = vi.spyOn(apiService, 'createNetworkMember').mockResolvedValue({
      id: 1,
      networkId: 1,
      memberType: 'Hardware',
      memberId: 7,
      ipOnNetwork: '10.0.10.2',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    });
    const onAssigned = vi.fn().mockResolvedValue(undefined);
    const members: NetworkMember[] = [];

    render(
      <SubnetIpModal
        network={network}
        networkMembers={members}
        hardware={hardwareList}
        vms={[]}
        apps={[]}
        onClose={vi.fn()}
        onAssigned={onAssigned}
      />
    );

    expect(screen.getByText('Total Usable: 2')).toBeInTheDocument();
    expect(screen.getByText('Used: 1 (50%)')).toBeInTheDocument();
    expect(screen.getByText('Available: 1')).toBeInTheDocument();
    expect(screen.getByText('10.0.10.0')).toBeInTheDocument();
    expect(screen.getByText('Network Address')).toBeInTheDocument();
    expect(screen.getByText('10.0.10.1')).toBeInTheDocument();
    expect(screen.getByText('10.0.10.2')).toBeInTheDocument();
    expect(screen.getByText('10.0.10.3')).toBeInTheDocument();
    expect(screen.getByText('Broadcast Address')).toBeInTheDocument();
    expect(screen.getByText('Gateway: Network Gateway')).toBeInTheDocument();

    // Filter to Available only
    fireEvent.click(screen.getByRole('button', { name: 'Available' }));
    expect(screen.queryByText('10.0.10.1')).not.toBeInTheDocument();
    expect(screen.getByText('10.0.10.2')).toBeInTheDocument();

    // Quick-assign 10.0.10.2 to pve-01
    fireEvent.click(screen.getByRole('button', { name: 'Assign' }));
    fireEvent.change(screen.getByLabelText('Assign target entity'), { target: { value: '7' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith({
        networkId: 1,
        memberType: 'Hardware',
        memberId: 7,
        ipOnNetwork: '10.0.10.2',
      });
      expect(onAssigned).toHaveBeenCalledTimes(1);
    });
  });
});
