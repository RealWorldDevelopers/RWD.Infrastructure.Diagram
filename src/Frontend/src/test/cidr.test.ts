import { enumerateSubnetIps, getReservedRole, intToIp, ipToInt, isIpInCidr, parseCidr } from '../utils/cidr';

describe('cidr utility', () => {
  it('converts between dotted-quad IPv4 and unsigned 32-bit ints', () => {
    const highIp = '192.168.1.10';
    const num = ipToInt(highIp);
    expect(num).not.toBeNull();
    expect(num!).toBeGreaterThan(0);
    expect(intToIp(num!)).toBe(highIp);

    expect(ipToInt('256.0.0.1')).toBeNull();
    expect(ipToInt('10.0.1')).toBeNull();
    expect(ipToInt('abc.0.0.1')).toBeNull();
  });

  it('parses /24, /30, /31, and /32 CIDR blocks accurately', () => {
    const slash24 = parseCidr('192.168.1.50/24');
    expect(slash24).not.toBeNull();
    expect(slash24!.networkAddress).toBe('192.168.1.0');
    expect(slash24!.broadcastAddress).toBe('192.168.1.255');
    expect(slash24!.totalUsable).toBe(254);

    const slash30 = parseCidr('10.0.0.0/30');
    expect(slash30!.totalUsable).toBe(2);
    expect(slash30!.totalAddresses).toBe(4);
    expect(enumerateSubnetIps(slash30!)).toEqual(['10.0.0.1', '10.0.0.2']);
    expect(enumerateSubnetIps(slash30!, 0, 10, true)).toEqual([
      '10.0.0.0',
      '10.0.0.1',
      '10.0.0.2',
      '10.0.0.3',
    ]);
    expect(getReservedRole('10.0.0.0', slash30!)).toBe('Network Address');
    expect(getReservedRole('10.0.0.3', slash30!)).toBe('Broadcast Address');
    expect(getReservedRole('10.0.0.1', slash30!)).toBeNull();

    const slash31 = parseCidr('10.0.0.0/31');
    expect(slash31!.totalUsable).toBe(2);
    expect(enumerateSubnetIps(slash31!)).toEqual(['10.0.0.0', '10.0.0.1']);

    const slash32 = parseCidr('10.0.0.5/32');
    expect(slash32!.totalUsable).toBe(1);
    expect(enumerateSubnetIps(slash32!)).toEqual(['10.0.0.5']);
  });

  it('returns null for invalid CIDRs and paginates large subnets', () => {
    expect(parseCidr(null)).toBeNull();
    expect(parseCidr('192.168.1.0')).toBeNull();
    expect(parseCidr('192.168.1.0/33')).toBeNull();

    const slash16 = parseCidr('10.20.0.0/16')!;
    expect(slash16.totalUsable).toBe(65534);
    const page = enumerateSubnetIps(slash16, 255, 3);
    expect(page).toEqual(['10.20.1.0', '10.20.1.1', '10.20.1.2']);

    expect(isIpInCidr('10.20.5.5', slash16)).toBe(true);
    expect(isIpInCidr('10.21.0.1', slash16)).toBe(false);
  });
});
