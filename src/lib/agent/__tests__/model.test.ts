import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const anthropic = vi.fn();
const openai = vi.fn();
const bedrock = vi.fn();
vi.mock("@strands-agents/sdk/models/anthropic", () => ({
  AnthropicModel: class {
    constructor(o: unknown) {
      anthropic(o);
    }
  },
}));
vi.mock("@strands-agents/sdk/models/bedrock", () => ({
  BedrockModel: class {
    constructor(o: unknown) {
      bedrock(o);
    }
  },
}));
vi.mock("@strands-agents/sdk/models/openai", () => ({
  OpenAIModel: class {
    constructor(o: unknown) {
      openai(o);
    }
  },
}));

beforeEach(() => vi.resetModules());
afterEach(() => vi.unstubAllEnvs());

async function load(provider: "anthropic" | "ollama" | "bedrock") {
  vi.doMock("@/lib/pipeline/llm", () => ({ LLM_PROVIDER: provider }));
  vi.doMock("@/lib/pipeline/claude", () => ({ CLAUDE_MODEL: "claude-test" }));
  vi.doMock("@/lib/pipeline/bedrock", () => ({ BEDROCK_MODEL: "bedrock-test" }));
  return (await import(".././model")).makeModel;
}

describe("makeModel", () => {
  it("builds an Anthropic model with the default token cap", async () => {
    const makeModel = await load("anthropic");
    makeModel();
    expect(anthropic).toHaveBeenCalledWith({ modelId: "claude-test", maxTokens: 16000 });
    expect(openai).not.toHaveBeenCalled();
  });

  it("reads the Anthropic token cap from the environment", async () => {
    vi.stubEnv("ANTHROPIC_MAX_TOKENS", "500");
    const makeModel = await load("anthropic");
    makeModel();
    expect(anthropic).toHaveBeenCalledWith({ modelId: "claude-test", maxTokens: 500 });
  });

  it("builds a Bedrock model with the region and token cap", async () => {
    vi.stubEnv("AWS_REGION", "us-west-2");
    const makeModel = await load("bedrock");
    makeModel();
    expect(bedrock).toHaveBeenCalledWith({ modelId: "bedrock-test", region: "us-west-2", maxTokens: 16000 });
    expect(anthropic).not.toHaveBeenCalled();
  });

  it("uses Haiku and a tiny output cap for the router on Bedrock", async () => {
    vi.stubEnv("AWS_REGION", "us-west-2");
    const makeModel = await load("bedrock");
    makeModel("router");
    expect(bedrock).toHaveBeenCalledWith({ modelId: "us.anthropic.claude-haiku-4-5-20251001-v1:0", region: "us-west-2", maxTokens: 64 });
  });

  it("uses Haiku and a tiny output cap for the router on the Claude API", async () => {
    const makeModel = await load("anthropic");
    makeModel("router");
    expect(anthropic).toHaveBeenCalledWith({ modelId: "claude-haiku-5-5", maxTokens: 64 });
  });

  it("runs the router on its own provider when ROUTER_PROVIDER is set", async () => {
    vi.stubEnv("ROUTER_PROVIDER", "bedrock");
    const makeModel = await load("ollama");
    makeModel("router");
    expect(bedrock).toHaveBeenCalledWith(expect.objectContaining({ modelId: "us.anthropic.claude-haiku-4-5-20251001-v1:0" }));
    makeModel();
    expect(openai).toHaveBeenCalledTimes(1);
  });

  it("lets the environment pick the router model and token cap", async () => {
    vi.stubEnv("ROUTER_BEDROCK_MODEL", "my-haiku");
    vi.stubEnv("ROUTER_MAX_TOKENS", "20");
    const makeModel = await load("bedrock");
    makeModel("router");
    expect(bedrock).toHaveBeenCalledWith(expect.objectContaining({ modelId: "my-haiku", maxTokens: 20 }));
  });

  it("keeps the Ollama model the same for the router", async () => {
    delete process.env.OLLAMA_MODEL;
    delete process.env.ROUTER_OLLAMA_MODEL;
    const makeModel = await load("ollama");
    makeModel("router");
    expect(openai).toHaveBeenCalledWith(expect.objectContaining({ modelId: "qwen3:4b-thinking-2507-q4_K_M" }));
  });

  it("builds an Ollama model with defaults", async () => {
    vi.stubEnv("OLLAMA_MODEL", "");
    delete process.env.OLLAMA_MODEL;
    delete process.env.OLLAMA_BASE_URL;
    const makeModel = await load("ollama");
    makeModel();
    expect(openai).toHaveBeenCalledWith({
      api: "chat",
      modelId: "qwen3:4b-thinking-2507-q4_K_M",
      apiKey: "ollama",
      clientConfig: { baseURL: "http://localhost:11434/v1" },
    });
    expect(anthropic).not.toHaveBeenCalled();
  });

  it("uses the Ollama model and URL from the environment", async () => {
    vi.stubEnv("OLLAMA_MODEL", "llama3");
    vi.stubEnv("OLLAMA_BASE_URL", "http://host:1");
    const makeModel = await load("ollama");
    makeModel();
    expect(openai).toHaveBeenCalledWith(expect.objectContaining({ modelId: "llama3", clientConfig: { baseURL: "http://host:1/v1" } }));
  });
});
