import { AnthropicModel } from "@strands-agents/sdk/models/anthropic";
import { BedrockModel } from "@strands-agents/sdk/models/bedrock";
import { OpenAIModel } from "@strands-agents/sdk/models/openai";
import { LLM_PROVIDER } from "@/lib/pipeline/llm";
import { CLAUDE_MODEL } from "@/lib/pipeline/claude";
import { BEDROCK_MODEL } from "@/lib/pipeline/bedrock";
import { ROUTER_ANTHROPIC_MODEL, ROUTER_BEDROCK_MODEL, ROUTER_MAX_TOKENS, ROUTER_OLLAMA_MODEL, ROUTER_PROVIDER } from "./router-config";

/**
 * The model for an agent: Claude on Bedrock or the Claude API, or otherwise Ollama's OpenAI-compatible endpoint.
 * @param role "agent" for answering. "router" for picking which agent answers. The router has its own settings in router-config.ts.
 * @return a Strands model
 */
export function makeModel(role: "agent" | "router" = "agent") {
  const router = role === "router";
  const provider = router ? ROUTER_PROVIDER : LLM_PROVIDER;
  if (provider === "bedrock") {
    return new BedrockModel({
      modelId: router ? ROUTER_BEDROCK_MODEL : BEDROCK_MODEL,
      region: process.env.AWS_REGION ?? "us-east-1",
      maxTokens: router ? ROUTER_MAX_TOKENS : Number(process.env.BEDROCK_MAX_TOKENS ?? 16_000),
    });
  }
  if (provider === "anthropic") {
    return new AnthropicModel({
      modelId: router ? ROUTER_ANTHROPIC_MODEL : CLAUDE_MODEL,
      maxTokens: router ? ROUTER_MAX_TOKENS : Number(process.env.ANTHROPIC_MAX_TOKENS ?? 16_000),
    });
  }
  return new OpenAIModel({
    api: "chat",
    modelId: router ? ROUTER_OLLAMA_MODEL : (process.env.OLLAMA_MODEL ?? "qwen3:4b-thinking-2507-q4_K_M"),
    apiKey: "ollama",
    clientConfig: { baseURL: `${process.env.OLLAMA_BASE_URL ?? "http://localhost:11434"}/v1` },
  });
}
