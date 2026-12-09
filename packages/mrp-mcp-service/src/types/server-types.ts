import type { MrpProducerClient } from "@mrp/producer-sdk";

export interface MrpMcpServiceOptions {
  client: MrpProducerClient;
}

export interface RunningMrpMcpHttpService {
  host: string;
  port: number;
  close(): Promise<void>;
}

export interface MrpMcpHttpServiceOptions {
  port: number;
  host?: string;
  apiKeys?: string[];
}
