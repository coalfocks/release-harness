import { DeploymentConfig, DeploymentStatus } from "../types";
import { IDeployer } from "./index";
import { PRInfo } from "../core/diff-analyzer";
import { execSync } from "child_process";

export class AWSDeployer implements IDeployer {
  private config: DeploymentConfig;

  constructor(config: DeploymentConfig) {
    this.config = config;
  }

  async deploy(prInfo: PRInfo): Promise<DeploymentStatus> {
    const env = this.config.environments[0];
    const version = prInfo.mergeCommitSha?.slice(0, 7) || "unknown";

    try {
      // Trigger CodeDeploy or ECS deployment
      // Uses AWS CLI — assumes credentials are in environment
      const cluster = env.provider_config?.cluster || process.env.ECS_CLUSTER;
      const service = env.provider_config?.service || process.env.ECS_SERVICE;
      const taskDef = env.provider_config?.task_definition || process.env.ECS_TASK_DEF;

      if (cluster && service && taskDef) {
        // Register new task definition with updated image
        execSync(
          `aws ecs register-task-definition --cli-input-json file://${taskDef}`,
          { stdio: "pipe", encoding: "utf-8" }
        );

        // Update service
        execSync(
          `aws ecs update-service --cluster ${cluster} --service ${service} --task-definition ${taskDef}`,
          { stdio: "pipe", encoding: "utf-8" }
        );

        // Wait for stable
        execSync(
          `aws ecs wait services-stable --cluster ${cluster} --services ${service}`,
          { stdio: "pipe", encoding: "utf-8", timeout: 600000 }
        );
      } else if (env.provider_config?.codedeploy_application) {
        // CodeDeploy-based deployment
        execSync(
          `aws deploy create-deployment ` +
            `--application-name ${env.provider_config.codedeploy_application} ` +
            `--deployment-group-name ${env.provider_config.codedeploy_group} ` +
            `--revision revisionType=GitHub,gitHubLocation.repository=${process.env.GITHUB_REPOSITORY},gitHubLocation.commitId=${prInfo.mergeCommitSha}`,
          { stdio: "pipe", encoding: "utf-8" }
        );
      }

      return {
        environment: env.name,
        version,
        promoted: true,
        rolledBack: false,
      };
    } catch (err: any) {
      throw new Error(`AWS deployment failed: ${err.message}`);
    }
  }

  async rollback(): Promise<void> {
    const env = this.config.environments[0];
    const cluster = env.provider_config?.cluster || process.env.ECS_CLUSTER;
    const service = env.provider_config?.service || process.env.ECS_SERVICE;

    if (cluster && service) {
      // Get previous task definition
      const current = execSync(
        `aws ecs describe-services --cluster ${cluster} --services ${service} --query 'services[0].taskDefinition' --output text`,
        { stdio: "pipe", encoding: "utf-8" }
      ).trim();

      const parts = current.split(":");
      const revision = parseInt(parts[parts.length - 1]);

      if (revision > 1) {
        const prevTaskDef = `${parts.slice(0, -1).join(":")}:${revision - 1}`;
        execSync(
          `aws ecs update-service --cluster ${cluster} --service ${service} --task-definition ${prevTaskDef}`,
          { stdio: "pipe", encoding: "utf-8" }
        );
        console.log(`Rolled back to task definition: ${prevTaskDef}`);
      }
    } else if (env.provider_config?.codedeploy_application) {
      // CodeDeploy automatic rollback
      execSync(
        `aws deploy stop-deployment --deployment-id ${process.env.CURRENT_DEPLOYMENT_ID} --auto-rollback-creation`,
        { stdio: "pipe", encoding: "utf-8" }
      );
    }
  }
}
