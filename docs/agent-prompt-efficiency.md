# Agent prompt size and composition

The agent keeps a fixed security and response prefix, then adds workspace name, channel style, only policies for tools available in the current turn, and trusted verification state. Composio and custom action guidance appears only when those capabilities are registered. The tool registry and gateway remain the authority for execution and authorization.

| Scenario | Before characters | After characters | Before estimated tokens | After estimated tokens |
| --- | ---: | ---: | ---: | ---: |
| Widget | 20,114 | 5,783 | 5,946 | 1,799 |
| Widget with Composio and custom actions | 34,065 | 7,781 | 10,134 | 2,402 |
| Email | 18,252 | 5,144 | 5,373 | 1,570 |
| Threads | 17,790 | 4,247 | 5,223 | 1,296 |

The stable shared prefix is 2,481 characters, or 752 estimated tokens. Estimates use the same Unicode word-fragment and punctuation counter before and after; they are **not provider tokenizer or billing counts**. Actual counts and cache hits depend on the selected model and provider. The before figures were measured from the prompt before compression; after figures were measured from the built agent with representative enabled tools.

The agent still retrieves tenant knowledge for each non-OTP turn, including short follow-ups using conversation context. It does not use a keyword gate or an extra LLM classifier. Tool discovery starts alongside context loading to reduce latency. Retrieved text remains in a lower-priority message, outside the system prompt. Destinations and pending custom action outcomes are checked before publication, so response streaming is disabled while tool progress events remain available.

Unit tests cover prompt composition, shared prefix stability, contextual retrieval, untrusted document placement, pending action wording, destination filtering, crawl restrictions, and cross-visitor ticket access. They do not prove that a model cannot hallucinate; live provider evaluations and production token telemetry remain separate checks.
