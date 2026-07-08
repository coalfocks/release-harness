// ============================================================================
// Harness Orchestrator — The main pipeline that ties everything together
// ============================================================================

import { HarnessConfig, HarnessResult, GateResult } from "../types";
import { loadConfig } from "./config";
import { analyzeDiff, PRInfo } from "./diff-analyzer";
import { GateEngine } from "./gate-engine";
import { createMonitor } from "../monitoring";
import { createDeployer } from "../deployment";
import { createNotifier } from "../notifications";
import { createAnalyzer } from "../analysis";

export class Harness {
  private config: HarnessConfig;
  private gateEngine: GateEngine;

  constructor(configPath?: string) {
    this.config = loadConfig(configPath);
    this.gateEngine = new GateEngine(this.config);
  }

  async run(prInfo: PRInfo): Promise<HarnessResult> {
    const timestamp = new Date().toISOString();

    // 1. Analyze the diff
    const analyzer = createAnalyzer(this.config.analysis);
    const analysis = analyzer
      ? await analyzer.enhanceAnalysis(analyzeDiff(prInfo, this.config), prInfo)
      : analyzeDiff(prInfo, this.config);

    // 2. Run safety gates
    const gateResults = await this.gateEngine.runGates(analysis);

    // Check for blocking failures
    const hasFailures = gateResults.some((r) => r.status === "fail");
    if (hasFailures) {
      const result: HarnessResult = {
        prNumber: prInfo.number,
        repo: `${prInfo.baseSha}..${prInfo.headSha}`,
        analysis,
        gateResults,
        overallStatus: "failed",
        timestamp,
      };
      await this.notify(result);
      return result;
    }

    // Check for manual approval needed
    const needsApproval = gateResults.some((r) => r.status === "pending");
    if (needsApproval) {
      const result: HarnessResult = {
        prNumber: prInfo.number,
        repo: `${prInfo.baseSha}..${prInfo.headSha}`,
        analysis,
        gateResults,
        overallStatus: "blocked",
        timestamp,
      };
      await this.notify(result);
      return result;
    }

    // 3. Deploy (if configured)
    let deploymentStatus;
    if (this.config.deployment) {
      const deployer = createDeployer(this.config.deployment);
      if (deployer) {
        deploymentStatus = await deployer.deploy(prInfo);
      }
    }

    // 4. Monitor (if configured)
    let monitoringStatus;
    if (this.config.monitoring && this.config.monitoring.provider !== "none") {
      const monitor = createMonitor(this.config.monitoring);
      if (monitor) {
        monitoringStatus = await monitor.watch();

        // Auto-rollback if threshold breached
        if (
          monitoringStatus?.errorRate &&
          this.config.monitoring.error_threshold &&
          monitoringStatus.errorRate > this.config.monitoring.error_threshold
        ) {
          if (deploymentStatus && this.config.deployment) {
            const deployer = createDeployer(this.config.deployment);
            await deployer?.rollback();
            deploymentStatus.rolledBack = true;
          }
        }
      }
    }

    const overallStatus = deploymentStatus?.rolledBack ? "rolled-back" : "success";

    const result: HarnessResult = {
      prNumber: prInfo.number,
      repo: `${prInfo.baseSha}..${prInfo.headSha}`,
      analysis,
      gateResults,
      deploymentStatus,
      monitoringStatus,
      overallStatus,
      timestamp,
    };

    // 5. Notify
    await this.notify(result);

    return result;
  }

  private async notify(result: HarnessResult): Promise<void> {
    if (!this.config.notifications || this.config.notifications.provider === "none") return;

    const notifier = createNotifier(this.config.notifications);
    if (notifier) {
      await notifier.notify(result);
    }
  }
}
