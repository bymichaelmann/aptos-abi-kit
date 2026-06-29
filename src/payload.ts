/**
 * Payload builder for Aptos entry functions.
 *
 * Builds @aptos-labs/ts-sdk InputEntryFunctionData payloads from a decoded
 * module ABI and user-provided arguments. Payload-only — no signing.
 */

import { InputEntryFunctionData } from '@aptos-labs/ts-sdk';
import { DecodedModule } from './types.js';
import { coerceArgs } from './runtime.js';

/**
 * Build an entry function payload from a decoded module and arguments.
 *
 * Uses the module address + module name + function name from DecodedModule.
 * Arguments are coerced through coerceArgs first to ensure type compatibility.
 *
 * @param decodedModule - The decoded module ABI
 * @param functionName - Name of the entry function
 * @param args - Arguments to pass to the function (will be coerced)
 * @returns InputEntryFunctionData payload ready for building a transaction
 */
export function buildEntryPayload(
  decodedModule: DecodedModule,
  functionName: string,
  args: any[]
): InputEntryFunctionData {
  const fn = decodedModule.functions.find((f) => f.name === functionName);
  if (!fn) {
    throw new Error(
      `Function "${functionName}" not found in module "${decodedModule.name}"`
    );
  }

  if (!fn.isEntry) {
    throw new Error(
      `Function "${functionName}" is not an entry function (isEntry=${fn.isEntry}). ` +
      `Only entry functions can be called as entry payloads.`
    );
  }

  // Coerce arguments through runtime type engine
  const coerced = coerceArgs(decodedModule, functionName, args);

  return {
    function: `${decodedModule.address}::${decodedModule.name}::${functionName}`,
    functionArguments: coerced,
  } as InputEntryFunctionData;
}
