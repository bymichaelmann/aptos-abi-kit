/**
 * Decodes Move module ABI into structured TypeScript types.
 */

import {
  DecodedModule,
  MoveFunction,
  MoveStruct,
  MoveError,
  MoveFunctionParam,
  MoveStructField,
} from './types.js';
import { normalizeMoveType } from './utils.js';

/**
 * Parse a raw ABI object from the Aptos REST API into a DecodedModule.
 *
 * The ABI shape returned by the API looks like:
 * {
 *   address: "0x1",
 *   name: "aptos_coin",
 *   friends: [...],
 *   exposed_functions: [...],
 *   structs: [...],
 *   errors: [...]
 * }
 */
export function decodeModuleAbi(
  address: string,
  abi: Record<string, unknown>
): DecodedModule {
  const name = (abi.name as string) ?? 'unknown';
  const version = (abi.version as number) ?? 0;
  const friends = (abi.friends as string[]) ?? [];

  const rawFunctions = (abi.exposed_functions as Array<Record<string, unknown>>) ?? [];
  const rawStructs = (abi.structs as Array<Record<string, unknown>>) ?? [];
  const rawErrors = (abi.errors as Array<Record<string, unknown>>) ?? [];

  const functions: MoveFunction[] = rawFunctions.map((f) =>
    decodeFunction(f)
  );

  const structs: MoveStruct[] = rawStructs.map((s) =>
    decodeStruct(s)
  );

  const errors: MoveError[] = rawErrors.map((e) => ({
    code: (e.code as number) ?? 0,
    name: (e.name as string) ?? '',
    message: (e.message as string) ?? '',
  }));

  return {
    name,
    address,
    version,
    functions,
    structs,
    errors,
    friends,
  };
}

/** Decode a single exposed function entry */
function decodeFunction(raw: Record<string, unknown>): MoveFunction {
  const name = (raw.name as string) ?? 'unnamed';
  const visibility = (raw.visibility as MoveFunction['visibility']) ?? 'public';
  const isEntry = (raw.is_entry as boolean) ?? false;
  const isView = (raw.is_view as boolean) ?? false;

  const genericTypeParams: string[] = [];
  const rawGenerics = raw.generic_type_params as Array<Record<string, unknown>> ?? [];
  for (const gp of rawGenerics) {
    const constraints = (gp.constraints as unknown[]) ?? [];
    const constraintNames = constraints
      .map((c) => (typeof c === 'string' ? c : String(c)))
      .join(' + ');
    genericTypeParams.push(constraintNames || '');
  }

  const params: MoveFunctionParam[] = [];
  const rawParams = raw.params as string[] ?? [];
  for (const p of rawParams) {
    // Params come as type strings; we assign a placeholder name
    const normalizedType = normalizeMoveType(p);
    params.push({
      name: '', // will be assigned by position later if needed
      type: normalizedType,
    });
  }

  const returnTypes: string[] = [];
  const rawReturn = raw.return as string[] ?? [];
  for (const r of rawReturn) {
    returnTypes.push(normalizeMoveType(r));
  }

  return {
    name,
    visibility,
    isEntry,
    isView,
    genericTypeParams,
    params,
    returnTypes,
  };
}

/** Decode a single struct entry */
function decodeStruct(raw: Record<string, unknown>): MoveStruct {
  const name = (raw.name as string) ?? 'unnamed';
  const isEvent = (raw.is_event as boolean) ?? false;
  const abilities = (raw.abilities as string[]) ?? [];
  const isResource = abilities.includes('key') || abilities.includes('store');

  const genericTypeParams: string[] = [];
  const rawGenerics = raw.generic_type_params as Array<Record<string, unknown>> ?? [];
  for (const gp of rawGenerics) {
    const constraints = (gp.constraints as unknown[]) ?? [];
    const constraintNames = constraints
      .map((c) => (typeof c === 'string' ? c : String(c)))
      .join(' + ');
    genericTypeParams.push(constraintNames || '');
  }

  const fields: MoveStructField[] = [];
  const rawFields = raw.fields as Array<Record<string, unknown>> ?? [];
  for (const f of rawFields) {
    fields.push({
      name: (f.name as string) ?? '',
      type: normalizeMoveType((f.type as string) ?? ''),
    });
  }

  return {
    name,
    isEvent,
    isResource,
    genericTypeParams,
    fields,
    abilities,
  };
}
