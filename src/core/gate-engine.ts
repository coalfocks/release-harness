// ============================================================================
// Gate Engine — Runs applicable safety gates based on change categories
// ============================================================================

import { execSync } from "child_process";
import {
  ChangeCategory,
  ChangeTypeConfig,
  GateResult,
  GateStatus,
  GateType,
  HarnessConfig,
  DiffAnalysis,
} from "../types";
import { BaseGate, createGate } from "../gates";

export class GateEngine {
  private config: HarnessConfig;

  constructor(config: HarnessConfig) {
    this.config = config;
  }

  /**
   * Determine which gates apply based on the categories touched in the diff
   */
  getApplicableGates(analysis: DiffAnalysis): Map<GateType, ChangeCategory[]> {
    const gateMap = new Map<GateType, ChangeCategory[]>();

    for (const category of analysis.categories) {
      const categoryConfig = this.config.change_types[category];
      if (!categoryConfig) continue;

      for (const gate of categoryConfig.gates) {
        if (!gateMap.has(gate)) {
          gateMap.set(gate, []);
        }
        gateMap.get(gate)!.push(category);
      }
    }

    return gateMap;
  }

  /**
   * Run all applicable gates and collect results
   */
  async runGates(analysis: DiffAnalysis): Promise<GateResult[]> {
    const gateMap = this.getApplicableGates(analysis);
    const results: GateResult[] = [];

    for (const [gateType, categories] of gateMap) {
      const result = await this.runGate(gateType, categories, analysis);
      results.push(result);

      // Stop on failure unless it's a warning
      if (result.status === "fail") {
        break;
      }
    }

    return results;
  }

  private async runGate(
    gateType: GateType,
    categories: ChangeCategory[],
    analysis: DiffAnalysis
  ): Promise<GateResult> {
    const start = Date.now();

    try {
      // Get config for this gate from the first matching category
      const categoryConfig = this.getCategoryConfig(categories[0]);
      const gate: BaseGate = createGate(gateType, {
        config: this.config,
        categoryConfig,
        analysis,
      });

      const status = await gate.run();
      const durationMs = Date.now() - start;

      return {
        gate: gateType,
        status,
        message: gate.getMessage(),
        durationMs,
        artifacts: gate.getArtifacts(),
      };
    } catch (err: any) {
      return {
        gate: gateType,
        status: "fail",
        message: `Gate execution error: ${err.message}`,
        durationMs: Date.now() - start,
      };
    }
  }

  private getCategoryConfig(category: ChangeCategory): ChangeTypeConfig | undefined {
    return this.config.change_types[category];
  }
}
