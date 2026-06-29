/**
 * MCP Server for aptos-abi-kit.
 *
 * Provides read-only tools for interacting with the Aptos blockchain
 * via the Model Context Protocol (stdio transport).
 *
 * Tools:
 *   aptos_list_modules       — List modules at an address
 *   aptos_inspect_module     — Fetch and decode a module's full ABI
 *   aptos_call_view          — Call any view function with coerced args
 *   aptos_build_entry_payload — Build entry function payload data
 *   aptos_read_resource      — Read a resource at an address
 */

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  ListToolsResultSchema,
  CallToolResultSchema,
} from '@modelcontextprotocol/sdk/types.js';
import { AptosModuleClient } from '../client.js';
import { decodeModuleAbi } from '../decoder.js';
import { coerceArgs, decodeResults } from '../runtime.js';
import { buildEntryPayload } from '../payload.js';
import { validateAddress } from '../utils.js';
import { Network, McpConfig } from '../types.js';

/**
 * Create an MCP server for Aptos ABI interaction.
 */
export function createMcpServer(config?: McpConfig): Server {
  const network: Network = config?.network || 'mainnet';
  const rpcUrl = config?.rpcUrl;
  const client = new AptosModuleClient(network, rpcUrl);

  const server = new Server(
    {
      name: 'aptos-abi-kit',
      version: '1.0.0',
    },
    {
      capabilities: {
        tools: {},
      },
    }
  );

  // ─── List Tools ───
  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: [
      {
        name: 'aptos_list_modules',
        description: 'List all Move modules published at an account address on Aptos',
        inputSchema: {
          type: 'object',
          properties: {
            address: {
              type: 'string',
              description: 'Account address (0x-prefixed hex)',
            },
          },
          required: ['address'],
        },
      },
      {
        name: 'aptos_inspect_module',
        description: 'Fetch and decode a Move module\'s full ABI (functions, structs, errors)',
        inputSchema: {
          type: 'object',
          properties: {
            address: {
              type: 'string',
              description: 'Account address (0x-prefixed hex)',
            },
            module: {
              type: 'string',
              description: 'Module name (e.g. "aptos_coin", "coin")',
            },
          },
          required: ['address', 'module'],
        },
      },
      {
        name: 'aptos_call_view',
        description: 'Call a view function on a Move module with coerced arguments and return decoded results',
        inputSchema: {
          type: 'object',
          properties: {
            address: {
              type: 'string',
              description: 'Account address (0x-prefixed hex)',
            },
            module: {
              type: 'string',
              description: 'Module name',
            },
            function: {
              type: 'string',
              description: 'View function name',
            },
            args: {
              type: 'array',
              items: { type: ['string', 'number', 'boolean'] },
              description: 'Arguments for the view function',
              default: [],
            },
          },
          required: ['address', 'module', 'function'],
        },
      },
      {
        name: 'aptos_build_entry_payload',
        description: 'Build an entry function payload (unsigned transaction data) for a Move module. Returns the payload JSON — no signing occurs.',
        inputSchema: {
          type: 'object',
          properties: {
            address: {
              type: 'string',
              description: 'Account address (0x-prefixed hex)',
            },
            module: {
              type: 'string',
              description: 'Module name',
            },
            function: {
              type: 'string',
              description: 'Entry function name',
            },
            args: {
              type: 'array',
              items: {},
              description: 'Arguments for the entry function',
              default: [],
            },
          },
          required: ['address', 'module', 'function'],
        },
      },
      {
        name: 'aptos_read_resource',
        description: 'Read a resource at an account address on Aptos',
        inputSchema: {
          type: 'object',
          properties: {
            address: {
              type: 'string',
              description: 'Account address (0x-prefixed hex)',
            },
            resourceType: {
              type: 'string',
              description: 'Full resource type string (e.g. "0x1::coin::CoinStore<0x1::aptos_coin::AptosCoin>")',
            },
          },
          required: ['address', 'resourceType'],
        },
      },
    ],
  }));

  // ─── Call Tool ───
  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const toolName = request.params.name;
    const args = request.params.arguments ?? {};

    try {
      switch (toolName) {
        case 'aptos_list_modules':
          return await handleListModules(client, args);
        case 'aptos_inspect_module':
          return await handleInspectModule(client, args);
        case 'aptos_call_view':
          return await handleCallView(client, args);
        case 'aptos_build_entry_payload':
          return await handleBuildEntryPayload(client, args);
        case 'aptos_read_resource':
          return await handleReadResource(client, args);
        default:
          return {
            content: [{ type: 'text', text: `Unknown tool: ${toolName}` }],
            isError: true,
          };
      }
    } catch (err: any) {
      return {
        content: [{ type: 'text', text: `Error: ${err.message}` }],
        isError: true,
      };
    }
  });

  return server;
}

async function handleListModules(client: AptosModuleClient, args: any) {
  const address = validateAddress(String(args.address));
  const modules = await client.listModules(address);
  const names = modules.map((m) => m.name);
  return {
    content: [
      {
        type: 'text',
        text: JSON.stringify({ address, modules: names, count: names.length }, null, 2),
      },
    ],
  };
}

async function handleInspectModule(client: AptosModuleClient, args: any) {
  const address = validateAddress(String(args.address));
  const moduleName = String(args.module);
  const result = await client.getModule(address, moduleName);
  if (!result.abi) {
    throw new Error(`No ABI found for module "${moduleName}" at ${address}`);
  }
  const decoded = decodeModuleAbi(address, result.abi);
  return {
    content: [
      {
        type: 'text',
        text: JSON.stringify(decoded, null, 2),
      },
    ],
  };
}

async function handleCallView(client: AptosModuleClient, args: any) {
  const address = validateAddress(String(args.address));
  const moduleName = String(args.module);
  const functionName = String(args.function);
  const viewArgs: any[] = Array.isArray(args.args) ? args.args : [];

  // Fetch the module ABI to decode results
  const modResult = await client.getModule(address, moduleName);
  let returnTypes: string[] = [];
  if (modResult.abi) {
    const decoded = decodeModuleAbi(address, modResult.abi);
    const fn = decoded.functions.find((f) => f.name === functionName);
    if (fn) {
      returnTypes = fn.returnTypes;
      // Coerce args using the runtime engine
      const coerced = coerceArgs(decoded, functionName, viewArgs);
      const rawResults = await client.viewFunction(
        address,
        moduleName,
        functionName,
        coerced.map(String)
      );
      const decodedResults = decodeResults(returnTypes, rawResults as any[]);
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({ function: `${moduleName}::${functionName}`, results: decodedResults }, null, 2),
          },
        ],
      };
    }
  }

  // Fallback: just call view and return raw
  const rawResults = await client.viewFunction(address, moduleName, functionName, viewArgs.map(String));
  return {
    content: [
      {
        type: 'text',
        text: JSON.stringify({ function: `${moduleName}::${functionName}`, results: rawResults }, null, 2),
      },
    ],
  };
}

async function handleBuildEntryPayload(client: AptosModuleClient, args: any) {
  const address = validateAddress(String(args.address));
  const moduleName = String(args.module);
  const functionName = String(args.function);
  const entryArgs: any[] = Array.isArray(args.args) ? args.args : [];

  // Fetch the module ABI to build typed payload
  const result = await client.getModule(address, moduleName);
  if (!result.abi) {
    throw new Error(`No ABI found for module "${moduleName}" at ${address}`);
  }
  const decoded = decodeModuleAbi(address, result.abi);
  const payload = buildEntryPayload(decoded, functionName, entryArgs);

  return {
    content: [
      {
        type: 'text',
        text: JSON.stringify({ payload }, null, 2),
      },
    ],
  };
}

async function handleReadResource(client: AptosModuleClient, args: any) {
  const address = validateAddress(String(args.address));
  const resourceType = String(args.resourceType);

  // Use axios client to read resource
  const resp = await (client as any).axiosClient.get(
    `/v1/accounts/${address}/resource/${encodeURIComponent(resourceType)}`
  );
  const data = resp.data;

  return {
    content: [
      {
        type: 'text',
        text: JSON.stringify({ address, resourceType, data }, null, 2),
      },
    ],
  };
}

// ─── Run standalone ───
const isDirectRun =
  process.argv[1]?.endsWith('mcp/index.js') ||
  process.argv[1]?.endsWith('mcp');

if (isDirectRun) {
  const config: McpConfig = {
    network: (process.env.APTOS_NETWORK as Network) || 'mainnet',
    rpcUrl: process.env.APTOS_RPC_URL || undefined,
  };
  const server = createMcpServer(config);
  const transport = new StdioServerTransport();
  server.connect(transport).catch((err) => {
    process.stderr.write(`MCP server error: ${err.message}\n`);
    process.exit(1);
  });
}
