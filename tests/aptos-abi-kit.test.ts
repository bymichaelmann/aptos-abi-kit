/**
 * Unit tests for aptos-abi-kit core modules.
 *
 * Covers: runtime.ts (coerceArgs, decodeValue), validate.ts (validateCall),
 * payload.ts (buildEntryPayload), and existing utils/decoder tests.
 */

import { describe, it, expect } from 'vitest';
import { validateAddress, resolveNetworkUrl, normalizeMoveType, formatAddress } from '../src/utils.js';
import { decodeModuleAbi } from '../src/decoder.js';
import { coerceArgs, decodeValue } from '../src/runtime.js';
import { validateCall } from '../src/validate.js';
import { buildEntryPayload } from '../src/payload.js';
import { DecodedModule, MoveFunction, MoveStruct, MoveError } from '../src/types.js';

// ──── Utils Tests (kept from original) ────

describe('validateAddress', () => {
  it('accepts 0x1', () => {
    expect(validateAddress('0x1')).toBe('0x1');
  });

  it('accepts full 64-char hex address', () => {
    const addr = '0x' + 'a'.repeat(64);
    expect(validateAddress(addr)).toBe(addr.toLowerCase());
  });

  it('rejects missing 0x prefix', () => {
    expect(() => validateAddress('123')).toThrow('Invalid Aptos address');
  });

  it('rejects empty string', () => {
    expect(() => validateAddress('')).toThrow('Invalid Aptos address');
  });

  it('normalizes to lowercase', () => {
    expect(validateAddress('0xABC')).toBe('0xabc');
  });
});

describe('resolveNetworkUrl', () => {
  it('returns mainnet URL', () => {
    expect(resolveNetworkUrl('mainnet')).toBe('https://api.mainnet.aptoslabs.com');
  });

  it('returns devnet URL by default', () => {
    expect(resolveNetworkUrl()).toBe('https://api.devnet.aptoslabs.com');
  });

  it('uses custom RPC URL when provided', () => {
    expect(resolveNetworkUrl('mainnet', 'http://localhost:8080')).toBe('http://localhost:8080');
  });

  it('strips trailing slash from custom URL', () => {
    expect(resolveNetworkUrl('devnet', 'http://localhost:8080/')).toBe('http://localhost:8080');
  });

  it('throws for unknown network', () => {
    expect(() => resolveNetworkUrl('unknown' as any)).toThrow('Unknown network');
  });
});

describe('normalizeMoveType', () => {
  it('replaces 0x1:: prefix', () => {
    expect(normalizeMoveType('0x1::string::String')).toBe('string::String');
  });

  it('replaces long addresses with {addr}', () => {
    const longAddr = '0x' + 'a'.repeat(64) + '::my_module::MyStruct';
    expect(normalizeMoveType(longAddr)).toBe('{addr}::my_module::MyStruct');
  });

  it('handles nested generics', () => {
    expect(normalizeMoveType('0x1::option::Option<0x1::string::String>')).toBe(
      'option::Option<string::String>'
    );
  });
});

describe('formatAddress', () => {
  it('keeps 0x1 as is', () => {
    expect(formatAddress('0x1')).toBe('0x1');
  });

  it('shortens long addresses', () => {
    const long = '0x' + 'a'.repeat(40);
    expect(formatAddress(long)).toBe('0xaaaaaa...aaaa');
  });
});

// ──── Decoder Tests (kept from original) ────

describe('decodeModuleAbi', () => {
  const sampleAbi = {
    address: '0x1',
    name: 'test_module',
    version: 1,
    friends: ['0x1::friend_module'],
    exposed_functions: [
      {
        name: 'do_something',
        visibility: 'public',
        is_entry: true,
        is_view: false,
        generic_type_params: [],
        params: ['&signer', 'u64', '0x1::string::String'],
        return: [],
      },
      {
        name: 'get_value',
        visibility: 'public',
        is_entry: false,
        is_view: true,
        generic_type_params: [{ constraints: [] }],
        params: ['u64'],
        return: ['u64'],
      },
    ],
    structs: [
      {
        name: 'MyStruct',
        is_event: false,
        abilities: ['key', 'store'],
        generic_type_params: [],
        fields: [
          { name: 'value', type: 'u64' },
          { name: 'name', type: '0x1::string::String' },
        ],
      },
      {
        name: 'MyEvent',
        is_event: true,
        abilities: ['drop', 'store'],
        generic_type_params: [],
        fields: [
          { name: 'amount', type: 'u64' },
        ],
      },
    ],
    errors: [
      { code: 1, name: 'E_NOT_FOUND', message: 'Item not found' },
      { code: 2, name: 'E_UNAUTHORIZED', message: 'Not authorized' },
    ],
  };

  const decoded = decodeModuleAbi('0x1', sampleAbi as any);

  it('decodes module metadata', () => {
    expect(decoded.name).toBe('test_module');
    expect(decoded.address).toBe('0x1');
    expect(decoded.version).toBe(1);
    expect(decoded.friends).toEqual(['0x1::friend_module']);
  });

  it('decodes entry functions', () => {
    const entryFn = decoded.functions.find((f) => f.name === 'do_something');
    expect(entryFn).toBeDefined();
    expect(entryFn!.isEntry).toBe(true);
    expect(entryFn!.isView).toBe(false);
    expect(entryFn!.params).toHaveLength(3);
    expect(entryFn!.params[1].type).toBe('u64');
  });

  it('decodes view functions', () => {
    const viewFn = decoded.functions.find((f) => f.name === 'get_value');
    expect(viewFn).toBeDefined();
    expect(viewFn!.isView).toBe(true);
    expect(viewFn!.returnTypes).toContain('u64');
  });

  it('decodes structs', () => {
    const myStruct = decoded.structs.find((s) => s.name === 'MyStruct');
    expect(myStruct).toBeDefined();
    expect(myStruct!.isResource).toBe(true);
    expect(myStruct!.isEvent).toBe(false);
    expect(myStruct!.fields).toHaveLength(2);
    expect(myStruct!.fields[1].type).toBe('string::String');
  });

  it('decodes events', () => {
    const myEvent = decoded.structs.find((s) => s.name === 'MyEvent');
    expect(myEvent).toBeDefined();
    expect(myEvent!.isEvent).toBe(true);
  });

  it('decodes errors', () => {
    expect(decoded.errors).toHaveLength(2);
    expect(decoded.errors[0].code).toBe(1);
    expect(decoded.errors[0].name).toBe('E_NOT_FOUND');
    expect(decoded.errors[0].message).toBe('Item not found');
  });
});

// ──── Runtime Tests: coerceArgs ────

describe('coerceArgs', () => {
  const testModule: DecodedModule = {
    name: 'test_mod',
    address: '0x1',
    version: 1,
    functions: [
      {
        name: 'entry_fn',
        visibility: 'public',
        isEntry: true,
        isView: false,
        genericTypeParams: [],
        params: [
          { name: '', type: '&signer' },
          { name: '', type: 'u64' },
          { name: '', type: 'address' },
          { name: '', type: 'bool' },
        ],
        returnTypes: [],
      },
      {
        name: 'complex_fn',
        visibility: 'public',
        isEntry: true,
        isView: false,
        genericTypeParams: [],
        params: [
          { name: '', type: 'u128' },
          { name: '', type: 'vector<u8>' },
          { name: '', type: '0x1::string::String' },
        ],
        returnTypes: [],
      },
      {
        name: 'option_fn',
        visibility: 'public',
        isEntry: false,
        isView: true,
        genericTypeParams: [],
        params: [
          { name: '', type: '0x1::option::Option<address>' },
        ],
        returnTypes: ['u64'],
      },
    ],
    structs: [],
    errors: [],
    friends: [],
  };

  it('coerces u64 from number', () => {
    const result = coerceArgs(testModule, 'entry_fn', [42, '0x1', true]);
    expect(result[0]).toBe('42');
  });

  it('coerces u64 from string', () => {
    const result = coerceArgs(testModule, 'entry_fn', ['100', '0x1', true]);
    expect(result[0]).toBe('100');
  });

  it('coerces address to lowercase', () => {
    const result = coerceArgs(testModule, 'entry_fn', [1, '0xABC', true]);
    expect(result[1]).toBe('0xabc');
  });

  it('coerces bool from string', () => {
    const result = coerceArgs(testModule, 'entry_fn', [1, '0x1', 'true']);
    expect(result[2]).toBe(true);
  });

  it('coerces u128 from string', () => {
    const result = coerceArgs(testModule, 'complex_fn', ['999999999999', [1, 2, 3], 'hello']);
    expect(result[0]).toBe('999999999999');
  });

  it('coerces vector<u8> from array', () => {
    const result = coerceArgs(testModule, 'complex_fn', [1, [10, 20, 30], 'test']);
    expect(result[1]).toEqual([10, 20, 30]);
  });

  it('coerces String from string', () => {
    const result = coerceArgs(testModule, 'complex_fn', [1, [], 'hello world']);
    expect(result[2]).toBe('hello world');
  });

  it('coerces Option<address> with value', () => {
    const result = coerceArgs(testModule, 'option_fn', ['0x1']);
    expect(result[0]).toEqual(['0x1']);
  });

  it('coerces Option<address> with null', () => {
    const result = coerceArgs(testModule, 'option_fn', [null]);
    expect(result[0]).toEqual([]);
  });

  it('throws on wrong arity', () => {
    expect(() => coerceArgs(testModule, 'entry_fn', [1])).toThrow(
      'expects 3 non-signer argument(s), but received 1'
    );
  });

  it('throws on invalid address', () => {
    expect(() => coerceArgs(testModule, 'entry_fn', [1, 'not-an-address', true])).toThrow(
      'Expected a 0x-prefixed hex address'
    );
  });

  it('throws on invalid u64', () => {
    expect(() => coerceArgs(testModule, 'entry_fn', ['not-a-number', '0x1', true])).toThrow(
      'Expected a number or numeric string'
    );
  });

  it('throws for unknown function', () => {
    expect(() => coerceArgs(testModule, 'nonexistent', [])).toThrow(
      'Function "nonexistent" not found in module "test_mod"'
    );
  });
});

// ──── Runtime Tests: decodeValue ────

describe('decodeValue', () => {
  it('decodes u64 string to string', () => {
    expect(decodeValue('u64', '100')).toBe('100');
  });

  it('decodes u128 number to string', () => {
    expect(decodeValue('u128', 42)).toBe('42');
  });

  it('decodes u8 from string to number', () => {
    expect(decodeValue('u8', '10')).toBe(10);
  });

  it('decodes bool from string', () => {
    expect(decodeValue('bool', 'true')).toBe(true);
    expect(decodeValue('bool', 'false')).toBe(false);
  });

  it('decodes bool from number', () => {
    expect(decodeValue('bool', 1)).toBe(true);
    expect(decodeValue('bool', 0)).toBe(false);
  });

  it('decodes address to lowercase', () => {
    expect(decodeValue('address', '0xABC')).toBe('0xabc');
  });

  it('decodes vector<u8> to hex string', () => {
    expect(decodeValue('vector<u8>', [104, 101, 108, 108, 111])).toBe('0x68656c6c6f');
  });

  it('decodes vector<T> recursively', () => {
    const result = decodeValue('vector<u64>', ['1', '2', '3']);
    expect(result).toEqual(['1', '2', '3']);
  });

  it('decodes Option with empty array to null', () => {
    expect(decodeValue('0x1::option::Option<u64>', [])).toBeNull();
  });

  it('decodes Option with value unwrapped', () => {
    expect(decodeValue('0x1::option::Option<u64>', ['42'])).toBe('42');
  });

  it('decodes Option with vec envelope', () => {
    expect(decodeValue('0x1::option::Option<u64>', { vec: [] })).toBeNull();
    expect(decodeValue('0x1::option::Option<u64>', { vec: ['42'] })).toBe('42');
  });

  it('handles references', () => {
    expect(decodeValue('&u64', '100')).toBe('100');
    expect(decodeValue('&mut u64', '200')).toBe('200');
  });

  it('handles variant/fields object', () => {
    const result = decodeValue('SomeEnum', { variant: 'Active', fields: [1, 2] });
    expect(result).toEqual({ variant: 'Active', fields: [1, 2] });
  });

  it('returns null/undefined as-is', () => {
    expect(decodeValue('u64', null)).toBeNull();
    expect(decodeValue('u64', undefined)).toBeUndefined();
  });

  it('decodes String from vec envelope', () => {
    expect(decodeValue('0x1::string::String', { vec: ['hello'] })).toBe('hello');
  });
});

// ──── Validate Tests ────

describe('validateCall', () => {
  const testModule: DecodedModule = {
    name: 'test_mod',
    address: '0x1',
    version: 1,
    functions: [
      {
        name: 'do_something',
        visibility: 'public',
        isEntry: true,
        isView: false,
        genericTypeParams: [],
        params: [
          { name: '', type: '&signer' },
          { name: '', type: 'u64' },
        ],
        returnTypes: [],
      },
      {
        name: 'get_value',
        visibility: 'public',
        isEntry: false,
        isView: true,
        genericTypeParams: [],
        params: [{ name: '', type: 'u64' }],
        returnTypes: ['u64'],
      },
    ],
    structs: [],
    errors: [],
    friends: [],
  };

  it('validates a correct call', () => {
    const result = validateCall(testModule, 'do_something', [42]);
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it('rejects non-existent function', () => {
    const result = validateCall(testModule, 'nonexistent', []);
    expect(result.valid).toBe(false);
    expect(result.errors[0]).toContain('not found');
  });

  it('rejects wrong arity', () => {
    const result = validateCall(testModule, 'do_something', []);
    expect(result.valid).toBe(false);
    expect(result.errors[0]).toContain('expects 1 non-signer argument');
  });

  it('rejects view expectation mismatch', () => {
    const result = validateCall(testModule, 'do_something', [42], { expectView: true });
    expect(result.valid).toBe(false);
    expect(result.errors[0]).toContain('not a view function');
  });

  it('rejects entry expectation mismatch', () => {
    const result = validateCall(testModule, 'get_value', [1], { expectEntry: true });
    expect(result.valid).toBe(false);
    expect(result.errors[0]).toContain('not an entry function');
  });

  it('detects coercion errors', () => {
    const result = validateCall(testModule, 'do_something', ['not-a-number']);
    expect(result.valid).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
  });

  it('passes view expectation for view function', () => {
    const result = validateCall(testModule, 'get_value', [1], { expectView: true });
    expect(result.valid).toBe(true);
  });

  it('passes entry expectation for entry function', () => {
    const result = validateCall(testModule, 'do_something', [42], { expectEntry: true });
    expect(result.valid).toBe(true);
  });
});

// ──── Payload Tests ────

describe('buildEntryPayload', () => {
  const testModule: DecodedModule = {
    name: 'test_mod',
    address: '0x1',
    version: 1,
    functions: [
      {
        name: 'mint',
        visibility: 'public',
        isEntry: true,
        isView: false,
        genericTypeParams: [],
        params: [
          { name: '', type: '&signer' },
          { name: '', type: 'address' },
          { name: '', type: 'u64' },
        ],
        returnTypes: [],
      },
      {
        name: 'read_only',
        visibility: 'public',
        isEntry: false,
        isView: true,
        genericTypeParams: [],
        params: [],
        returnTypes: ['u64'],
      },
    ],
    structs: [],
    errors: [],
    friends: [],
  };

  it('builds a valid entry function payload', () => {
    const payload = buildEntryPayload(testModule, 'mint', ['0xabc', '1000']);
    expect(payload).toHaveProperty('function');
    expect(payload.function).toBe('0x1::test_mod::mint');
    expect(payload).toHaveProperty('functionArguments');
    expect(payload.functionArguments).toEqual(['0xabc', '1000']);
  });

  it('throws for non-existent function', () => {
    expect(() => buildEntryPayload(testModule, 'nonexistent', [])).toThrow(
      'Function "nonexistent" not found'
    );
  });

  it('throws for non-entry function', () => {
    expect(() => buildEntryPayload(testModule, 'read_only', [])).toThrow(
      'not an entry function'
    );
  });

  it('coerces arguments through runtime engine', () => {
    const payload = buildEntryPayload(testModule, 'mint', ['0xABC', 42]);
    expect(payload.functionArguments![0]).toBe('0xabc'); // lowercased
    expect(payload.functionArguments![1]).toBe('42'); // stringified
  });
});
