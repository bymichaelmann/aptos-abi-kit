#!/usr/bin/env node

/**
 * Commander CLI definition for aptos-abi-kit.
 *
 * Defines commands: inspect, generate, view, list.
 * Re-uses the core engine from client.ts, decoder.ts, display.ts.
 */

import fs from 'fs';
import { Command as CommanderCommand } from 'commander';
import { AptosModuleClient } from './client.js';
import { decodeModuleAbi } from './decoder.js';
import {
  renderModule,
  renderModuleList,
  renderViewResult,
  renderError,
} from './display.js';
import { generateTsClient } from './codegen.js';
import { validateAddress } from './utils.js';
import { DecodedModule, Network } from './types.js';

export type CliCommand = 'inspect' | 'generate' | 'view' | 'list';

export interface CommandOptions {
  module?: string;
  network?: string;
  rpcUrl?: string;
  json?: boolean;
  output?: string;
  function?: string;
  args?: string[];
}

/**
 * Main entry point invoked by Commander actions.
 */
export async function main(
  command: CliCommand,
  address: string,
  options: CommandOptions
): Promise<void> {
  try {
    const normalizedAddress = validateAddress(address);
    const network = (options.network as Network) || 'devnet';
    const client = new AptosModuleClient(network, options.rpcUrl);

    const cmd: CliCommand = command as CliCommand;
    switch (cmd) {
      case 'inspect':
        await handleInspect(client, normalizedAddress, options);
        break;
      case 'generate':
        await handleGenerate(client, normalizedAddress, options);
        break;
      case 'view':
        await handleView(client, normalizedAddress, options);
        break;
      case 'list':
        await handleList(client, normalizedAddress, options);
        break;
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    const output = renderError(message);
    process.stderr.write(output + '\n');
    process.exit(1);
  }
}

async function handleInspect(
  client: AptosModuleClient,
  address: string,
  options: CommandOptions
): Promise<void> {
  const moduleName = options.module;
  if (!moduleName) {
    throw new Error('--module is required for inspect command');
  }

  const result = await client.getModule(address, moduleName);
  if (!result.abi) {
    throw new Error(`No ABI found for module "${moduleName}" at ${address}`);
  }

  const decoded = decodeModuleAbi(address, result.abi);

  if (options.json) {
    const jsonOutput = JSON.stringify({ module: decoded, raw: result.raw }, null, 2);
    emitOutput(jsonOutput, options.output);
  } else {
    const display = renderModule(decoded);
    emitOutput(display, options.output);
  }
}

async function handleGenerate(
  client: AptosModuleClient,
  address: string,
  options: CommandOptions
): Promise<void> {
  const moduleName = options.module;
  if (!moduleName) {
    throw new Error('--module is required for generate command');
  }

  const result = await client.getModule(address, moduleName);
  if (!result.abi) {
    throw new Error(`No ABI found for module "${moduleName}" at ${address}`);
  }

  const decoded = decodeModuleAbi(address, result.abi);
  const generatedCode = generateTsClient(decoded);

  emitOutput(generatedCode, options.output);
}

async function handleView(
  client: AptosModuleClient,
  address: string,
  options: CommandOptions
): Promise<void> {
  const moduleName = options.module;
  const functionName = options.function;
  const args = options.args ?? [];

  if (!moduleName) {
    throw new Error('--module is required for view command');
  }
  if (!functionName) {
    throw new Error('--function is required for view command');
  }

  const result = await client.viewFunction(address, moduleName, functionName, args);

  if (options.json) {
    emitOutput(JSON.stringify(result, null, 2), options.output);
  } else {
    const display = renderViewResult(`${moduleName}::${functionName}`, result);
    emitOutput(display, options.output);
  }
}

async function handleList(
  client: AptosModuleClient,
  address: string,
  options: CommandOptions
): Promise<void> {
  const modules = await client.listModules(address);

  if (options.json) {
    emitOutput(JSON.stringify(modules, null, 2), options.output);
  } else {
    const display = renderModuleList(address, modules);
    emitOutput(display, options.output);
  }
}

/** Write output to stdout or to a file */
function emitOutput(content: string, outputFile?: string): void {
  if (outputFile) {
    fs.writeFileSync(outputFile, content, 'utf-8');
    process.stdout.write(`Output written to ${outputFile}\n`);
  } else {
    process.stdout.write(content + '\n');
  }
}

export function createProgram(): CommanderCommand {
  const program = new CommanderCommand();

  program
    .name('aptos-abi-kit')
    .description('ABI-driven runtime interaction primitive for Aptos')
    .version('1.0.0')
    .helpOption('-h, --help', 'Display help information');

  // ── inspect command ──
  program
    .command('inspect')
    .description('Fetch and display a Move module\'s ABI (functions, structs, errors)')
    .argument('<address>', 'Account address (0x-prefixed hex)')
    .requiredOption('--module <name>', 'Module name (e.g. "coin", "aptos_account")')
    .option('-n, --network <network>', 'Network: mainnet, testnet, devnet, local', 'devnet')
    .option('-r, --rpc-url <url>', 'Custom RPC URL override')
    .option('--json', 'Output raw JSON instead of formatted table')
    .option('-o, --output <file>', 'Save output to file')
    .action(async (address, options) => {
      await main('inspect', address, options);
    });

  // ── generate command ──
  program
    .command('generate')
    .description('Generate TypeScript client code for a Move module')
    .argument('<address>', 'Account address (0x-prefixed hex)')
    .requiredOption('--module <name>', 'Module name (e.g. "coin", "aptos_account")')
    .option('-n, --network <network>', 'Network: mainnet, testnet, devnet, local', 'devnet')
    .option('-r, --rpc-url <url>', 'Custom RPC URL override')
    .option('-o, --output <file>', 'Output file for generated code (default: stdout)')
    .action(async (address, options) => {
      await main('generate', address, options);
    });

  // ── view command ──
  program
    .command('view')
    .description('Call a view function on a module and display the result')
    .argument('<address>', 'Account address (0x-prefixed hex)')
    .requiredOption('--module <name>', 'Module name')
    .requiredOption('--function <name>', 'View function name')
    .argument('[args...]', 'Arguments to pass to the view function')
    .option('-n, --network <network>', 'Network: mainnet, testnet, devnet, local', 'devnet')
    .option('-r, --rpc-url <url>', 'Custom RPC URL override')
    .option('--json', 'Output raw JSON')
    .action(async (address, args, options) => {
      const actualArgs = Array.isArray(args) ? args : [];
      await main('view', address, { ...options, function: options.function, args: actualArgs });
    });

  // ── list command ──
  program
    .command('list')
    .description('List all modules published by an account address')
    .argument('<address>', 'Account address (0x-prefixed hex)')
    .option('-n, --network <network>', 'Network: mainnet, testnet, devnet, local', 'devnet')
    .option('-r, --rpc-url <url>', 'Custom RPC URL override')
    .option('--json', 'Output raw JSON')
    .option('-o, --output <file>', 'Save output to file')
    .action(async (address, options) => {
      await main('list', address, options);
    });

  return program;
}
