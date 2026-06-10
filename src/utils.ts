/**
 * Utility helpers for move-insight.
 */

import { Network, NETWORK_URLS } from './types.js';

/** Regex for a valid Aptos address (0x-prefixed hex, 1–64 hex chars) */
const ADDRESS_RE = /^0x[0-9a-fA-F]{1,64}$/;

/** Validate an Aptos address and return a normalized lower-case version. */
export function validateAddress(addr: string): string {
  const trimmed = addr.trim();
  if (!ADDRESS_RE.test(trimmed)) {
    throw new Error(
      `Invalid Aptos address: "${addr}". Expected 0x-prefixed hex string (e.g. 0x1).`
    );
  }
  return trimmed.toLowerCase();
}

/** Resolve a network string to its REST API base URL. */
export function resolveNetworkUrl(network?: Network, rpcUrl?: string): string {
  if (rpcUrl) {
    // strip trailing slash
    return rpcUrl.replace(/\/+$/, '');
  }
  const n = network ?? 'devnet';
  const url = NETWORK_URLS[n];
  if (!url) {
    throw new Error(
      `Unknown network: "${n}". Valid options: ${Object.keys(NETWORK_URLS).join(', ')}`
    );
  }
  return url;
}

/** Normalize a Move type string into a more readable form. */
export function normalizeMoveType(typeStr: string): string {
  // Strip full address paths for known core types
  let t = typeStr;
  // Replace 0x1::*:: prefix with just the module:: type
  t = t.replace(/^0x1::/g, '');
  // Replace other long addresses with {addr} shorthand
  t = t.replace(/0x[0-9a-f]{40,}/gi, '{addr}');
  // Generic type parameters
  t = t.replace(/<([^>]+)>/g, (_, inner) => {
    const parsed = inner.split(',').map((s: string) => normalizeMoveType(s.trim()));
    return `<${parsed.join(', ')}>`;
  });
  return t;
}

/** Format a module address for display (shorten if possible). */
export function formatAddress(addr: string): string {
  if (addr === '0x1') return addr;
  if (addr.startsWith('0x') && addr.length > 10) {
    return `${addr.slice(0, 8)}...${addr.slice(-4)}`;
  }
  return addr;
}
