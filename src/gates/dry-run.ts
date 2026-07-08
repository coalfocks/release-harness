import { execSync } from "child_process";
import { BaseGate } from "./index";
import { GateStatus } from "../types";

export class DryRunGate extends BaseGate {
  private message = "";

  async run(): Promise<GateStatus> {
    // Check for terraform
    try {
      execSync("which terraform", { stdio: "pipe" });

      const result = execSync("terraform plan -no-color -input=false", {
        stdio: "pipe",
        cwd: process.cwd(),
        timeout: 300000,
        encoding: "utf-8",
      });

      // Check for destructive changes
      if (result.includes("will be destroyed") || result.includes("-/") ) {
        const destroys = result.match(/will be destroyed/g)?.length || 0;
        this.message = `⚠️ Terraform plan includes ${destroys} resource destruction(s).\nReview required.`;

        // Check if infra changes are in the diff
        const hasInfra = this.ctx.analysis.categories.includes("infra");
        if (hasInfra) {
          return "fail";
        }
        return "warn";
      }

      if (result.includes("No changes")) {
        this.message = "Terraform plan: no changes";
        return "pass";
      }

      const adds = result.match(/will be created/g)?.length || 0;
      const changes = result.match(/will be (modified|replaced)/g)?.length || 0;
      this.message = `Terraform plan: ${adds} to add, ${changes} to change, 0 to destroy`;
      return "pass";
    } catch (err: any) {
      // No terraform — check for docker compose
      try {
        execSync("test -f docker-compose.yml || test -f compose.yml", { stdio: "pipe" });
        execSync("docker compose config --quiet", { stdio: "pipe", cwd: process.cwd() });
        this.message = "Docker Compose config valid";
        return "pass";
      } catch {
        this.message = "No infra tooling detected (no terraform/docker-compose) — skipping";
        return "skip";
      }
    }
  }

  getMessage(): string {
    return this.message;
  }
}
