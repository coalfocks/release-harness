import { execSync } from "child_process";
import { BaseGate } from "./index";
import { GateStatus } from "../types";

export class TestGate extends BaseGate {
  private message = "";

  async run(): Promise<GateStatus> {
    const lang = this.ctx.config.project.language.toLowerCase();

    try {
      let cmd: string;
      switch (lang) {
        case "typescript":
        case "javascript":
          cmd = "npm test -- --coverage --passWithNoTests";
          break;
        case "python":
          cmd = "pytest --tb=short";
          break;
        case "go":
          cmd = "go test ./... -race";
          break;
        case "rust":
          cmd = "cargo test";
          break;
        default:
          this.message = `Tests not configured for ${lang}`;
          return "skip";
      }

      const output = execSync(cmd, { stdio: "pipe", cwd: process.cwd(), timeout: 300000 });
      const outputStr = output.toString();

      // Extract pass/fail counts if possible
      const passMatch = outputStr.match(/(\d+) passing/);
      const failMatch = outputStr.match(/(\d+) failing/);

      if (failMatch && parseInt(failMatch[1]) > 0) {
        this.message = `${failMatch[1]} test(s) failing`;
        return "fail";
      }

      this.message = passMatch
        ? `${passMatch[1]} test(s) passing`
        : "All tests passed";
      return "pass";
    } catch (err: any) {
      const output = err.stdout?.toString() || err.stderr?.toString() || err.message;
      // Timeout
      if (err.killed) {
        this.message = "Tests timed out after 5 minutes";
        return "fail";
      }
      this.message = `Tests failed:\n${output.slice(-500)}`;
      return "fail";
    }
  }

  getMessage(): string {
    return this.message;
  }
}
