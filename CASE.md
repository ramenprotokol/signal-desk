# Why did the answer stop?

A worked investigation using the CLI and fictional evidence.

**Report** — The customer saw text appear and then stop. A client engineer suggests increasing the output budget for every request.

## First run

`node cli.mjs stream 1` shows response.created, response.output_text.delta and response.output_text.done. The last event closes a text segment. It cannot establish the final response state. The report reads “Final status unknown.”

**Customer update** — We can see the text segment end, but the recording stops before the final response status. Could you share the UTC time and request ID through the approved support channel, leaving out the prompt, answer and API key?

**Engineering handoff** — Compare the last received event with proxy disconnects and the stored response status if available. Check whether the client treats the text segment event as response completion. Avoid rerunning a workflow with side effects while the original state is unknown.

## Counterexample

`node cli.mjs stream 2` ends with response.incomplete and the explicit reason max_output_tokens. Only this sample supports the output-budget explanation. Verify cost and context constraints before trying a larger allowance.

## Prevent recurrence

Run `node --test`. The “No final event” fixture must remain unresolved. The “Output cap” fixture must identify its explicit reason, and an incomplete response with no reason must stay generic. A completed response still requires a separate rendering check if the customer saw partial text. The browser also accepts a sanitized Responses SSE recording for comparison.

This exercise verifies decision rules on synthetic inputs. It does not establish the cause of any production incident. See the [official streaming guide](https://developers.openai.com/api/docs/guides/streaming-responses) for the distinction between text-part and response-level events.
