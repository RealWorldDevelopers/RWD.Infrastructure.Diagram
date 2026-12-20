export interface ParsedCidr {
  networkInt: number;
  broadcastInt: number;
  prefix: number;
  firstUsableInt: number;
  lastUsableInt: number;
  totalUsable: number;
  totalAddresses: number;
  networkAddress: string;
  broadcastAddress: string;
}

/**
 * Converts a dotted-quad IPv4 string to an unsigned 32-bit integer, or null if invalid.
 */
export function ipToInt(ip: string): number | null {
  const parts = ip.trim().split('.');
  if (parts.length !== 4) return null;

  let result = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const octet = Number(part);
    if (octet < 0 || octet > 255) return null;
    result = ((result << 8) | octet) >>> 0;
  }
  return result;
}

/**
 * Converts an unsigned 32-bit integer to a dotted-quad IPv4 string.
 */
export function intToIp(num: number): string {
  const u = num >>> 0;
  return [
    (u >>> 24) & 0xff,
    (u >>> 16) & 0xff,
    (u >>> 8) & 0xff,
    u & 0xff,
  ].join('.');
}

/**
 * Parses an IPv4 CIDR string (e.g. "192.168.1.0/24") into usable host bounds.
 */
export function parseCidr(cidr: string | null | undefined): ParsedCidr | null {
  if (!cidr) return null;
  const trimmed = cidr.trim();
  const slashIdx = trimmed.indexOf('/');
  if (slashIdx === -1) return null;

  const ipPart = trimmed.slice(0, slashIdx);
  const prefixPart = trimmed.slice(slashIdx + 1);
  if (!/^\d{1,2}$/.test(prefixPart)) return null;

  const prefix = Number(prefixPart);
  if (prefix < 0 || prefix > 32) return null;

  const ipInt = ipToInt(ipPart);
  if (ipInt === null) return null;

  const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
  const networkInt = (ipInt & mask) >>> 0;
  const broadcastInt = (networkInt | (~mask >>> 0)) >>> 0;

  let firstUsableInt: number;
  let lastUsableInt: number;
  let totalUsable: number;

  if (prefix === 32) {
    firstUsableInt = networkInt;
    lastUsableInt = networkInt;
    totalUsable = 1;
  } else if (prefix === 31) {
    firstUsableInt = networkInt;
    lastUsableInt = broadcastInt;
    totalUsable = 2;
  } else {
    firstUsableInt = (networkInt + 1) >>> 0;
    lastUsableInt = (broadcastInt - 1) >>> 0;
    totalUsable = lastUsableInt >= firstUsableInt ? lastUsableInt - firstUsableInt + 1 : 0;
  }

  return {
    networkInt,
    broadcastInt,
    prefix,
    firstUsableInt,
    lastUsableInt,
    totalUsable,
    totalAddresses: broadcastInt >= networkInt ? broadcastInt - networkInt + 1 : 0,
    networkAddress: intToIp(networkInt),
    broadcastAddress: intToIp(broadcastInt),
  };
}

/**
 * Returns the reserved role for an IPv4 address in subnets <= /30, or null if usable.
 */
export function getReservedRole(
  ip: string,
  parsed: ParsedCidr
): 'Network Address' | 'Broadcast Address' | null {
  if (parsed.prefix >= 31) return null;
  const n = ipToInt(ip);
  if (n === null) return null;
  if (n === parsed.networkInt) return 'Network Address';
  if (n === parsed.broadcastInt) return 'Broadcast Address';
  return null;
}

/**
 * Returns true if the given IPv4 address falls inside the parsed CIDR range.
 */
export function isIpInCidr(ip: string | null | undefined, parsed: ParsedCidr): boolean {
  if (!ip) return false;
  const n = ipToInt(ip);
  if (n === null) return false;
  return n >= parsed.networkInt && n <= parsed.broadcastInt;
}

/**
 * Enumerates a page of IPv4 addresses without materializing large subnets.
 * When includeReserved is true, includes network and broadcast addresses.
 */
export function enumerateSubnetIps(
  parsed: ParsedCidr,
  offset = 0,
  limit = 128,
  includeReserved = false
): string[] {
  const total = includeReserved ? parsed.totalAddresses : parsed.totalUsable;
  const rangeStart = includeReserved ? parsed.networkInt : parsed.firstUsableInt;
  const rangeEnd = includeReserved ? parsed.broadcastInt : parsed.lastUsableInt;

  if (total === 0 || offset < 0 || offset >= total || limit <= 0) {
    return [];
  }

  const start = rangeStart + offset;
  const end = Math.min(rangeEnd, start + limit - 1);
  const ips: string[] = [];
  for (let current = start; current <= end; current++) {
    ips.push(intToIp(current));
  }
  return ips;
}
