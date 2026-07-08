import { AnalysisConfig, DiffAnalysis, Severity } from "../types";
import { IAnalyzer, DEFAULT_PROMPT } from "./index";
import { PRInfo } from "../core/diff-analyzer";

export class AnthropicAnalyzer implements IAnalyzer {
  private config: AnalysisConfig;

  constructor(config: AnalysisConfig) {
    this.config = config;
  }

  async enhanceAnalysis(analysis: DiffAnalysis, prInfo: PRInfo): Promise<DiffAnalysis> {
    const apiKey = this.config.api_key || process.env.ANTHROPIC_API_KEY;
    if (!apiKey) return analysis;

    const model = this.config.model || "claude-sonnet-4-20250514";
    const template = this.config.prompt_template || DEFAULT_PROMPT;

    const prompt = template
      .replace("{summary}", analysis.summary)
      .replace("{riskLevel}", analysis.riskLevel)
      .replace(
        "{files}",
        analysis.files.map((f) => `  ${f.status}: ${f.path} (+${f.additions} -${f.deletions})`).join("\n")
      )
      .replace("{categories}", analysis.categories.join(", "));

    try {
      const response = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          max_tokens: 1024,
          system: "You are a senior engineering reviewer. Respond with JSON containing 'risk_level', 'risk_reasons' (array), and 'recommendations' (string).",
          messages: [{ role: "user", content: prompt }],
        }),
      });

      const data = await response.json();
      const content = data.content?.[0]?.text;

      if (content) {
        // Extract JSON from response
        const jsonMatch = content.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]);
          if (parsed.risk_level) {
            analysis.riskLevel = parsed.risk_level as Severity;
          }
          if (parsed.risk_reasons && Array.isArray(parsed.risk_reasons)) {
            analysis.riskReasons = [...analysis.riskReasons, ...parsed.risk_reasons];
          }
          if (parsed.recommendations) {
            analysis.summary += `\n💡 LLM: ${parsed.recommendations}`;
          }
        }
      }
    } catch (err) {
      console.warn(`Anthropic analysis failed: ${(err as Error).message}`);
    }

    return analysis;
  }
}
