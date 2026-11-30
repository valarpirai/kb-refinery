# Eval scorer: design

This is the plan for a scorer that measures chat quality. It is not built. Read `scoring.md` and `chat.md` first.

## The problem

Nothing measures how good chat answers are. We have three weak signals:

- The AI-ready score rates article structure. Nobody has shown it predicts better answers.
- Compare mode has a judge and your verdict. It covers one question at a time.
- Traces show speed, not correctness.

The ServiceNow app had an eval scorer. It was not ported.

## What it does

A fixed set of questions runs through the real chat path. The scorer reports:

1. **Retrieval hit rate.** Did the right article come back in the top five?
2. **Faithfulness.** Is every claim in the answer backed by the excerpts?
3. **Honest gaps.** Does the agent say "not found" when the docs cannot answer?
4. **Score link.** Do high AI-ready scores go with high hit rates?

The same set runs again after any change: a new model, a new chunker, a new prompt. The numbers say if it helped.

## Goals and non-goals

Goals:

- Repeatable. Same set, same code path, comparable runs.
- Cheap to start. A script and a table. No new page at first.
- Honest about a weak judge. A 4B model grades loosely.

Non-goals:

- No live user scoring. This is an offline test.
- No replacement for your own verdict in Compare mode.
- No answer-style grading. Tone and length are out.

## Data

Two new tables. Prisma owns them.

### `EvalQuestion`

| Column | Holds |
|---|---|
| `id` | Primary key |
| `question` | The question, as a user would type it |
| `expectedArticleIds` | Articles that should answer it. Empty means "not answerable". |
| `notes` | Why the question is in the set |
| `source` | `written`, or `chat` when taken from a real conversation |
| `createdAt` | When it was added |

An empty `expectedArticleIds` marks an unanswerable question. These test honesty.

### `EvalRun` and `EvalResult`

`EvalRun` is one pass over the set. It holds the start time, the model and provider, the embed model, a git commit, and a note.

`EvalResult` is one question in one run:

| Column | Holds |
|---|---|
| `runId`, `questionId` | The pair |
| `retrievedArticleIds` | The top five, in order |
| `topScore` | Best cosine score |
| `hit` | An expected article was in the top five |
| `answer` | What the agent said |
| `faithfulness` | Share of claims the excerpts support, 0 to 1 |
| `unsupported` | The claims that failed, as a list |
| `saidNotFound` | The agent said it could not answer |
| `latencyMs`, `traceId` | Speed, and the trace to open |

Results are never overwritten. A new run adds rows.

## How a run works

A script starts a run. A worker job does the work, one question at a time.

1. **Retrieve.** Call `retrieve("refined", …)` the way `search_knowledge` does. Record the top five and the best score. Score `hit`.
2. **Answer.** Run the real agent, with the `refinery` agent and its tools. Save the answer and its trace id.
3. **Judge.** Break the answer into claims. Check each claim against the excerpts. Save the share that holds up.
4. **Check honesty.** For an unanswerable question, pass when the agent says it could not find the answer. Fail when it makes something up.

Steps 1 and 2 use the production code path. A separate test path would measure something else.

### The judge

The judge is a prompt in `PromptTemplate`, seeded from `prisma/seed/prompts/eval_faithfulness.md`. It gets the question, the answer and the excerpts. It lists each claim and marks it `supported` or `unsupported`, with a quote from the excerpts for each support.

Rules for the judge:

- It never sees which article was expected. It cannot lean toward the answer.
- It judges the excerpts only, not what it knows. A true claim with no support counts as unsupported.
- Temperature is zero.

A 4B model is a weak judge. Set `EVAL_JUDGE_PROVIDER` to use Claude for the judge. The agent can stay on its normal model. Record the judge model on the run.

## Metrics

| Metric | Meaning |
|---|---|
| Hit rate | Questions where an expected article was in the top five, over answerable questions |
| MRR | Mean of 1 ÷ rank of the first expected article. It shows if the right article is first. |
| Faithfulness | Average supported-claim share over answered questions |
| Honesty rate | Unanswerable questions where the agent said "not found" |
| False refusal rate | Answerable questions where it said "not found" anyway |
| p50 and p90 time | From the traces |

Report all six. One blended score hides which part broke.

### The score link

Join each question's expected article to its latest AI-ready score. Plot hit rate against score bucket (0–25, 26–50, 51–75, 76–100). If the rubric works, hit rate rises with the bucket. This is the test `scoring.md` says is missing.

## Building the question set

Twenty questions is enough to start. Aim for:

- 12 answerable, each tied to one article.
- 4 answerable only by combining two articles.
- 4 unanswerable, on topics the docs do not cover.

Sources, best first:

1. Real questions from `ChatMessage`. Pick ones where the answer was checked by hand.
2. Questions a support person would ask, written from the article's own problem statement.
3. Questions made by a model from an article. These are easy and over-state the hit rate. Use them only to fill gaps, and mark them `source: generated`.

Two reviewers should agree on `expectedArticleIds` before a question enters the set.

## Interface

First version: a script and a table.

```bash
pnpm eval:run --note "after chunker change"
pnpm eval:report            # latest run, and the change since the last one
```

`eval:report` prints the six metrics and lists the questions that got worse. A later version can add a `/eval` page for admins, with the run list and a per-question view that links to the trace.

Questions load from a file, `eval/questions.json`, checked into git. `pnpm eval:seed` upserts them into `EvalQuestion`. The file is the source of truth, so changes to the set are reviewed.

## Build plan

| # | Step | Size |
|---|---|---|
| 1 | Add the three tables and a migration | S |
| 2 | Write the first 20 questions in `eval/questions.json` and the seed command | M |
| 3 | Retrieval-only run: hit rate and MRR. No LLM needed. | S |
| 4 | Answer step through the agent, with trace ids | M |
| 5 | Faithfulness judge prompt, and `EVAL_JUDGE_PROVIDER` | M |
| 6 | Report command, with the change since the last run | S |
| 7 | Score-link report | S |
| 8 | Admin `/eval` page | M |

Step 3 gives a useful number with no model calls. Stop there if the rest is not needed.

Code goes in `src/lib/eval/`. The runner is a worker job on a new `eval-run` queue, the same pattern as `judge-comparison`.

## Risks

- **Small set, noisy numbers.** At 20 questions, one question moves a rate by 5 points. Read trends, not single runs. Grow the set over time.
- **Weak judge.** Check it by hand on a sample before trusting faithfulness. A judge that passes everything is worse than none.
- **Set drift.** Articles change and expected ids go stale. Rerun the set after a big import and fix questions that now point at nothing.
- **Generated questions flatter the system.** Keep them a small share.
- **Cost.** Claude as judge adds API calls: about two per question. Twenty questions is cheap. Two thousand is not.
- **The agent is not deterministic.** Run each question twice and average, or fix the temperature, if variance gets in the way.

## Open questions

- Who writes and reviews the set? It needs someone who knows the articles.
- One shared set, or one per knowledge base?
- Should a run block a deploy? Start with no. Make it a gate only after the numbers are stable.
- Should Compare mode verdicts feed the set as new questions? It is cheap and uses real questions.

## Where the code will be

| File | Job |
|---|---|
| `prisma/schema.prisma` | `EvalQuestion`, `EvalRun`, `EvalResult` |
| `eval/questions.json` | The question set |
| `src/lib/eval/run.ts` | Runs one question through retrieval, the agent and the judge |
| `src/lib/eval/metrics.ts` | Hit rate, MRR, faithfulness and the rest |
| `prisma/seed/prompts/eval_faithfulness.md` | The judge prompt |
| `scripts/eval.ts` | The `eval:run`, `eval:seed` and `eval:report` commands |
