// ============================================================================
// Entry point for programmatic usage
// ============================================================================

export { Harness } from "./core/harness";
export { loadConfig, getDefaultConfig, validateConfig, findConfigPath } from "./core/config";
export { analyzeDiff, classifyFile } from "./core/diff-analyzer";
export { GateEngine } from "./core/gate-engine";
export * from "./types";

// Provider interfaces
export { createMonitor, IMonitor } from "./monitoring";
export { createDeployer, IDeployer } from "./deployment";
export { createNotifier, INotifier, formatResult } from "./notifications";
export { createAnalyzer, IAnalyzer } from "./analysis";
