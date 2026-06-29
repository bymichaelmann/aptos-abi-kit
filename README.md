# aptos-abi-kit

**ABI-driven runtime interaction primitive for Aptos**

`aptos-abi-kit` lets you inspect Move modules, call view functions, coerce arguments, decode results, and build entry payloads for **any** contract on Aptos — with zero adapters. It works as a library, an MCP server, or a LangChain tool binding.

## Features

- **Inspect** any module's ABI — functions, structs, errors, events — from code or CLI
- **Call view functions** with automatic argument coercion and result decoding
- **Build entry payloads** — typed, ready for `@aptos-labs/ts-sdk` transaction building
- **Validate calls** before sending — agent-friendly error messages
- **Runtime type engine** — coerce JSON args into Move types (`u64`, `address`, `vector<T>`, `Option<T>`, `String`)
- **CLI** — inspect, generate TS client code, view functions, list modules
- **MCP server** — stdio transport, 5 read-only tools for AI agents
- **LangChain bindings** — `StructuredTool` instances for every MCP tool

## Installation

```bash
npm install aptos-abi-kit
```

Or use directly with `npx`:

```bash
npx aptos-abi-kit --help
```

## Usage

### 1. Library API

```typescript
import { AptosModuleClient, decodeModuleAbi, coerceArgs, decodeValue, buildEntryPayload } from 'aptos-abi-kit';

// Create a client
const client = new AptosModuleClient('mainnet');

// Fetch a module
const result = await client.getModule('0x1', 'aptos_coin');
const decoded = decodeModuleAbi('0x1', result.abi!);

// Call a view function
const raw = await client.viewFunction('0x1', 'coin', 'decimals', []);
const decimals = decodeValue('u8', raw[0]);

// Build an entry payload
const payload = buildEntryPayload(decoded, 'mint', ['0xabc', '1000']);
// -> { function: '0x1::aptos_coin::mint', functionArguments: ['0xabc', '1000'] }

// Validate a call
import { validateCall } from 'aptos-abi-kit';
const validation = validateCall(decoded, 'mint', ['0xabc', '1000'], { expectEntry: true });
console.log(validation.valid); // true
```

### 2. MCP Server

Run the MCP server with stdio transport:

```bash
# Default (mainnet)
npx aptos-abi-kit-mcp

# With environment variables
APTOS_NETWORK=mainnet npx aptos-abi-kit-mcp
APTOS_RPC_URL=https://api.mainnet.aptoslabs.com npx aptos-abi-kit-mcp
```

Or programmatically:

```typescript
import { createMcpServer } from 'aptos-abi-kit/mcp';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';

const server = createMcpServer({ network: 'mainnet' });
const transport = new StdioServerTransport();
await server.connect(transport);
```

**Available MCP tools:**

| Tool | Description |
|------|-------------|
| `aptos_list_modules` | List all modules at an address |
| `aptos_inspect_module` | Fetch and decode a module's full ABI |
| `aptos_call_view` | Call any view function with coerced args, return decoded results |
| `aptos_build_entry_payload` | Build entry function payload (no signing) |
| `aptos_read_resource` | Read a resource at an address |

### 3. LangChain Agent Tool

```typescript
import { createAptosTools } from 'aptos-abi-kit/langchain';

const tools = createAptosTools({ network: 'mainnet' });

// Use with any LangChain agent
const agent = await createReactAgent({
  llm: model,
  tools: [
    tools.aptosListModulesTool,
    tools.aptosInspectModuleTool,
    tools.aptosCallViewTool,
    tools.aptosBuildEntryPayloadTool,
    tools.aptosReadResourceTool,
  ],
});
```

### 4. CLI

```bash
# Inspect a module
aptos-abi-kit inspect 0x1 --module aptos_coin -n mainnet

# Generate TypeScript client code
aptos-abi-kit generate 0x1 --module aptos_coin -n mainnet -o aptos_coin.ts

# Call a view function
aptos-abi-kit view 0x1 --module coin --function decimals -n mainnet

# List modules at an address
aptos-abi-kit list 0x1 -n mainnet --json
```

## API Reference

### Core

| Export | Description |
|--------|-------------|
| `AptosModuleClient` | HTTP client for Aptos REST API (fetch modules, call views, list modules) |
| `decodeModuleAbi(address, abi)` | Parse raw ABI JSON into structured `DecodedModule` |
| `coerceArgs(module, fn, args)` | Coerce JSON args for a function by its Move type signature |
| `decodeValue(moveType, value)` | Decode on-chain JSON values into friendly JS types |
| `decodeResults(returnTypes, results)` | Decode an array of view function results |
| `validateCall(module, fn, args, opts?)` | Validate a function call with friendly errors |
| `buildEntryPayload(module, fn, args)` | Build `InputEntryFunctionData` payload |

### Utilities

| Export | Description |
|--------|-------------|
| `validateAddress(addr)` | Validate and normalize an Aptos address |
| `resolveNetworkUrl(network, rpcUrl?)` | Resolve network to REST API URL |
| `normalizeMoveType(type)` | Normalize a Move type string for display |
| `formatAddress(addr)` | Format address for display (shorten long ones) |

### CLI Commands

| Command | Description |
|---------|-------------|
| `inspect <addr> --module <name>` | Fetch and display module ABI |
| `generate <addr> --module <name>` | Generate TypeScript client code |
| `view <addr> --module <name> --function <name>` | Call a view function |
| `list <addr>` | List modules at an address |

## Development

```bash
git clone https://github.com/bymichaelmann/aptos-abi-kit.git
cd aptos-abi-kit
npm install
npm run build
npm test
```

### Project Structure

```
aptos-abi-kit/
├── src/
│   ├── index.ts          # Entry point — library exports + CLI
│   ├── cli.ts            # Commander CLI definition
│   ├── client.ts         # Aptos node client
│   ├── decoder.ts        # Module ABI decoder
│   ├── runtime.ts        # Type coercion and result decoding engine
│   ├── validate.ts       # Function call validator
│   ├── payload.ts        # Entry payload builder
│   ├── codegen.ts        # TypeScript code generator (legacy)
│   ├── display.ts        # Terminal display formatter
│   ├── types.ts          # TypeScript interfaces
│   ├── utils.ts          # Helpers
│   ├── mcp/
│   │   └── index.ts      # MCP server (stdio transport)
│   └── langchain/
│       └── index.ts      # LangChain tool bindings
└── tests/
    └── aptos-abi-kit.test.ts
```

## License

MIT — see [LICENSE](LICENSE) for details.

## Author

Michael Mann — [michaelmann@disroot.org](mailto:michaelmann@disroot.org)
