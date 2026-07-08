// ============================================================================
// Diff Analyzer — Parses PR diffs and classifies changed files
// ============================================================================

import { minimatch } from "minimatch";
import { DiffAnalysis, DiffFile, ChangeCategory, HarnessConfig, Severity } from "../types";

export interface PRInfo {
  number: number;
  title: string;
  body: string;
  baseSha: string;
  headSha: string;
  mergeCommitSha: string;
  files: PRFile[];
}

export interface PRFile {
  path: string;
  additions: number;
  deletions: number;
  status: "added" | "modified" | "removed" | "renamed";
}

export function classifyFile(
  filePath: string,
  changeTypes: Record<string, { paths: string[] }>
): ChangeCategory {
  // Check each change type's path patterns
  for (const [typeName, typeConfig] of Object.entries(changeTypes)) {
    for (const pattern of typeConfig.paths) {
      if (minimatch(filePath, pattern) || minimatch(filePath, `**/${pattern}`)) {
        return typeName as ChangeCategory;
      }
    }
  }

  // Fallback heuristics
  if (filePath.match(/\.(css|scss|html|vue|jsx|tsx)$/i)) return "frontend";
  if (filePath.match(/\.(py|go|rs|java|rb|php)$/i)) return "backend";
  if (filePath.match(/\.(tf|yaml|yml)$/i) && filePath.includes("infra")) return "infra";
  if (filePath.match(/\.md$/i)) return "docs";
  if (filePath.match(/\.test\.|\.spec\.|__tests__/i)) return "test";
  if (filePath.match(/docker|compose/i)) return "infra";

  return "unknown";
}

export function analyzeDiff(prInfo: PRInfo, config: HarnessConfig): DiffAnalysis {
  const files: DiffFile[] = prInfo.files.map((f) => ({
    path: f.path,
    additions: f.additions,
    deletions: f.deletions,
    status: f.status,
    category: classifyFile(f.path, config.change_types),
  }));

  // Dedupe categories
  const categories = [...new Set(files.map((f) => f.category))];

  const totalAdditions = files.reduce((sum, f) => sum + f.additions, 0);
  const totalDeletions = files.reduce((sum, f) => sum + f.deletions, 0);

  // Risk assessment
  const { riskLevel, riskReasons } = assessRisk(files, categories);

  const summary = generateSummary(files, categories, totalAdditions, totalDeletions);

  return {
    files,
    categories,
    summary,
    riskLevel,
    riskReasons,
  };
}

function assessRisk(files: DiffFile[], categories: ChangeCategory[]): {
  riskLevel: Severity;
  riskReasons: string[];
} {
  const reasons: string[] = [];
  let score = 0;

  // Critical categories
  if (categories.includes("billing")) {
    score += 3;
    reasons.push("Changes touch billing/payment code paths");
  }
  if (categories.includes("auth")) {
    score += 3;
    reasons.push("Changes touch authentication code paths");
  }
  if (categories.includes("database")) {
    score += 2;
    reasons.push("Changes touch database/migration files");
  }
  if (categories.includes("infra")) {
    score += 2;
    reasons.push("Changes touch infrastructure");
  }

  // Large diffs
  const totalChanges = files.reduce((sum, f) => sum + f.additions + f.deletions, 0);
  if (totalChanges > 500) {
    score += 2;
    reasons.push(`Large diff: ${totalChanges} line changes`);
  } else if (totalChanges > 100) {
    score += 1;
    reasons.push(`Moderate diff: ${totalChanges} line changes`);
  }

  // Deletions are riskier than additions
  const deletions = files.reduce((sum, f) => sum + f.deletions, 0);
  if (deletions > 200) {
    score += 1;
    reasons.push(`Significant deletions: ${deletions} lines removed`);
  }

  // Files removed entirely
  const removedFiles = files.filter((f) => f.status === "removed");
  if (removedFiles.length > 0) {
    score += 1;
    reasons.push(`${removedFiles.length} file(s) deleted`);
  }

  let riskLevel: Severity;
  if (score >= 5) riskLevel = "critical";
  else if (score >= 3) riskLevel = "high";
  else if (score >= 2) riskLevel = "medium";
  else if (score >= 1) riskLevel = "low";
  else riskLevel = "info";

  return { riskLevel, riskReasons };
}

function generateSummary(
  files: DiffFile[],
  categories: ChangeCategory[],
  additions: number,
  deletions: number
): string {
  const parts: string[] = [];
  parts.push(`${files.length} file(s) changed`);
  parts.push(`+${additions} -${deletions}`);
  parts.push(`categories: ${categories.join(", ")}`);
  return parts.join(" | ");
}
