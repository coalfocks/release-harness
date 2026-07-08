import { BaseGate } from "./index";
import { GateStatus } from "../types";
import { execSync } from "child_process";

export class SmokeGate extends BaseGate {
  private message = "";

  async run(): Promise<GateStatus> {
    // Smoke tests hit a running service to verify it's healthy
    const baseUrl = process.env.SMOKE_BASE_URL || process.env.STAGING_URL;

    if (!baseUrl) {
      this.message = "No SMOKE_BASE_URL set — skipping smoke tests";
      return "skip";
    }

    const endpoints = [
      { path: "/health", expected: 200, method: "GET" },
      { path: "/api/status", expected: 200, method: "GET" },
    ];

    const failures: string[] = [];

    for (const ep of endpoints) {
      try {
        const result = execSync(
          `curl -s -o /dev/null -w "%{http_code}" -X ${ep.method} ${baseUrl}${ep.path}`,
          { stdio: "pipe", timeout: 10000 }
        ).toString().trim();

        const status = parseInt(result);
        if (status !== ep.expected) {
          failures.push(`${ep.path}: expected ${ep.expected}, got ${status}`);
        }
      } catch (err: any) {
        failures.push(`${ep.path}: ${err.message}`);
      }
    }

    if (failures.length > 0) {
      this.message = `Smoke test failures:\n${failures.join("\n")}`;
      return "fail";
    }

    this.message = `Smoke tests passed (${endpoints.length} endpoints checked)`;
    return "pass";
  }

  getMessage(): string {
    return this.message;
  }
}
