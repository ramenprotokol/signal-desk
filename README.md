# Signal Desk

**[Try Signal Desk live](https://ramenprotokol.pages.dev/signal-desk/)**

Three reproducible OpenAI API support investigations. Built with OpenAI Codex for Ramen Protocol. This independent project runs locally with synthetic samples and deterministic checks; it makes no API calls and requires no credentials.

**Start with the evidence, not the status alone.** A 429 with a rate limit may benefit from backoff. A 429 with insufficient quota won't be fixed by retries. When the relevant evidence is absent, the investigation stays unresolved.

## Try it

Use Node 20 or later. No dependencies required.

```sh
node --test
node cli.mjs limits 1
node cli.mjs limits 2
node cli.mjs stream 1
node cli.mjs hooks 1
echo '["wh_one","wh_two","wh_one"]' | node cli.mjs hooks
```

For the visual tool, run `python3 -m http.server 8090 --bind 127.0.0.1 --directory web` and visit http://127.0.0.1:8090/. The portfolio version lives under `/signal-desk/`. Use the three tabs or link directly with `#limits`, `#stream` or `#hooks`. Each tab opens with an example, labeled “Example result.” Choosing another example replaces the editor contents. Edit or clear the input and analyze your own sanitized evidence to see “Your analysis”; evidence matching a built-in example remains labeled as an example, even if reformatted. Copied and saved reports carry the same label. On mobile, Paste evidence focuses the editor and selects matching example text for replacement. Save a case report to keep the diagnosis, customer reply, engineering handoff and regression check.

Use invented or thoroughly sanitized evidence only. Do not paste prompts, answers, customer data, credentials, webhook signatures or secrets. Reports contain generated findings rather than the supplied raw evidence; this is not a substitute for careful sanitization.

## Where the evidence stops

| Tool | What changes the decision | What the tool cannot infer |
|---|---|---|
| [API errors](https://developers.openai.com/api/docs/guides/error-codes) | An explicit error code can distinguish rate limit and quota cases | Account state, which limit was hit or actual reset time |
| [Response stream](https://developers.openai.com/api/docs/guides/streaming-responses) | A response-level terminal event and incomplete reason | Whether a missing event was lost in transit or never sent |
| [Webhook deliveries](https://developers.openai.com/api/docs/guides/webhooks) | A repeated webhook-id in an ordered sample of already verified deliveries | Whether two emails were actually sent |

Streaming input may be parsed event JSON or a Responses API server-sent event recording. A text-part `done` event does not prove the whole response completed. The webhook tool simulates an in-memory set per run; it does not verify signatures. A real receiver also needs signature verification, durable idempotency and failure recovery. Recommendations are templates; no actions are executed.

A single unauthenticated `GET /v1/models` returned HTTP 401 with a JSON error body that did not contain the HTTP status. The “Missing auth” sample and local regression check identify authentication without treating the body as a 429 diagnosis. This is evidence of that one error shape, not a live test of the other scenarios.

## Codex workflow

The [repository skill](.agents/skills/signal-desk/SKILL.md) gives Codex a repeatable investigation and a counterexample. Try asking Codex to use signal-desk to investigate why text stopped streaming, compare the first two stream fixtures, and run the regression checks.

The browser and CLI share [decision logic](web/engine.js). The [tests](engine.test.mjs) include missing evidence, event order, duplicate IDs and invalid inputs. Read the [worked investigation](CASE.md) for a trace from ticket to test.

## Credits

OpenAI blossom assets are from [OpenAI brand assets](https://openai.com/brand/). Signal Desk is an independent project and is not affiliated with or endorsed by OpenAI.
