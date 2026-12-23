# MCP notifications stay silent

> **Status: LANDED.** Platform fix; covered by `test/unit/mcp-server.test.js`.

## Behavior

A JSON-RPC message without an `id` must produce no response, including when a
known method succeeds or fails. The server currently replies to successful
`ping`, `tools/list`, and `tools/call` notifications. Suppress those responses
while preserving method execution and the existing stderr error log.

An explicit `null` id is a request, as are `0` and `""`; each must be answered,
including when the request queue is full. Single messages and accepted batches
follow the same rule. Queue limits and transport framing stay unchanged.

Source: [JSON-RPC 2.0, sections 4 and 4.1](https://www.jsonrpc.org/specification#notification).

## Verification

Drive the real stdio server with successful and failing notifications followed
by identified requests. Assert that stdout contains only the identified replies,
that null/zero/empty-string ids survive, and that overload answers a null-id
request. Run lint, unit tests, and the site build before opening the PR.
