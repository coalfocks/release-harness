import { AnalysisConfig, DiffAnalysis, Severity } from "../types";
import { IAnalyzer, DEFAULT_PROMPT } from "./index";
import { PRInfo } from "../core/diff-analyzer";

export class GoogleAnalyzer implements IAnalyzer {
  private config: AnalysisConfig;

  constructor(config: AnalysisConfig) {
    this.config = config;
  }

  async enhanceAnalysis(analysis: DiffAnalysis, prInfo: PRInfo): Promise<DiffAnalysis> {
    const apiKey = this.config.api_key || process.env.GOOGLE_API_KEY || process.env.GEMINI_API_KEY;
    if (!apiKey) return analysis;

    const model = this.config.model || "gemini-1.5-flash";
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
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: {
              parts: [{ text: "You are a senior engineering reviewer. Respond with JSON containing 'risk_level', 'risk_reasons' (array), and 'recommendations' (string)." }],
            },
            contents: [
              {
                role: "user",
                parts: [{ text: prompt }],
              },
            ],
            generationConfig: {
              temperature: 0.3,
              responseMimeType: "application/json",
            },
          }),
        }
      );

      const data = await response.json();
      const content = data.candidates?.[0]?.content?.parts?.[0]?.text;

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
      console.warn(`Google analysis failed: ${(err as Error).message}`);
    }

    return analysis;
  }
}
