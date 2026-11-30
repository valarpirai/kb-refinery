# The agent

This is what the KB Refinery agent is, what it can do, and how to watch it work.

## What it is

The agent is a Strands agent (`@strands-agents/sdk`). It runs in the worker, never in the web server. The model comes from `LLM_PROVIDER`: local Ollama by default, or Claude on Bedrock or the Claude API.

It is a small tool-using assistant. It can only call the tools below.

## What it can do

| Tool | Does |
|---|---|
| `import_from_url` | Fetches a page and the pages it links to on the same site. Imports them as articles. |
| `start_refine` | Starts a refine job for an import or for article ids. Returns at once. |
| `restart_failed` | Queues articles whose latest run failed, from the stage that failed. Finds them itself. |
| `get_job_status` | Reports a job's status and the count per stage. |
| `get_stats` | Reports article counts, stages, failed articles with their titles, open findings, average scores, top products. |
| `search_articles` | Finds articles by title words. |
| `search_knowledge` | Searches refined article text for passages that answer a question. Returns numbered excerpts. |

## Editing the agent

**Agents** in the top bar lists every agent. Anyone can read one. Admins can edit.

The prompt has four parts:

| Part | What it is |
|---|---|
| Role | Who the agent is. |
| Tool list | Built from the tools you tick. |
| Tool notes | One per tool. Shown only for ticked tools. |
| Rules | One per line. |

Untick a tool and it vanishes from the list and its note. The model never hears of it.

The page shows a **Prompt preview** as you type. On save, the server builds the full prompt and stores it in `Agent.prompt`. The worker reads that stored text on every message and never builds it. A saved change applies to the next message. No restart.

The prompt has no date. A stored prompt cannot keep one correct.

The first copy of each agent comes from `prisma/seed/agents/*.md`. `pnpm db:seed` creates a missing agent and never overwrites one. To go back to the shipped copy, delete the row and seed again.

### Adding an agent

Admins see **New agent**. Give it a name, a description and a role. Copy the rules and tools of another agent, or start empty. It opens on its edit page. The URL name comes from the title, with a number added if taken.

## Choosing the agent

The chat page has no agent menu. Every conversation is set to **auto**. A small router reads your message and each agent's description, then picks the agent. So the description is the routing rule. Write it like one: "Answers questions about billing."

- The router runs on every message. One conversation can get replies from different agents. Each reply records its agent.
- With fewer than two agents it skips the call and uses `refinery`. If it fails, `refinery` answers.
- Uploads and scheduled pulls skip the router and use `refinery`.
- If the picked agent is deleted before the message runs, the reply says so. Ask again.
- The API accepts a fixed agent slug when a conversation starts. The chat page does not use it.

The router has its own settings in `router-config.ts`. By default it runs Haiku on Bedrock or the Claude API, with a 64-token cap. `ROUTER_PROVIDER` can put it on a different provider than chat. See `running.md`.

## How you use it

### In chat

Open Chat. The default mode is **Agent**. Ask in plain words:

- "Import the docs from https://example.com/help and refine them."
- "How many articles are refined, and what is the average quality score?"
- "Which articles have open findings?"

Text streams in as the agent works. Each tool call shows as a row you can open to see its input and output.

### From an upload or a pull

Both open a chat titled "Upload: …" or "Pull: …" and hand the import to the agent. The agent starts the refine job. See `ingestion.md`. When the job ends you get a notification. See `notifications.md`.

## Limits worth knowing

- The agent never waits for refining. A job takes minutes. The agent starts it and says you will be told.
- On the default 4B Ollama model it follows simple tool flows well. It can write a loose summary. Check numbers against the Home page when it matters.
- Crawling is small: same site only, up to 50 pages, one request at a time. The server fetches any URL you give it, including addresses on your network. Give accounts only to people you trust.
- A crawl reads plain HTML. Pages built by browser JavaScript come back mostly empty.

## Agent usage

**Agent usage** in the top bar (`/agent-usage`) shows how much the agent runs. Pick a time range: 24 hours, 7 days, 30 days or all time.

- Tiles: runs, success rate, tool calls with the error share, average run time and total tokens.
- Runs per day.
- Per tool: calls, errors and average time.

Admins see everyone's chats. Other users see their own. Counts come from the saved chat replies. Tokens and run time come from the stored traces.

## Traces

Every agent run is traced with Traceloop (OpenLLMetry). A trace shows each model call, each tool call, the time and the tokens.

### Where traces go

Into your own Postgres, in `TraceSpan`. Nothing leaves your machine. To also send them to Traceloop Cloud, set `TRACELOOP_API_KEY`. For another OpenTelemetry backend, also set `TRACELOOP_BASE_URL`.

### Where to look

Admins see **Traces** in the top bar.

- The list shows agent runs, newest first. Filter by time, status, tool used, minimum time and text in prompts or answers. "All traces" adds queue and worker spans.
- **Span time by kind** shows p50, p90, p95 and p99 for each kind of span in the chosen time range. The other filters do not change it.
- Open a trace for a span tree with a time axis. Each span has a colored kind: agent run, loop cycle, model call, tool call, retrieval, chat request, worker. Retrieval is the embedding call and the article search inside `search_knowledge`. A bar shows when the span ran, with its time and share of the trace.
- The arrow beside a span hides or shows its children. **Collapse all** and **Expand all** act on the whole tree.
- Click a span to read its prompt, answer or tool input in the pane on the right.
- In chat, an agent reply shows **View trace** when you are an admin.

### How it works

`initTracing()` runs once when the worker starts. It starts Traceloop with an exporter that writes spans to Postgres. Strands emits its spans through the global OpenTelemetry API. Traceloop's own OpenAI instrumentation is off, because Strands already records model calls. `architecture.md` lists the spans the app adds. Long prompts are cut to 8,000 characters per attribute.

## Where the code is

| File | Job |
|---|---|
| `src/lib/agent/router.ts`, `router-config.ts` | Picks the agent for each message, and the router's model settings |
| `src/lib/agent/run.ts` | Runs the agent and streams its progress into the database |
| `src/lib/agent/tools.ts` | The tools |
| `src/lib/agent/catalog.ts` | The tool list shown to people |
| `src/lib/agent/usage.ts` | Numbers for the Agent usage page |
| `src/lib/agent/prompt.ts` | Builds the prompt from the parts. Used on save and in the preview |
| `src/app/(app)/agents/` | The agent list and the edit page |
| `src/app/api/agents/route.ts` | Create an agent. Admins only |
| `src/app/api/agents/[slug]/route.ts` | Save an edit. Admins only |
| `prisma/seed/agents/*.md` | The first copy of each agent |
| `src/lib/agent/crawl.ts` | The site crawler |
| `src/lib/agent/start.ts` | Adds a message and queues the agent |
| `src/lib/agent/tracing.ts` | Starts Traceloop |
| `src/lib/agent/trace-store.ts` | Saves spans to Postgres |
| `src/app/api/agent/messages/` | Send a message, poll a reply |
