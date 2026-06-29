#!/usr/bin/env node

/**
 * aptos-abi-kit: ABI-driven runtime interaction primitive for Aptos.
 *
 * Library entry point — exports the full API for programmatic use.
 * Also serves as the CLI binary when run directly.
 */

// ─── Core engine exports ───
export { AptosModuleClient } from './client.js';
export { decodeModuleAbi } from './decoder.js';
export { coerceArgs, decodeValue, decodeResults } from './runtime.js';
export { validateCall } from './validate.js';
export { buildEntryPayload } from './payload.js';

// ─── Type exports ───
export type {
  Network,
  DecodedModule,
  MoveFunction,
  MoveFunctionParam,
  MoveStruct,
  MoveStructField,
  MoveError,
  ModuleFetchResult,
  CodegenResult,
  ValidationResult,
  ValidationOptions,
  GlobalOptions,
  McpConfig,
  LangChainToolConfig,
} from './types.js';

// ─── Utils exports ───
export {
  validateAddress,
  resolveNetworkUrl,
  normalizeMoveType,
  formatAddress,
} from './utils.js';

// ─── CLI handlers ───
export type { CliCommand, CommandOptions } from './cli.js';

// ─── CLI entry point ───
import { createProgram } from './cli.js';

// If run directly (not imported)
const isDirectRun =
  process.argv[1]?.endsWith('index.js') ||
  process.argv[1]?.endsWith('aptos-abi-kit');

if (isDirectRun) {
  const program = createProgram();
  program.parse(process.argv);
}
