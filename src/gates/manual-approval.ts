import { BaseGate } from "./index";
import { GateStatus } from "../types";
import { execSync } from "child_process";

export class ManualApprovalGate extends BaseGate {
  private message = "";

  async run(): Promise<GateStatus> {
    const approvers = this.ctx.categoryConfig?.approvers || [];

    // In CI mode, block and emit a pending status
    const isCI = !!process.env.CI || !!process.env.GITHUB_ACTIONS;

    if (isCI) {
      // In CI, we can't truly block — emit a pending status with approver info
      const riskLevel = this.ctx.analysis.riskLevel;
      const riskReasons = this.ctx.analysis.riskReasons.join("\n  - ");

      this.message = [
        `🚨 Manual approval required`,
        ``,
        `Risk level: ${riskLevel.toUpperCase()}`,
        `Reasons:`,
        `  - ${riskReasons || "Category requires manual review"}`,
        ``,
        `Approvers: ${approvers.join(", ") || "@owner"}`,
        ``,
        `To approve: comment '/release-harness approve' on the PR`,
      ].join("\n");

      return "pending";
    }

    // In local mode, prompt for confirmation
    const readline = require("readline");
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });

    return new Promise<GateStatus>((resolve) => {
      rl.question(
        `Manual approval required for ${this.ctx.analysis.categories.join(", ")} changes.\n` +
          `Risk: ${this.ctx.analysis.riskLevel}\n` +
          `Approve? (y/N): `,
        (answer: string) => {
          rl.close();
          if (answer.toLowerCase() === "y" || answer.toLowerCase() === "yes") {
            this.message = "Approved by user";
            resolve("pass");
          } else {
            this.message = "Rejected by user";
            resolve("fail");
          }
        }
      );
    });
  }

  getMessage(): string {
    return this.message;
  }
}
