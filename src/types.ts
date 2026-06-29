/**
 * Core TypeScript interfaces for move-insight
 */

/** Supported Aptos networks */
export type Network = 'mainnet' | 'testnet' | 'devnet' | 'local';

/** Map of networks to their REST API URLs */
export const NETWORK_URLS: Record<Network, string> = {
  mainnet: 'https://api.mainnet.aptoslabs.com',
  testnet: 'https://api.testnet.aptoslabs.com',
  devnet: 'https://api.devnet.aptoslabs.com',
  local: 'http://127.0.0.1:8080',
};

/** A normalized representation of a Move function parameter */
export interface MoveFunctionParam {
  name: string;
  type: string;
}

/** A normalized representation of a Move function */
export interface MoveFunction {
  name: string;
  visibility: 'public' | 'friend' | 'private';
  isEntry: boolean;
  isView: boolean;
  genericTypeParams: string[];
  params: MoveFunctionParam[];
  returnTypes: string[];
}

/** A normalized Move struct field */
export interface MoveStructField {
  name: string;
  type: string;
}

/** A normalized Move struct */
export interface MoveStruct {
  name: string;
  isEvent: boolean;
  isResource: boolean;
  genericTypeParams: string[];
  fields: MoveStructField[];
  abilities: string[];
}

/** A normalized Move error */
export interface MoveError {
  code: number;
  name: string;
  message: string;
}

/** The complete decoded module info */
export interface DecodedModule {
  name: string;
  address: string;
  version: number;
  functions: MoveFunction[];
  structs: MoveStruct[];
  errors: MoveError[];
  friends: string[];
}

/** CLI options shared across commands */
export interface GlobalOptions {
  network?: Network;
  rpcUrl?: string;
  json?: boolean;
  output?: string;
}

/** Result from fetching a module from the Aptos API */
export interface ModuleFetchResult {
  raw: Record<string, unknown>;
  abi: Record<string, unknown> | null;
}

/** TypeScript codegen output */
export interface CodegenResult {
  code: string;
  moduleName: string;
  address: string;
}

/** Validation result for a function call */
export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

/** Validation options for validateCall */
export interface ValidationOptions {
  expectView?: boolean;
  expectEntry?: boolean;
}

/** Runtime coercion error detail */
export interface CoercionError {
  paramIndex: number;
  paramName: string;
  expectedType: string;
  received: unknown;
  message: string;
}

/** MCP server configuration */
export interface McpConfig {
  network?: Network;
  rpcUrl?: string;
}

/** LangChain tool configuration */
export interface LangChainToolConfig {
  network?: Network;
  rpcUrl?: string;
}
