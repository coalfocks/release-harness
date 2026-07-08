import { DeploymentConfig, DeploymentStatus } from "../types";
import { IDeployer } from "./index";
import { PRInfo } from "../core/diff-analyzer";
import { execSync } from "child_process";

export class FlyDeployer implements IDeployer {
  private config: DeploymentConfig;

  constructor(config: DeploymentConfig) {
    this.config = config;
  }

  async deploy(prInfo: PRInfo): Promise<DeploymentStatus> {
    const env = this.config.environments[0];
    const version = prInfo.mergeCommitSha?.slice(0, 7) || "unknown";

    try {
      const app = env.provider_config?.app || process.env.FLY_APP_NAME;

      execSync(
        `fly deploy --app ${app} --yes`,
        { stdio: "pipe", encoding: "utf-8", cwd: process.cwd() }
      );

      return {
        environment: env.name,
        version,
        promoted: true,
        rolledBack: false,
      };
    } catch (err: any) {
      throw new Error(`Fly.io deployment failed: ${err.message}`);
    }
  }

  async rollback(): Promise<void> {
    // Fly.io supports versioned releases
    const app = this.config.environments[0]?.provider_config?.app || process.env.FLY_APP_NAME;

    // Get current version
    const versions = execSync(
      `fly releases --app ${app} --json`,
      { stdio: "pipe", encoding: "utf-8" }
    );

    // Roll back to previous version
    try {
      execSync(
        `fly deploy --app ${app} --rollback`,
        { stdio: "pipe", encoding: "utf-8", cwd: process.cwd() }
      );
    } catch (err: any) {
      throw new Error(`Fly.io rollback failed: ${err.message}`);
    }
  }
}
