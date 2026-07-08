import { AnalysisConfig, DiffAnalysis, Severity } from "../types";
import { IAnalyzer, DEFAULT_PROMPT } from "./index";
import { PRInfo } from "../core/diff-analyzer";

export class OpenAIAnalyzer implements IAnalyzer {
  private config: AnalysisConfig;

  constructor(config: AnalysisConfig) {
    this.config = config;
  }

  async enhanceAnalysis(analysis: DiffAnalysis, prInfo: PRInfo): Promise<DiffAnalysis> {
    const apiKey = this.config.api_key || process.env.OPENAI_API_KEY;
    if (!apiKey) return analysis;

    const model = this.config.model || "gpt-4o";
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
      const response = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: "system", content: "You are a senior engineering reviewer. Respond in JSON." },
            { role: "user", content: prompt },
          ],
          response_format: { type: "json_object" },
          temperature: 0.3,
        }),
      });

      const data = await response.json();
      const content = data.choices?.[0]?.message?.content;

      if (content) {
        const parsed = JSON.parse(content);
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
    } catch (err) {
      console.warn(`OpenAI analysis failed: ${(err as Error).message}`);
    }

    return analysis;
  }
}
