// ============================================================================
// Analysis Factory — Model-agnostic LLM diff analysis
// ============================================================================

import { AnalysisConfig, DiffAnalysis } from "../types";
import { PRInfo } from "../core/diff-analyzer";
import { OpenAIAnalyzer } from "./openai";
import { AnthropicAnalyzer } from "./anthropic";
import { GoogleAnalyzer } from "./google";

export interface IAnalyzer {
  enhanceAnalysis(analysis: DiffAnalysis, prInfo: PRInfo): Promise<DiffAnalysis>;
}

export function createAnalyzer(config?: AnalysisConfig): IAnalyzer | null {
  if (!config || config.provider === "none") return null;

  switch (config.provider) {
    case "openai":
      return new OpenAIAnalyzer(config);
    case "anthropic":
      return new AnthropicAnalyzer(config);
    case "google":
      return new GoogleAnalyzer(config);
    case "local":
      // TODO: local model support via Ollama or similar
      return null;
    default:
      return null;
  }
}

export const DEFAULT_PROMPT = `You are a senior engineering reviewer analyzing a pull request diff.

Given the following diff information, provide:
1. A risk assessment (info, low, medium, high, or critical)
2. Specific risk reasons — what could go wrong
3. Any recommendations for additional testing or review

Be concise. Be specific. Don't state the obvious. Focus on what's actually dangerous.

Diff Summary: {summary}
Risk Level (rule-based): {riskLevel}
Files Changed:
{files}

Categories: {categories}
`;
