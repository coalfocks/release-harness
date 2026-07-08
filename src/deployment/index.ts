// ============================================================================
// Deployer Factory — Pluggable deployment providers
// ============================================================================

import { DeploymentConfig, DeploymentStatus } from "../types";
import { PRInfo } from "../core/diff-analyzer";
import { AWSDeployer } from "./aws";
import { VercelDeployer } from "./vercel";
import { FlyDeployer } from "./fly";
import { CustomDeployer } from "./custom";

export interface IDeployer {
  deploy(prInfo: PRInfo): Promise<DeploymentStatus>;
  rollback(): Promise<void>;
}

export function createDeployer(config: DeploymentConfig): IDeployer | null {
  // Use the first environment's provider as primary
  const provider = config.environments[0]?.provider || "custom";

  switch (provider) {
    case "aws":
      return new AWSDeployer(config);
    case "vercel":
      return new VercelDeployer(config);
    case "fly":
      return new FlyDeployer(config);
    case "custom":
      return new CustomDeployer(config);
    default:
      return null;
  }
}
