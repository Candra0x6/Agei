import type { Address, IntegrationDescriptor, IntegrationStatus, IntegrationView } from "@agei/shared";
import type { AnyOperation } from "../engine/operation";

export type StatusContext = { ownerAddress: Address; connected: boolean };

export type StatusResult = {
  status: IntegrationStatus;
  reason?: string;
  detail?: IntegrationView["detail"];
};

export interface IntegrationAdapter {
  descriptor: IntegrationDescriptor;
  status(ctx: StatusContext): Promise<StatusResult>;
  operations: readonly AnyOperation[];
}
