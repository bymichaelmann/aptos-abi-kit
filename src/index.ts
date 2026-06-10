#!/usr/bin/env node

/**
 * Entry point for move-insight CLI.
 *
 * Handles command dispatch: inspect, generate, view, list.
 */

import fs from 'fs';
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
import { createProgram } from './cli.js';

export type Command = 'inspect' | 'generate' | 'view' | 'list';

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
  command: Command,
  address: string,
  options: CommandOptions
): Promise<void> {
  try {
    const normalizedAddress = validateAddress(address);
    const network = (options.network as Network) || 'devnet';
    const client = new AptosModuleClient(network, options.rpcUrl);

    switch (command) {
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

// If run directly (not imported by tests)
const isDirectRun = process.argv[1]?.endsWith('index.js') ||
  process.argv[1]?.endsWith('move-insight');
if (isDirectRun) {
  const program = createProgram();
  program.parse(process.argv);
}
