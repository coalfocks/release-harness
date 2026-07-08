import { execSync } from "child_process";
import { BaseGate } from "./index";
import { GateStatus } from "../types";

export class SnapshotGate extends BaseGate {
  private message = "";

  async run(): Promise<GateStatus> {
    const lang = this.ctx.config.project.language.toLowerCase();

    if (lang !== "typescript" && lang !== "javascript") {
      this.message = "Snapshot tests only available for JS/TS";
      return "skip";
    }

    try {
      execSync("npx jest --testPathPattern=\\.(snapshot|visual) --ci", {
        stdio: "pipe",
        cwd: process.cwd(),
        timeout: 180000,
      });
      this.message = "Snapshot tests passed";
      return "pass";
    } catch (err: any) {
      // Check if snapshots need updating vs actual mismatch
      const output = err.stdout?.toString() || "";
      if (output.includes("snapshot is obsolete")) {
        this.message = "Obsolete snapshots detected — update with --updateSnapshot";
        return "warn";
      }
      this.message = `Snapshot mismatch:\n${output.slice(-500)}`;
      return "fail";
    }
  }

  getMessage(): string {
    return this.message;
  }
}
