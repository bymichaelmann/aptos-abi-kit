/**
 * Aptos node client — fetches module ABI and calls view functions.
 */

import axios, { AxiosInstance } from 'axios';
import { Aptos, AptosConfig, Network } from '@aptos-labs/ts-sdk';
import {
  Network as NetType,
  ModuleFetchResult,
} from './types.js';
import { resolveNetworkUrl } from './utils.js';

/** Unified client that wraps both the Aptos SDK and raw REST calls. */
export class AptosModuleClient {
  private baseUrl: string;
  private axiosClient: AxiosInstance;
  private aptos: Aptos;

  constructor(network?: NetType, rpcUrl?: string) {
    this.baseUrl = resolveNetworkUrl(network, rpcUrl);

    this.axiosClient = axios.create({
      baseURL: this.baseUrl,
      timeout: 30_000,
      headers: { Accept: 'application/json' },
    });

    // Map our network string to the SDK's Network enum
    let sdkNetwork: Network;
    switch (network) {
      case 'mainnet':
        sdkNetwork = Network.MAINNET;
        break;
      case 'testnet':
        sdkNetwork = Network.TESTNET;
        break;
      case 'devnet':
        sdkNetwork = Network.DEVNET;
        break;
      case 'local':
        sdkNetwork = Network.LOCAL;
        break;
      default:
        sdkNetwork = Network.DEVNET;
    }

    const config = new AptosConfig({
      network: sdkNetwork,
      fullnode: this.baseUrl,
    });
    this.aptos = new Aptos(config);
  }

  /** Fetch a single module's ABI and bytecode info */
  async getModule(address: string, moduleName: string): Promise<ModuleFetchResult> {
    try {
      const resp = await this.axiosClient.get(
        `/v1/accounts/${address}/module/${moduleName}`
      );
      const data = resp.data as Record<string, unknown>;
      const abi = (data?.abi as Record<string, unknown>) ?? null;
      return { raw: data, abi };
    } catch (err: unknown) {
      if (axios.isAxiosError(err)) {
        const status = err.response?.status;
        if (status === 404) {
          throw new Error(
            `Module "${moduleName}" not found at address ${address} on ${this.baseUrl}`
          );
        }
        if (status === 400) {
          throw new Error(
            `Bad request: ${err.response?.data ?? err.message}`
          );
        }
        throw new Error(
          `Failed to fetch module: ${err.response?.data ?? err.message}`
        );
      }
      throw err;
    }
  }

  /** List all modules for an account (with pagination) */
  async listModules(address: string): Promise<Array<{ name: string; abi: Record<string, unknown> | null }>> {
    const modules: Array<{ name: string; abi: Record<string, unknown> | null }> = [];
    let cursor: string | undefined;
    const limit = 100;

    do {
      try {
        const resp = await this.axiosClient.get(`/v1/accounts/${address}/modules`, {
          params: { start: cursor, limit },
        });
        const items = resp.data as Array<Record<string, unknown>>;

        for (const item of items) {
          const bytecode = item.bytecode as string | undefined;
          const abi = (item?.abi as Record<string, unknown>) ?? null;
          // Extract name from the struct identifier inside ABI or from bytecode metadata
          let name = 'unknown';
          if (abi && (abi as Record<string, unknown>).name) {
            name = (abi as Record<string, unknown>).name as string;
          } else if (item.id) {
            const parts = (item.id as string).split('::');
            name = parts[parts.length - 1] ?? 'unknown';
          }
          modules.push({ name, abi });
        }

        // Check for pagination cursor in response headers
        const nextCursor = resp.headers['x-aptos-cursor'];
        cursor = nextCursor as string | undefined;
      } catch (err: unknown) {
        if (axios.isAxiosError(err)) {
          if (err.response?.status === 404) {
            throw new Error(`Account ${address} not found on ${this.baseUrl}`);
          }
          throw new Error(
            `Failed to list modules: ${err.response?.data ?? err.message}`
          );
        }
        throw err;
      }
    } while (cursor);

    return modules;
  }

  /** Call a view function */
  async viewFunction(
    address: string,
    moduleName: string,
    functionName: string,
    args: string[]
  ): Promise<unknown[]> {
    const payload = {
      function: `${address}::${moduleName}::${functionName}`,
      type_arguments: [] as string[],
      arguments: args,
    };

    try {
      const resp = await this.axiosClient.post('/v1/view', payload);
      return resp.data as unknown[];
    } catch (err: unknown) {
      if (axios.isAxiosError(err)) {
        throw new Error(
          `View function call failed: ${err.response?.data ?? err.message}`
        );
      }
      throw err;
    }
  }

  /** Get the Aptos SDK instance for advanced usage */
  getSdk(): Aptos {
    return this.aptos;
  }
}
