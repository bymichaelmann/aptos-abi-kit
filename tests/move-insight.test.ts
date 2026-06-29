/**
 * Unit tests for move-insight core modules.
 */

import { describe, it, expect } from 'vitest';
import { validateAddress, resolveNetworkUrl, normalizeMoveType, formatAddress } from '../src/utils.js';
import { decodeModuleAbi } from '../src/decoder.js';
import { renderModule, renderModuleList, renderViewResult, renderError } from '../src/display.js';
import { generateTsClient } from '../src/codegen.js';
import { DecodedModule, MoveFunction, MoveStruct, MoveError } from '../src/types.js';

// ──── Utils Tests ────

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

// ──── Decoder Tests ────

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

// ──── Display Tests ────

describe('renderModule', () => {
  const sampleModule: DecodedModule = {
    name: 'test_module',
    address: '0x1',
    version: 1,
    functions: [
      {
        name: 'do_it',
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
    ],
    structs: [
      {
        name: 'Data',
        isEvent: false,
        isResource: true,
        genericTypeParams: [],
        fields: [
          { name: 'val', type: 'u64' },
        ],
        abilities: ['key', 'store'],
      },
    ],
    errors: [
      { code: 1, name: 'E_FAIL', message: 'Something failed' },
    ],
    friends: [],
  };

  it('includes module name in output', () => {
    const output = renderModule(sampleModule);
    expect(output).toContain('test_module');
  });

  it('includes entry function name', () => {
    const output = renderModule(sampleModule);
    expect(output).toContain('do_it');
  });

  it('includes struct name', () => {
    const output = renderModule(sampleModule);
    expect(output).toContain('Data');
  });

  it('includes error details', () => {
    const output = renderModule(sampleModule);
    expect(output).toContain('E_FAIL');
    expect(output).toContain('Something failed');
  });
});

describe('renderModuleList', () => {
  it('renders module names', () => {
    const modules = [{ name: 'aptos_coin' }, { name: 'coin' }];
    const output = renderModuleList('0x1', modules);
    expect(output).toContain('aptos_coin');
    expect(output).toContain('coin');
    expect(output).toContain('0x1');
  });

  it('shows empty state', () => {
    const output = renderModuleList('0x1', []);
    expect(output).toContain('no modules found');
  });
});

describe('renderViewResult', () => {
  it('renders view function results', () => {
    const output = renderViewResult('get_balance', ['100', '200']);
    expect(output).toContain('get_balance');
    expect(output).toContain('100');
    expect(output).toContain('200');
  });
});

describe('renderError', () => {
  it('renders error message', () => {
    const output = renderError('Something went wrong');
    expect(output).toContain('Something went wrong');
    expect(output).toContain('Error');
  });
});

// ──── Codegen Tests ────

describe('generateTsClient', () => {
  const sampleModule: DecodedModule = {
    name: 'my_module',
    address: '0x42',
    version: 1,
    functions: [
      {
        name: 'store_value',
        visibility: 'public',
        isEntry: true,
        isView: false,
        genericTypeParams: [],
        params: [
          { name: '', type: '&signer' },
          { name: '', type: 'u64' },
          { name: '', type: '0x1::string::String' },
        ],
        returnTypes: [],
      },
      {
        name: 'get_value',
        visibility: 'public',
        isEntry: false,
        isView: true,
        genericTypeParams: [{ constraints: [] }],
        params: [{ name: '', type: 'u64' }],
        returnTypes: ['u64'],
      },
    ],
    structs: [
      {
        name: 'StoredData',
        isEvent: false,
        isResource: true,
        genericTypeParams: [],
        fields: [
          { name: 'value', type: 'u64' },
          { name: 'name', type: '0x1::string::String' },
        ],
        abilities: ['key', 'store'],
      },
    ],
    errors: [
      { code: 1, name: 'E_NOT_FOUND', message: 'Value not found' },
    ],
    friends: [],
  };

  const code = generateTsClient(sampleModule);

  it('generates import statement', () => {
    expect(code).toContain("import { Aptos, Account, AccountAddress, InputEntryFunctionData, InputViewFunctionData } from '@aptos-labs/ts-sdk'");
  });

  it('generates struct interface', () => {
    expect(code).toContain('export interface StoredData');
    expect(code).toContain('value: number');
    expect(code).toContain('name: string');
  });

  it('generates error constants', () => {
    expect(code).toContain('E_NOT_FOUND');
    expect(code).toContain('Value not found');
  });

  it('generates module constants', () => {
    expect(code).toContain("MODULE_ADDRESS = '0x42'");
    expect(code).toContain("MODULE_NAME = 'my_module'");
  });

  it('generates entry function payload builder', () => {
    expect(code).toContain('storeValuePayload');
  });

  it('generates entry function send wrapper', () => {
    expect(code).toContain('export async function storeValue');
  });

  it('generates view function wrapper', () => {
    expect(code).toContain('getValueView');
  });
});
