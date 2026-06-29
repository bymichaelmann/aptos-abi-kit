/**
 * Validates function calls against a decoded module ABI.
 *
 * Provides agent-friendly validation errors for parameter mismatches,
 * view/entry function expectations, and existence checks.
 */

import { DecodedModule, ValidationResult, ValidationOptions } from './types.js';
import { coerceArgs } from './runtime.js';

/**
 * Validate a function call against a decoded module.
 *
 * Checks:
 * - Function exists in the module
 * - Arity matches (excluding signer params)
 * - If expectView: function must have isView=true
 * - If expectEntry: function must have isEntry=true
 * - All arguments can be coerced to expected types
 *
 * @param decodedModule - The decoded module ABI
 * @param functionName - Name of the function to validate
 * @param args - Arguments to validate (can be empty array)
 * @param options - Validation options
 * @returns ValidationResult with valid flag and error list
 */
export function validateCall(
  decodedModule: DecodedModule,
  functionName: string,
  args: any[],
  options?: ValidationOptions
): ValidationResult {
  const errors: string[] = [];

  // 1. Function must exist
  const fn = decodedModule.functions.find((f) => f.name === functionName);
  if (!fn) {
    const available = decodedModule.functions.map((f) => f.name).join(', ');
    errors.push(
      `Function "${functionName}" not found in module "${decodedModule.name}". ` +
      `Available functions: ${available || '(none)'}`
    );
    return { valid: false, errors };
  }

  // 2. Check view/entry expectations
  if (options?.expectView === true && !fn.isView) {
    errors.push(
      `Function "${functionName}" is not a view function. ` +
      `Expected isView=true but got isView=${fn.isView}.`
    );
  }

  if (options?.expectEntry === true && !fn.isEntry) {
    errors.push(
      `Function "${functionName}" is not an entry function. ` +
      `Expected isEntry=true but got isEntry=${fn.isEntry}.`
    );
  }

  // 3. Check arity (excluding signer params)
  const nonSignerParams = fn.params.filter((p) => {
    const t = p.type.replace(/^&(mut\s+)?/, '');
    return t !== 'signer';
  });

  if (args.length !== nonSignerParams.length) {
    errors.push(
      `Function "${functionName}" expects ${nonSignerParams.length} non-signer argument(s), ` +
      `but received ${args.length}. ` +
      `Expected types: [${nonSignerParams.map((p) => `${p.name || 'arg'}: ${p.type}`).join(', ')}]`
    );
    // Still continue to check coercion on whatever was provided
  }

  // 4. Try coercion to detect type errors
  if (args.length > 0) {
    try {
      coerceArgs(decodedModule, functionName, args);
    } catch (err: any) {
      errors.push(err.message);
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}
