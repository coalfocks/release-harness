// ============================================================================
// Gate Base — Interface and factory for all safety gates
// ============================================================================

import { GateStatus, GateType, HarnessConfig, ChangeTypeConfig, DiffAnalysis } from "../types";
import { LintGate } from "./lint";
import { TestGate } from "./test";
import { SnapshotGate } from "./snapshot";
import { IntegrationGate } from "./integration";
import { SmokeGate } from "./smoke";
import { SecurityScanGate } from "./security-scan";
import { DryRunGate } from "./dry-run";
import { ManualApprovalGate } from "./manual-approval";

export interface GateContext {
  config: HarnessConfig;
  categoryConfig?: ChangeTypeConfig;
  analysis: DiffAnalysis;
}

export abstract class BaseGate {
  protected ctx: GateContext;

  constructor(ctx: GateContext) {
    this.ctx = ctx;
  }

  abstract run(): Promise<GateStatus>;
  abstract getMessage(): string;
  getArtifacts(): Record<string, string> | undefined {
    return undefined;
  }
}

export function createGate(type: GateType, ctx: GateContext): BaseGate {
  switch (type) {
    case "lint":
      return new LintGate(ctx);
    case "test":
      return new TestGate(ctx);
    case "snapshot":
      return new SnapshotGate(ctx);
    case "integration":
      return new IntegrationGate(ctx);
    case "smoke":
      return new SmokeGate(ctx);
    case "security-scan":
      return new SecurityScanGate(ctx);
    case "dry-run":
      return new DryRunGate(ctx);
    case "manual-approval":
      return new ManualApprovalGate(ctx);
    default:
      throw new Error(`Unknown gate type: ${type}`);
  }
}
