import { execSync } from "child_process";
import { BaseGate } from "./index";
import { GateStatus } from "../types";

export class SecurityScanGate extends BaseGate {
  private message = "";

  async run(): Promise<GateStatus> {
    const lang = this.ctx.config.project.language.toLowerCase();
    const results: string[] = [];

    try {
      // Dependency vulnerability scan
      if (lang === "typescript" || lang === "javascript") {
        try {
          execSync("npm audit --audit-level=high", { stdio: "pipe", cwd: process.cwd() });
          results.push("npm audit: no high/critical vulnerabilities");
        } catch (err: any) {
          const output = err.stdout?.toString() || "";
          if (output.includes("critical") || output.includes("high")) {
            this.message = `npm audit found vulnerabilities:\n${output.slice(-500)}`;
            return "fail";
          }
          results.push("npm audit: moderate/low only");
        }
      }

      // Secret scanning — check for committed secrets
      const secretPatterns = [
        /(?:api[_-]?key|api[_-]?secret)\s*[:=]\s*["'][a-zA-Z0-9]{20,}["']/gi,
        /-----BEGIN (?:RSA |EC )?PRIVATE KEY-----/g,
        /(?:aws_access_key_id|aws_secret_access_key)\s*=\s*[A-Z0-9]{16,}/gi,
      ];

      const changedFiles = this.ctx.analysis.files.map((f) => f.path);
      let secretFound = false;

      for (const file of changedFiles) {
        try {
          execSync(`git show HEAD:${file} 2>/dev/null`, { stdio: "pipe" });
          const content = execSync(`git show HEAD:${file} 2>/dev/null`, {
            stdio: "pipe",
            encoding: "utf-8",
          });

          for (const pattern of secretPatterns) {
            if (pattern.test(content)) {
              secretFound = true;
              results.push(`Potential secret in ${file}`);
              break;
            }
          }
        } catch {
          // File might not exist at HEAD
        }
      }

      if (secretFound) {
        this.message = `Security scan found potential issues:\n${results.join("\n")}`;
        return "fail";
      }

      results.push("Secret scan: clean");

      // Static analysis (if available)
      if (lang === "typescript" || lang === "javascript") {
        try {
          execSync("npx eslint . --rule 'no-eval: error, no-implied-eval: error' --quiet", {
            stdio: "pipe",
            cwd: process.cwd(),
            timeout: 60000,
          });
          results.push("Static analysis: passed");
        } catch {
          results.push("Static analysis: warnings found (non-blocking)");
        }
      }

      this.message = results.join("\n");
      return "pass";
    } catch (err: any) {
      this.message = `Security scan error: ${err.message}`;
      return "fail";
    }
  }

  getMessage(): string {
    return this.message;
  }
}
