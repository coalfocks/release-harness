#!/usr/bin/env node
// ============================================================================
// Release Harness CLI
// ============================================================================

import { Harness } from "./core/harness";
import { PRInfo } from "./core/diff-analyzer";
import { getDefaultConfig } from "./core/config";
import { writeFileSync } from "fs";
import { join } from "path";
import chalk from "chalk";

async function main() {
  const args = process.argv.slice(2);
  const command = args[0];

  switch (command) {
    case "init": {
      const name = args[1] || process.cwd().split("/").pop() || "my-project";
      const lang = args[2] || "typescript";
      const configPath = join(process.cwd(), ".release-harness.yml");
      writeFileSync(configPath, getDefaultConfig(name, lang));
      console.log(chalk.green(`✅ Created ${configPath}`));
      console.log(chalk.dim(`Edit it to customize safety gates for your project.`));
      break;
    }

    case "run": {
      let prNumber: number | undefined;
      let repo: string | undefined;
      let configPath: string | undefined;

      for (let i = 1; i < args.length; i++) {
        if (args[i] === "--pr") prNumber = parseInt(args[++i]);
        if (args[i] === "--repo") repo = args[++i];
        if (args[i] === "--config") configPath = args[++i];
      }

      if (!prNumber) {
        console.error(chalk.red("Error: --pr <number> is required"));
        process.exit(1);
      }

      const harness = new Harness(configPath);
      const prInfo = await fetchPRInfo(repo || process.env.GITHUB_REPOSITORY || "", prNumber);

      console.log(chalk.cyan(`\n🔧 Release Harness — PR #${prNumber}\n`));

      const result = await harness.run(prInfo);

      // Print summary
      console.log(chalk.bold(`\n${result.analysis.summary}`));
      console.log(chalk.dim(`Risk: ${result.analysis.riskLevel}`));

      if (result.analysis.riskReasons.length > 0) {
        console.log(chalk.yellow(`\n⚠️  Risk factors:`));
        for (const reason of result.analysis.riskReasons) {
          console.log(`  • ${reason}`);
        }
      }

      console.log(chalk.bold(`\n🔒 Gates:`));
      for (const gate of result.gateResults) {
        const icon =
          gate.status === "pass" ? chalk.green("✅") :
          gate.status === "fail" ? chalk.red("❌") :
          gate.status === "skip" ? chalk.dim("⏭️") :
          gate.status === "warn" ? chalk.yellow("⚠️") :
          chalk.blue("⏸️");
        console.log(`  ${icon} ${gate.gate}: ${gate.message.split("\n")[0]}`);
      }

      if (result.deploymentStatus) {
        console.log(chalk.bold(`\n🚀 Deployment:`));
        console.log(`  ${result.deploymentStatus.environment} @ ${result.deploymentStatus.version}`);
        if (result.deploymentStatus.rolledBack) {
          console.log(chalk.red(`  ⏩ Rolled back due to monitoring failure`));
        }
      }

      if (result.monitoringStatus?.watched) {
        console.log(chalk.bold(`\n📈 Monitoring:`));
        console.log(`  Error rate: ${((result.monitoringStatus.errorRate || 0) * 100).toFixed(2)}%`);
        if (result.monitoringStatus.latencyMs) {
          console.log(`  P99 latency: ${result.monitoringStatus.latencyMs}ms`);
        }
        for (const anomaly of result.monitoringStatus.anomalies) {
          console.log(chalk.red(`  ⚠️  ${anomaly}`));
        }
      }

      console.log(chalk.bold(`\n${result.overallStatus === "success" ? chalk.green("✅ PASSED") : chalk.red("❌ " + result.overallStatus.toUpperCase())}\n`));

      process.exit(result.overallStatus === "success" ? 0 : 1);
      break;
    }

    case "analyze": {
      let configPath: string | undefined;
      for (let i = 1; i < args.length; i++) {
        if (args[i] === "--config") configPath = args[++i];
      }

      const harness = new Harness(configPath);

      // Analyze current diff against base
      const prInfo = await getDiffFromGit();
      const analysis = (harness as any).gateEngine;

      console.log(chalk.cyan("\n🔍 Diff Analysis (dry run)\n"));
      console.log(chalk.dim("(This only analyzes — doesn't run gates or deploy)\n"));
      break;
    }

    default:
      console.log(`
${chalk.bold("Release Harness")} — Model-agnostic post-PR lifecycle management

${chalk.bold("Usage:")}
  release-harness init [name] [language]    Create .release-harness.yml
  release-harness run --pr <number>         Run the full harness on a merged PR
  release-harness analyze                   Dry-run diff analysis on current changes

${chalk.bold("Options:")}
  --config <path>     Path to config file (default: .release-harness.yml)
  --repo <owner/repo> GitHub repository (default: from GITHUB_REPOSITORY env)
`);
      break;
  }
}

async function fetchPRInfo(repo: string, prNumber: number): Promise<PRInfo> {
  const { execSync } = require("child_process");

  // Try GitHub CLI first
  try {
    const prData = execSync(
      `gh pr view ${prNumber} --repo ${repo} --json title,body,baseRefOid,headRefOid,mergeCommit,files`,
      { stdio: "pipe", encoding: "utf-8" }
    );
    const pr = JSON.parse(prData);

    return {
      number: prNumber,
      title: pr.title,
      body: pr.body || "",
      baseSha: pr.baseRefOid,
      headSha: pr.headRefOid,
      mergeCommitSha: pr.mergeCommit?.oid,
      files: pr.files.map((f: any) => ({
        path: f.path,
        additions: f.additions,
        deletions: f.deletions,
        status: f.additions > 0 && f.deletions === 0 ? "added" : "modified",
      })),
    };
  } catch {
    throw new Error(`Could not fetch PR #${prNumber} from ${repo}. Make sure 'gh' is installed and authenticated.`);
  }
}

async function getDiffFromGit(): Promise<PRInfo> {
  const { execSync } = require("child_process");

  const baseSha = execSync("git merge-base HEAD origin/main", { encoding: "utf-8" }).trim();
  const headSha = execSync("git rev-parse HEAD", { encoding: "utf-8" }).trim();

  const diffNameStatus = execSync(`git diff --name-status ${baseSha}..${headSha}`, { encoding: "utf-8" });
  const diffNumstat = execSync(`git diff --numstat ${baseSha}..${headSha}`, { encoding: "utf-8" });

  const files = diffNameStatus
    .trim()
    .split("\n")
    .filter(Boolean)
    .map((line: string, i: number) => {
      const [status, path] = line.split("\t");
      const stats = diffNumstat.split("\n")[i]?.split("\t") || ["0", "0"];
      return {
        path,
        additions: parseInt(stats[0]) || 0,
        deletions: parseInt(stats[1]) || 0,
        status: status === "A" ? "added" : status === "D" ? "removed" : status === "R" ? "renamed" : "modified",
      };
    });

  return {
    number: 0,
    title: "Local diff",
    body: "",
    baseSha,
    headSha,
    mergeCommitSha: headSha,
    files,
  };
}

main().catch((err) => {
  console.error(chalk.red(`Fatal: ${err.message}`));
  process.exit(1);
});
