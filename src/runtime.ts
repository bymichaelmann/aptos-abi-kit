/**
 * Runtime type engine for aptos-abi-kit.
 *
 * Repurposes the type-walking logic from codegen.ts into runtime functions
 * for argument coercion and result decoding.
 */

import { DecodedModule } from './types.js';
import { normalizeMoveType } from './utils.js';

/**
 * Coerce JSON arguments for a Move function call.
 *
 * Looks up the function by name in the decoded module, then coerces each
 * JSON argument according to its declared Move type. Signer parameters are
 * skipped automatically.
 *
 * @param decodedModule - The decoded module ABI
 * @param functionName - Name of the function to coerce arguments for
 * @param jsonArgs - Raw JSON arguments from user/agent input
 * @returns Coerced arguments ready for the Aptos API
 */
export function coerceArgs(
  decodedModule: DecodedModule,
  functionName: string,
  jsonArgs: any[]
): any[] {
  const fn = decodedModule.functions.find((f) => f.name === functionName);
  if (!fn) {
    throw new Error(
      `Function "${functionName}" not found in module "${decodedModule.name}"`
    );
  }

  // Filter out signer parameters
  const nonSignerParams = fn.params.filter((p) => {
    const t = stripRefs(p.type);
    return t !== 'signer';
  });

  if (jsonArgs.length !== nonSignerParams.length) {
    throw new Error(
      `Function "${functionName}" expects ${nonSignerParams.length} non-signer argument(s), ` +
      `but received ${jsonArgs.length}`
    );
  }

  const coerced: any[] = [];
  let argIdx = 0;
  for (let i = 0; i < fn.params.length; i++) {
    const param = fn.params[i];
    const t = stripRefs(param.type);
    if (t === 'signer') {
      continue; // skip signer params
    }
    coerced.push(coerceValue(t, jsonArgs[argIdx], argIdx, param.name || `arg${argIdx}`));
    argIdx++;
  }

  return coerced;
}

/**
 * Coerce a single value to match a Move type.
 */
function coerceValue(
  moveType: string,
  value: any,
  idx: number,
  paramName: string
): any {
  const t = moveType.trim();

  // Handle & and &mut references
  if (t.startsWith('&') || t.startsWith('&mut ')) {
    const inner = t.replace(/^&(mut\s+)?/, '');
    return coerceValue(inner, value, idx, paramName);
  }

  // bool
  if (t === 'bool') {
    if (typeof value === 'boolean') return value;
    if (value === 'true' || value === 'false') return value === 'true';
    if (value === 0 || value === 1) return value === 1;
    throw coercErr(idx, paramName, t, value, 'Expected a boolean');
  }

  // u8, u16, u32
  if (t === 'u8' || t === 'u16' || t === 'u32') {
    if (typeof value === 'number' && Number.isInteger(value)) return value;
    if (typeof value === 'string') {
      const n = Number(value);
      if (Number.isInteger(n)) return n;
    }
    throw coercErr(idx, paramName, t, value, `Expected an integer for ${t}`);
  }

  // u64, u128, u256 — accept number or string, return string for Aptos API
  if (t === 'u64' || t === 'u128' || t === 'u256') {
    if (typeof value === 'number' && Number.isInteger(value)) return String(value);
    if (typeof value === 'string' && /^\d+$/.test(value)) return value;
    throw coercErr(idx, paramName, t, value, `Expected a number or numeric string for ${t}`);
  }

  // address
  if (t === 'address') {
    if (typeof value === 'string' && /^0x[0-9a-fA-F]{1,64}$/.test(value)) {
      return value.toLowerCase();
    }
    throw coercErr(idx, paramName, t, value, 'Expected a 0x-prefixed hex address string');
  }

  // vector<T>
  if (t.startsWith('vector<')) {
    if (!Array.isArray(value)) {
      throw coercErr(idx, paramName, t, value, 'Expected an array');
    }
    const inner = t.slice(7, -1);
    return value.map((elem: any, i: number) =>
      coerceValue(inner, elem, idx, `${paramName}[${i}]`)
    );
  }

  // 0x1::string::String
  if (t === '0x1::string::String' || t === 'string::String' || t === 'String') {
    if (typeof value === 'string') return value;
    throw coercErr(idx, paramName, t, value, 'Expected a string');
  }

  // 0x1::option::Option<T>
  if (t.includes('::option::Option<') || t.includes('::Option<')) {
    const match = t.match(/::Option<(.+)>/);
    if (match) {
      const inner = match[1];
      if (value === null || value === undefined) return [];
      if (Array.isArray(value)) return value.map((e: any) => coerceValue(inner, e, idx, paramName));
      // Wrap single value
      return [coerceValue(inner, value, idx, paramName)];
    }
  }

  // Unknown type — pass through
  return value;
}

/**
 * Decode on-chain JSON values from a view function result into friendly JS types.
 */
export function decodeValue(moveType: string, rawJson: any): any {
  const t = moveType.trim();

  // Handle references
  if (t.startsWith('&') || t.startsWith('&mut ')) {
    const inner = t.replace(/^&(mut\s+)?/, '');
    return decodeValue(inner, rawJson);
  }

  // null/undefined passthrough
  if (rawJson === null || rawJson === undefined) return rawJson;

  // u64/u128/u256 — return as string (bigint-safe)
  if (t === 'u64' || t === 'u128' || t === 'u256') {
    if (typeof rawJson === 'string') return rawJson;
    if (typeof rawJson === 'number') return String(rawJson);
    return rawJson;
  }

  // u8/u16/u32
  if (t === 'u8' || t === 'u16' || t === 'u32') {
    if (typeof rawJson === 'string') return parseInt(rawJson, 10);
    if (typeof rawJson === 'number') return rawJson;
    return rawJson;
  }

  // bool
  if (t === 'bool') {
    if (typeof rawJson === 'boolean') return rawJson;
    if (rawJson === 'true' || rawJson === 1 || rawJson === true) return true;
    if (rawJson === 'false' || rawJson === 0 || rawJson === false) return false;
    return rawJson;
  }

  // address
  if (t === 'address') {
    if (typeof rawJson === 'string') {
      return rawJson.toLowerCase();
    }
    return rawJson;
  }

  // vector<u8> — bytes → hex string
  if (t === 'vector<u8>' || t === 'vector<u8,>') {
    if (Array.isArray(rawJson)) {
      return '0x' + Buffer.from(rawJson as number[]).toString('hex');
    }
    return rawJson;
  }

  // vector<T>
  if (t.startsWith('vector<')) {
    if (!Array.isArray(rawJson)) return rawJson;
    const inner = t.slice(7, -1);
    return rawJson.map((elem: any) => decodeValue(inner, elem));
  }

  // 0x1::string::String
  if (t === '0x1::string::String' || t === 'string::String' || t === 'String') {
    if (typeof rawJson === 'string') return rawJson;
    if (typeof rawJson === 'object' && rawJson !== null) {
      // May be {vec: [str]} or a nested structure from on-chain
      if (rawJson.vec && Array.isArray(rawJson.vec) && rawJson.vec.length > 0) {
        return rawJson.vec[0];
      }
      if (rawJson.str) return rawJson.str;
    }
    return String(rawJson);
  }

  // 0x1::option::Option<T>
  if (t.includes('::option::Option<') || t.includes('::Option<')) {
    const match = t.match(/::Option<(.+)>/);
    if (match) {
      const inner = match[1];
      // On-chain option encoding: [] = none, [inner] = some
      if (Array.isArray(rawJson)) {
        if (rawJson.length === 0) return null;
        return decodeValue(inner, rawJson[0]);
      }
      // Sometimes comes as {vec: [...]}
      if (typeof rawJson === 'object' && rawJson.vec && Array.isArray(rawJson.vec)) {
        if (rawJson.vec.length === 0) return null;
        return decodeValue(inner, rawJson.vec[0]);
      }
      // Fallback: treat as single value
      return decodeValue(inner, rawJson);
    }
  }

  // Struct with variant/type tag — handle {variant, fields} pattern
  if (typeof rawJson === 'object' && rawJson !== null && 'variant' in rawJson && 'fields' in rawJson) {
    return {
      variant: rawJson.variant,
      fields: Array.isArray(rawJson.fields) ? rawJson.fields : [],
    };
  }

  // Fallback: return as-is
  return rawJson;
}

/**
 * Decode an array of view function results according to return types.
 */
export function decodeResults(returnTypes: string[], rawResults: any[]): any[] {
  return returnTypes.map((t, i) => decodeValue(t, rawResults[i]));
}

/**
 * Strip reference markers (& and &mut) from a type string.
 */
function stripRefs(typeStr: string): string {
  return typeStr.replace(/^&(mut\s+)?/, '');
}

function coercErr(
  idx: number,
  paramName: string,
  expectedType: string,
  received: unknown,
  message: string
): Error {
  return new Error(
    `Argument #${idx} "${paramName}": ${message}. Expected type "${expectedType}", received ${JSON.stringify(received)}`
  );
}
