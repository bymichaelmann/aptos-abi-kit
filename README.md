# move-insight

**Aptos Move Module Explorer & TypeScript Code Generator**

`move-insight` is a CLI tool for Move developers on Aptos. It fetches on-chain Move modules, displays their ABI (functions, structs, events, errors) in a clean terminal UI, and generates TypeScript client code for interacting with the module.

No equivalent CLI tool exists in the Aptos ecosystem for this purpose — you no longer need a web browser or explorer to inspect modules or bootstrap client integration.

## Features

- **Inspect** — Fetch and display any Move module's full ABI: entry functions, view functions, public functions, structs, events, errors, and generic type parameters
- **Generate** — Produce typed TypeScript client code for any module using `@aptos-labs/ts-sdk`
- **View** — Call view functions directly from the terminal and see results
- **List** — List all modules published by an account address
- Clean colored terminal output (via chalk and cli-table3)
- JSON output mode for piping into other tools
- Supports mainnet, testnet, devnet, and local networks
- Custom RPC URL support

## Installation

```bash
npm install -g move-insight
```

Or use directly with `npx`:

```bash
npx move-insight --help
```

## Quick Start

### Inspect a module

Fetch and display the Aptos coin module on mainnet:

```bash
move-insight inspect 0x1 --module aptos_coin -n mainnet
```

Output shows:
- Module metadata (name, address, version)
- Entry functions with parameters and types
- View functions
- Struct definitions (resources, events)
- Error codes and messages

### Generate TypeScript client code

Generate a typed client for the coin module:

```bash
move-insight generate 0x1 --module aptos_coin -n mainnet -o aptos_coin.ts
```

This produces a TypeScript client file with:
- Import statements for `@aptos-labs/ts-sdk`
- TypeScript interfaces for all structs
- Typed payload builders for entry functions
- Transaction submission wrappers (work-in-progress, part of milestone 2)
- View function wrappers

### Call a view function

```bash
move-insight view 0x1 --module coin --function decimals -n mainnet
```

### List modules at an address

```bash
move-insight list 0x1 -n mainnet
```

## Commands

### `move-insight inspect <address> --module <name> [options]`

Fetch and display a Move module's ABI.

| Option | Description | Default |
|--------|-------------|---------|
| `-n, --network` | Network: mainnet, testnet, devnet, local | devnet |
| `-r, --rpc-url` | Custom RPC URL override | — |
| `--json` | Output raw JSON instead of formatted table | — |
| `-o, --output` | Save output to file | stdout |

### `move-insight generate <address> --module <name> [options]`

Generate TypeScript client code for a Move module.

| Option | Description | Default |
|--------|-------------|---------|
| `-n, --network` | Network: mainnet, testnet, devnet, local | devnet |
| `-r, --rpc-url` | Custom RPC URL override | — |
| `-o, --output` | Output file for generated code | stdout |

### `move-insight view <address> --module <name> --function <name> [args...] [options]`

Call a view function and display the result.

| Option | Description | Default |
|--------|-------------|---------|
| `-n, --network` | Network: mainnet, testnet, devnet, local | devnet |
| `-r, --rpc-url` | Custom RPC URL override | — |
| `--json` | Output raw JSON | — |

### `move-insight list <address> [options]`

List all modules published by an address.

| Option | Description | Default |
|--------|-------------|---------|
| `-n, --network` | Network: mainnet, testnet, devnet, local | devnet |
| `-r, --rpc-url` | Custom RPC URL override | — |
| `--json` | Output raw JSON | — |
| `-o, --output` | Save output to file | stdout |

## Examples

```bash
# Inspect the aptos_account module on testnet
move-insight inspect 0x1 --module aptos_account -n testnet

# Generate client code for a custom module on devnet
move-insight generate 0x1234...abcd --module my_module -o my_module.ts

# View function with arguments
move-insight view 0x1 --module coin --function balance --json \
  "0xabc...def" -n mainnet

# List modules and save to file
move-insight list 0x1 -n mainnet -o modules.json

# Inspect with custom RPC endpoint
move-insight inspect 0x1 --module aptos_coin -r https://my-rpc.example.com
```

## Why move-insight?

Move developers on Aptos currently need to:
- Open a block explorer in a browser to see module ABIs
- Manually write TypeScript wrappers for each function
- Use the Aptos CLI for basic account queries

`move-insight` solves all of these:
- **Inspect any module** from the terminal — no browser needed
- **Generate client code instantly** — saves hours of boilerplate
- **View functions** without writing one-off scripts
- **List modules** to discover what's published at an address

## Development

```bash
# Clone and install
git clone https://github.com/bymichaelmann/move-insight.git
cd move-insight
npm install

# Build
npm run build

# Test
npm test
```

### Project Structure

```
move-insight/
├── src/
│   ├── index.ts       # Entry point — exports main()
│   ├── cli.ts         # Commander CLI definition
│   ├── client.ts      # Aptos node client — fetches module ABI
│   ├── decoder.ts     # Decodes Move module ABI into structured format
│   ├── display.ts     # Terminal output formatter (chalk + cli-table3)
│   ├── codegen.ts     # TypeScript code generator
│   ├── types.ts       # TypeScript interfaces
│   └── utils.ts       # Helpers (network parsing, address validation)
└── tests/
    └── move-insight.test.ts
```

## Contributing

Contributions are welcome! Please open an issue or submit a pull request on [GitHub](https://github.com/bymichaelmann/move-insight).

- Report bugs and feature requests via GitHub issues
- Follow the existing code style (TypeScript, strict mode)
- Add tests for new functionality
- Run `npm test` before submitting

## License

MIT — see [LICENSE](LICENSE) for details.

## Author

Michael Mann — [michaelmann@disroot.org](mailto:michaelmann@disroot.org)
