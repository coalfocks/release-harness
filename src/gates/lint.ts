import { execSync } from "child_process";
import { BaseGate, GateContext } from "./index";
import { GateStatus } from "../types";

export class LintGate extends BaseGate {
  private message = "";

  async run(): Promise<GateStatus> {
    const lang = this.ctx.config.project.language.toLowerCase();

    try {
      let cmd: string;
      switch (lang) {
        case "typescript":
        case "javascript":
          cmd = "npx eslint . --max-warnings 0";
          break;
        case "python":
          cmd = "ruff check . || pylint **/*.py";
          break;
        case "go":
          cmd = "golangci-lint run";
          break;
        case "rust":
          cmd = "cargo clippy -- -D warnings";
          break;
        default:
          this.message = `Lint not configured for ${lang}`;
          return "skip";
      }

      execSync(cmd, { stdio: "pipe", cwd: process.cwd() });
      this.message = "Linting passed";
      return "pass";
    } catch (err: any) {
      this.message = `Linting failed:\n${err.stdout?.toString() || err.message}`;
      return "fail";
    }
  }

  getMessage(): string {
    return this.message;
  }
}
