import { DeploymentConfig, DeploymentStatus } from "../types";
import { IDeployer } from "./index";
import { PRInfo } from "../core/diff-analyzer";
import { execSync } from "child_process";

export class CustomDeployer implements IDeployer {
  private config: DeploymentConfig;

  constructor(config: DeploymentConfig) {
    this.config = config;
  }

  async deploy(prInfo: PRInfo): Promise<DeploymentStatus> {
    const env = this.config.environments[0];
    const version = prInfo.mergeCommitSha?.slice(0, 7) || "unknown";

    const deployCmd = env.provider_config?.deploy_command;
    if (!deployCmd) {
      return {
        environment: env.name,
        version,
        promoted: false,
        rolledBack: false,
      };
    }

    try {
      execSync(deployCmd, {
        stdio: "pipe",
        encoding: "utf-8",
        cwd: process.cwd(),
        timeout: 600000,
      });

      return {
        environment: env.name,
        version,
        promoted: true,
        rolledBack: false,
      };
    } catch (err: any) {
      throw new Error(`Custom deployment failed: ${err.message}`);
    }
  }

  async rollback(): Promise<void> {
    const env = this.config.environments[0];
    const rollbackCmd = env.provider_config?.rollback_command;

    if (!rollbackCmd) {
      console.log("No rollback command configured");
      return;
    }

    try {
      execSync(rollbackCmd, {
        stdio: "pipe",
        encoding: "utf-8",
        cwd: process.cwd(),
        timeout: 300000,
      });
    } catch (err: any) {
      throw new Error(`Custom rollback failed: ${err.message}`);
    }
  }
}
