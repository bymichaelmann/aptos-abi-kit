#!/usr/bin/env node

/**
 * Commander CLI definition for move-insight.
 */

import { Command } from 'commander';
import { main } from './index.js';

export function createProgram(): Command {
  const program = new Command();

  program
    .name('move-insight')
    .description('Aptos Move Module Explorer & TypeScript Code Generator')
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
      // Commander's argument parsing may place args differently depending on version;
      // we normalize: if `options` is actually the args array, handle it
      const fnName = options.function || options?.function;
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
