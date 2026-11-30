import { LLM_PROVIDER } from "@/lib/pipeline/llm";

type Provider = "ollama" | "anthropic" | "bedrock";

/**
 * Settings for the router, the small agent that picks which agent answers.
 * They are separate from the main model settings, so the router can run on a small fast model
 * (Haiku) while answers use a larger one, or on a different provider.
 */

/** Which service runs the router. Defaults to the main LLM_PROVIDER. */
export const ROUTER_PROVIDER: Provider =
  process.env.ROUTER_PROVIDER === "anthropic" || process.env.ROUTER_PROVIDER === "bedrock" || process.env.ROUTER_PROVIDER === "ollama"
    ? process.env.ROUTER_PROVIDER
    : LLM_PROVIDER;

/** Router model on Bedrock. */
export const ROUTER_BEDROCK_MODEL = process.env.ROUTER_BEDROCK_MODEL ?? "us.anthropic.claude-haiku-4-5-20251001-v1:0";

/** Router model on the Claude API. */
export const ROUTER_ANTHROPIC_MODEL = process.env.ROUTER_ANTHROPIC_MODEL ?? "claude-haiku-5-5";

/** Router model on Ollama. Defaults to the main Ollama model. */
export const ROUTER_OLLAMA_MODEL = process.env.ROUTER_OLLAMA_MODEL ?? process.env.OLLAMA_MODEL ?? "qwen3:4b-thinking-2507-q4_K_M";

/** Output cap for Claude. The router replies with one agent slug. */
export const ROUTER_MAX_TOKENS = Number(process.env.ROUTER_MAX_TOKENS ?? 64);
