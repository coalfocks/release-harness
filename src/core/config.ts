// ============================================================================
// Config Loader — Loads and validates .release-harness.yml
// ============================================================================

import { readFileSync, existsSync } from "fs";
import { join, resolve } from "path";
import { parse as parseYaml } from "yaml";
import { HarnessConfig } from "../types";

const DEFAULT_CONFIG_NAME = ".release-harness.yml";

export function loadConfig(configPath?: string): HarnessConfig {
  const path = configPath || findConfigPath();
  
  if (!existsSync(path)) {
    throw new Error(
      `No release-harness config found at ${path}.\n` +
      `Run 'release-harness init' to create one.`
    );
  }

  const raw = readFileSync(path, "utf-8");
  const parsed = parseYaml(raw);

  return validateConfig(parsed);
}

export function findConfigPath(cwd: string = process.cwd()): string {
  // Check for explicit config locations
  const candidates = [
    join(cwd, DEFAULT_CONFIG_NAME),
    join(cwd, ".release-harness.yaml"),
    join(cwd, "release-harness.yml"),
    join(cwd, ".github", "release-harness.yml"),
  ];

  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }

  return join(cwd, DEFAULT_CONFIG_NAME);
}

export function validateConfig(raw: any): HarnessConfig {
  if (!raw.project) {
    throw new Error("Config must have a 'project' section");
  }
  if (!raw.project.name) {
    throw new Error("Config 'project.name' is required");
  }
  if (!raw.change_types || Object.keys(raw.change_types).length === 0) {
    throw new Error("Config must define at least one 'change_types' entry");
  }

  // Validate each change type has paths and gates
  for (const [name, ct] of Object.entries(raw.change_types)) {
    const config = ct as any;
    if (!Array.isArray(config.paths) || config.paths.length === 0) {
      throw new Error(`change_types.${name} must have a non-empty 'paths' array`);
    }
    if (!Array.isArray(config.gates) || config.gates.length === 0) {
      throw new Error(`change_types.${name} must have a non-empty 'gates' array`);
    }
  }

  return raw as HarnessConfig;
}

export function getDefaultConfig(projectName: string, language: string): string {
  return `# Release Harness Configuration
# Generated for ${projectName}

project:
  name: ${projectName}
  language: ${language}

# Define what types of changes exist and what gates they trigger
change_types:
  frontend:
    paths: ["src/**", "app/**", "components/**"]
    gates: [lint, test, snapshot]

  backend:
    paths: ["api/**", "services/**", "server/**"]
    gates: [lint, test, integration]

  critical:
    paths: ["billing/**", "auth/**", "payments/**", "security/**"]
    gates: [lint, test, integration, security-scan, manual-approval]
    approvers: ["@owner"]

  infra:
    paths: ["terraform/**", "infra/**", "docker*", ".github/workflows/**"]
    gates: [dry-run, manual-approval]

  docs:
    paths: ["docs/**", "*.md", "README*"]
    gates: []  # no gates for documentation

# LLM provider for diff analysis (optional — set to 'none' for rule-based only)
analysis:
  provider: none

# Monitoring (optional — harness will skip monitoring if not set)
monitoring:
  provider: none

# Deployment (optional — harness will skip deployment if not set)
deployment:
  strategy: staged
  environments:
    - name: staging
      auto_promote: true
      smoke_tests: true
    - name: production
      auto_promote: false
      smoke_tests: true
      rollback_on_failure: true

# Notifications (optional)
notifications:
  provider: none
`;
}
