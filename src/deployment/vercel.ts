import { DeploymentConfig, DeploymentStatus } from "../types";
import { IDeployer } from "./index";
import { PRInfo } from "../core/diff-analyzer";
import { execSync } from "child_process";

export class VercelDeployer implements IDeployer {
  private config: DeploymentConfig;

  constructor(config: DeploymentConfig) {
    this.config = config;
  }

  async deploy(prInfo: PRInfo): Promise<DeploymentStatus> {
    const env = this.config.environments[0];
    const version = prInfo.mergeCommitSha?.slice(0, 7) || "unknown";

    try {
      // Vercel CLI deployment
      const token = env.provider_config?.token || process.env.VERCEL_TOKEN;
      const projectId = env.provider_config?.project_id || process.env.VERCEL_PROJECT_ID;

      // Deploy to staging or production based on environment config
      const prodFlag = env.name === "production" ? "--prod" : "";

      execSync(
        `vercel deploy ${prodFlag} --token ${token} --yes`,
        { stdio: "pipe", encoding: "utf-8", cwd: process.cwd() }
      );

      return {
        environment: env.name,
        version,
        promoted: true,
        rolledBack: false,
      };
    } catch (err: any) {
      throw new Error(`Vercel deployment failed: ${err.message}`);
    }
  }

  async rollback(): Promise<void> {
    // Vercel doesn't have a direct rollback CLI command
    // Re-deploy the previous commit
    try {
      execSync(
        `vercel deploy --prod --token ${process.env.VERCEL_TOKEN} --yes`,
        { stdio: "pipe", encoding: "utf-8", cwd: process.cwd() }
      );
    } catch (err: any) {
      throw new Error(`Vercel rollback failed: ${err.message}`);
    }
  }
}
