import { execSync } from "child_process";
import { BaseGate } from "./index";
import { GateStatus } from "../types";

export class IntegrationGate extends BaseGate {
  private message = "";

  async run(): Promise<GateStatus> {
    const lang = this.ctx.config.project.language.toLowerCase();

    try {
      let cmd: string;
      switch (lang) {
        case "typescript":
        case "javascript":
          cmd = "npm run test:integration";
          break;
        case "python":
          cmd = "pytest tests/integration/ -v";
          break;
        case "go":
          cmd = "go test -tags=integration ./...";
          break;
        default:
          this.message = `Integration tests not configured for ${lang}`;
          return "skip";
      }

      execSync(cmd, { stdio: "pipe", cwd: process.cwd(), timeout: 600000 });
      this.message = "Integration tests passed";
      return "pass";
    } catch (err: any) {
      if (err.status === 1 && err.stdout?.toString().includes("no test specified")) {
        this.message = "No integration tests found — skipping";
        return "skip";
      }
      this.message = `Integration tests failed:\n${err.stdout?.toString()?.slice(-500) || err.message}`;
      return "fail";
    }
  }

  getMessage(): string {
    return this.message;
  }
}
