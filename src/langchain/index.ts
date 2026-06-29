/**
 * LangChain tool bindings for aptos-abi-kit.
 *
 * Exports StructuredTool instances for each MCP tool, usable with
 * LangChain agents and LangGraph workflows.
 */

import { DynamicStructuredTool } from '@langchain/core/tools';
import { z } from 'zod';
import { AptosModuleClient } from '../client.js';
import { decodeModuleAbi } from '../decoder.js';
import { coerceArgs, decodeResults } from '../runtime.js';
import { buildEntryPayload } from '../payload.js';
import { validateAddress } from '../utils.js';
import { Network, LangChainToolConfig } from '../types.js';

/**
 * Create a configured set of LangChain tools for Aptos ABI interaction.
 *
 * @param config - Network configuration (network name and optional custom RPC URL)
 * @returns Array of StructuredTool instances
 */
export function createAptosTools(config?: LangChainToolConfig) {
  const network: Network = config?.network || 'mainnet';
  const rpcUrl = config?.rpcUrl;
  const client = new AptosModuleClient(network, rpcUrl);

  return {
    aptosListModulesTool: createListModulesTool(client),
    aptosInspectModuleTool: createInspectModuleTool(client),
    aptosCallViewTool: createCallViewTool(client),
    aptosBuildEntryPayloadTool: createBuildEntryPayloadTool(client),
    aptosReadResourceTool: createReadResourceTool(client),
  };
}

function createListModulesTool(client: AptosModuleClient) {
  return new DynamicStructuredTool({
    name: 'aptos_list_modules',
    description: 'List all Move modules published at an account address on Aptos',
    schema: z.object({
      address: z.string().describe('Account address (0x-prefixed hex)'),
    }),
    func: async ({ address }) => {
      const normalized = validateAddress(address);
      const modules = await client.listModules(normalized);
      return JSON.stringify({ address: normalized, modules: modules.map((m) => m.name), count: modules.length }, null, 2);
    },
  });
}

function createInspectModuleTool(client: AptosModuleClient) {
  return new DynamicStructuredTool({
    name: 'aptos_inspect_module',
    description: 'Fetch and decode a Move module\'s full ABI (functions, structs, errors)',
    schema: z.object({
      address: z.string().describe('Account address (0x-prefixed hex)'),
      module: z.string().describe('Module name (e.g. "aptos_coin", "coin")'),
    }),
    func: async ({ address, module }) => {
      const normalized = validateAddress(address);
      const result = await client.getModule(normalized, module);
      if (!result.abi) {
        throw new Error(`No ABI found for module "${module}" at ${normalized}`);
      }
      const decoded = decodeModuleAbi(normalized, result.abi);
      return JSON.stringify(decoded, null, 2);
    },
  });
}

function createCallViewTool(client: AptosModuleClient) {
  return new DynamicStructuredTool({
    name: 'aptos_call_view',
    description: 'Call a view function on a Move module with coerced arguments and return decoded results',
    schema: z.object({
      address: z.string().describe('Account address (0x-prefixed hex)'),
      module: z.string().describe('Module name'),
      function: z.string().describe('View function name'),
      args: z.array(z.any()).default([]).describe('Arguments for the view function'),
    }),
    func: async ({ address, module, function: functionName, args }) => {
      const normalized = validateAddress(address);
      const modResult = await client.getModule(normalized, module);
      let returnTypes: string[] = [];
      if (modResult.abi) {
        const decoded = decodeModuleAbi(normalized, modResult.abi);
        const fn = decoded.functions.find((f) => f.name === functionName);
        if (fn) {
          returnTypes = fn.returnTypes;
          const coerced = coerceArgs(decoded, functionName, args);
          const rawResults = await client.viewFunction(normalized, module, functionName, coerced.map(String));
          const decodedResults = decodeResults(returnTypes, rawResults as any[]);
          return JSON.stringify({ function: `${module}::${functionName}`, results: decodedResults }, null, 2);
        }
      }
      // Fallback
      const rawResults = await client.viewFunction(normalized, module, functionName, args.map(String));
      return JSON.stringify({ function: `${module}::${functionName}`, results: rawResults }, null, 2);
    },
  });
}

function createBuildEntryPayloadTool(client: AptosModuleClient) {
  return new DynamicStructuredTool({
    name: 'aptos_build_entry_payload',
    description: 'Build an entry function payload (unsigned transaction data) for a Move module. Returns the payload JSON — no signing occurs.',
    schema: z.object({
      address: z.string().describe('Account address (0x-prefixed hex)'),
      module: z.string().describe('Module name'),
      function: z.string().describe('Entry function name'),
      args: z.array(z.any()).default([]).describe('Arguments for the entry function'),
    }),
    func: async ({ address, module, function: functionName, args }) => {
      const normalized = validateAddress(address);
      const result = await client.getModule(normalized, module);
      if (!result.abi) {
        throw new Error(`No ABI found for module "${module}" at ${normalized}`);
      }
      const decoded = decodeModuleAbi(normalized, result.abi);
      const payload = buildEntryPayload(decoded, functionName, args);
      return JSON.stringify({ payload }, null, 2);
    },
  });
}

function createReadResourceTool(client: AptosModuleClient) {
  return new DynamicStructuredTool({
    name: 'aptos_read_resource',
    description: 'Read a resource at an account address on Aptos',
    schema: z.object({
      address: z.string().describe('Account address (0x-prefixed hex)'),
      resourceType: z.string().describe('Full resource type string (e.g. "0x1::coin::CoinStore<0x1::aptos_coin::AptosCoin>")'),
    }),
    func: async ({ address, resourceType }) => {
      const normalized = validateAddress(address);
      const resp = await (client as any).axiosClient.get(
        `/v1/accounts/${normalized}/resource/${encodeURIComponent(resourceType)}`
      );
      return JSON.stringify({ address: normalized, resourceType, data: resp.data }, null, 2);
    },
  });
}

// ─── Convenience re-exports ───
export { AptosModuleClient, decodeModuleAbi, coerceArgs, decodeResults, buildEntryPayload, validateAddress };
