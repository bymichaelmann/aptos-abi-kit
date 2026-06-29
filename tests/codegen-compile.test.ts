/**
 * Compilation test for generated TypeScript client code.
 *
 * Verifies that the code produced by generateTsClient() actually compiles
 * with @aptos-labs/ts-sdk under --strict mode.
 */
import { describe, it, expect, afterAll } from 'vitest';
import { generateTsClient } from '../src/codegen.js';
import { DecodedModule } from '../src/types.js';
import { execSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';

function runTscOnFile(generatedCode: string, testLabel: string): void {
  // Create temp dir INSIDE the project tree so node_modules resolves
  const tmpDir = fs.mkdtempSync(path.resolve(__dirname, '../../tmp-compile-test-'));
  const filePath = path.join(tmpDir, `${testLabel}.ts`);

  try {
    // Write the generated code
    fs.writeFileSync(filePath, generatedCode, 'utf-8');

    // Write tsconfig that references project node_modules via baseUrl/paths
    const tsconfig = {
      compilerOptions: {
        target: 'ES2020',
        module: 'NodeNext',
        moduleResolution: 'NodeNext',
        strict: true,
        esModuleInterop: true,
        skipLibCheck: true,
        forceConsistentCasingInFileNames: true,
        noEmit: true,
        baseUrl: path.resolve(__dirname, '..'),
        paths: {
          '@aptos-labs/ts-sdk': ['node_modules/@aptos-labs/ts-sdk'],
        },
      },
      include: [`${testLabel}.ts`],
    };
    const tsconfigPath = path.join(tmpDir, 'tsconfig.json');
    fs.writeFileSync(tsconfigPath, JSON.stringify(tsconfig, null, 2), 'utf-8');

    // Run tsc -- use the project's tsc binary (from tests/, tsc is at ../node_modules/.bin/tsc)
    const tscBin = path.resolve(__dirname, '../node_modules/.bin/tsc');
    const result = execSync(`"${tscBin}" --noEmit --strict --project "${tsconfigPath}"`, {
      cwd: tmpDir,
      encoding: 'utf-8',
      timeout: 30000,
    });
    expect(result).toBeDefined();
  } catch (err: any) {
    const stderr = err.stderr || err.message || 'unknown error';
    expect({ compiled: false, test: testLabel, error: stderr }).toEqual({ compiled: true, test: testLabel });
  } finally {
    // Clean up
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
  }
}

describe('generated code compiles with tsc', () => {
  const mockModule: DecodedModule = {
    name: 'aptos_coin',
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
        name: 'decimals',
        visibility: 'public',
        isEntry: false,
        isView: true,
        genericTypeParams: [],
        params: [],
        returnTypes: ['u8'],
      },
    ],
    structs: [
      {
        name: 'MintCapability',
        isEvent: false,
        isResource: true,
        genericTypeParams: [],
        fields: [
          { name: 'dummy', type: 'bool' },
        ],
        abilities: ['key', 'store'],
      },
    ],
    errors: [],
    friends: [],
  };

  it('generated code passes tsc --strict', () => {
    const code = generateTsClient(mockModule);

    // Verify the generated code uses Account (not AccountAddress for signer)
    expect(code).toContain('signer: Account');
    expect(code).toContain('sender: signer.accountAddress');

    runTscOnFile(code, 'basic_generated');
  });

  it('generated code handles nested generics and compiles', () => {
    // Module with two structs where one references the other via a nested generic:
    // MintCapability<AptosCoin>, where both are defined in the same module.
    const moduleWithNested: DecodedModule = {
      name: 'coin',
      address: '0x1',
      version: 1,
      functions: [
        {
          name: 'store',
          visibility: 'public',
          isEntry: true,
          isView: false,
          genericTypeParams: [],
          params: [
            { name: '', type: '&signer' },
          ],
          returnTypes: [],
        },
      ],
      structs: [
        {
          name: 'AptosCoin',
          isEvent: false,
          isResource: true,
          genericTypeParams: [],  // No generic params on AptosCoin itself
          fields: [
            { name: 'value', type: 'u64' },
          ],
          abilities: ['key', 'store'],
          },
          {
            name: 'MintCapability',
            isEvent: false,
            isResource: true,
            genericTypeParams: ['T'],  // Generic type param T
          fields: [
            // Field type references AptosCoin struct defined in the same module
            { name: 'cap', type: '0x1::coin::MintCapability<0x1::coin::AptosCoin>' },
          ],
          abilities: ['key', 'store'],
        },
      ],
      errors: [],
      friends: [],
    };

    const code = generateTsClient(moduleWithNested);

    // The field type should resolve to MintCapability<AptosCoin> (not AptosCoin alone)
    expect(code).toContain('MintCapability');
    expect(code).toContain('<AptosCoin>');

    // Verify it compiles
    runTscOnFile(code, 'nested_generics');
  });

  it('basic module without errors or structs compiles', () => {
    const simpleModule: DecodedModule = {
      name: 'simple',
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
      ],
      structs: [],
      errors: [],
      friends: [],
    };

    const code = generateTsClient(simpleModule);
    runTscOnFile(code, 'simple_module');
  });
});
