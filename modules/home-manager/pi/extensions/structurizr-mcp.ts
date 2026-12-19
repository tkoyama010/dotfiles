/**
 * Structurizr MCP bridge extension.
 *
 * Connects to the official Structurizr MCP server (https://docs.structurizr.com/ai/mcp) and
 * exposes its tools to pi:
 *
 *   structurizr_validate           check that a DSL workspace parses and is consistent
 *   structurizr_inspect            report C4 model hygiene violations (missing descriptions, …)
 *   structurizr_parse              turn DSL into a Structurizr JSON workspace
 *   structurizr_export_mermaid     export one view as Mermaid
 *   structurizr_export_plantuml    export one view as PlantUML
 *   structurizr_export_c4plantuml  export one view as C4-PlantUML
 *
 * Server URL: STRUCTURIZR_MCP_URL, default https://mcp.structurizr.com/mcp.
 *
 * The hosted instance needs no setup, but it receives the DSL you send it. For models that
 * should not leave the machine, run the Docker image and point the environment variable at it:
 *
 *   docker run -it --rm -p 3000:3000 -e PORT=3000 structurizr/mcp -dsl -mermaid -plantuml
 *   export STRUCTURIZR_MCP_URL=http://localhost:3000/mcp
 *
 * pi ships without built-in MCP support, so this file is the bridge. It speaks the MCP
 * streamable HTTP transport with `fetch` instead of pulling in an SDK, because a dotfiles
 * extension is a single file with no `node_modules` next to it: the protocol surface we need
 * (initialize, tools/list, tools/call) is a handful of JSON-RPC requests.
 */

import process from "node:process";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";

const DEFAULT_URL = "https://mcp.structurizr.com/mcp";
const PROTOCOL_VERSION = "2025-06-18";
const CALL_TIMEOUT_MS = 60_000;

/** The tools we expose, with the pi name and the description shown to the model. */
const EXPOSED_TOOLS: Array<{
	mcp: string;
	pi: string;
	description: string;
	viewKey?: boolean;
}> = [
	{
		mcp: "validate",
		pi: "structurizr_validate",
		description:
			"Validate a Structurizr DSL workspace. Returns OK, or the parse error with the line to fix.",
	},
	{
		mcp: "inspect",
		pi: "structurizr_inspect",
		description:
			"Inspect a Structurizr DSL workspace for C4 model problems: missing descriptions or technology, disconnected elements, workspace scope. Returns the violations as JSON.",
	},
	{
		mcp: "parse",
		pi: "structurizr_parse",
		description:
			"Parse a Structurizr DSL workspace into the Structurizr JSON format.",
	},
	{
		mcp: "export-mermaid",
		pi: "structurizr_export_mermaid",
		description:
			"Export one view of a Structurizr DSL workspace as Mermaid, for a README, PR, or design doc.",
		viewKey: true,
	},
	{
		mcp: "export-plantuml",
		pi: "structurizr_export_plantuml",
		description: "Export one view of a Structurizr DSL workspace as PlantUML.",
		viewKey: true,
	},
	{
		mcp: "export-c4plantuml",
		pi: "structurizr_export_c4plantuml",
		description:
			"Export one view of a Structurizr DSL workspace as C4-PlantUML.",
		viewKey: true,
	},
];

interface JsonRpcMessage {
	jsonrpc?: string;
	id?: number;
	result?: unknown;
	error?: { code?: number; message?: string };
}

function serverUrl(): string {
	const configured = process.env.STRUCTURIZR_MCP_URL?.trim();
	return configured && configured.length > 0 ? configured : DEFAULT_URL;
}

/** The transport answers either with JSON or with an SSE stream of `data:` lines. */
function parsePayload(body: string): JsonRpcMessage {
	const trimmed = body.trim();
	if (trimmed.startsWith("{")) return JSON.parse(trimmed) as JsonRpcMessage;
	for (const line of trimmed.split("\n")) {
		const match = line.match(/^data:\s*(.+)$/);
		if (match) return JSON.parse(match[1]) as JsonRpcMessage;
	}
	throw new Error(
		`Unexpected response from the MCP server: ${trimmed.slice(0, 200)}`,
	);
}

export default async function (pi: ExtensionAPI) {
	let sessionId: string | undefined;
	let nextId = 1;
	let ready: Promise<void> | undefined;
	const registered = new Set<string>();

	async function post(
		payload: JsonRpcMessage,
		signal?: AbortSignal,
	): Promise<JsonRpcMessage> {
		const timeout = AbortSignal.timeout(CALL_TIMEOUT_MS);
		const response = await fetch(serverUrl(), {
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				Accept: "application/json, text/event-stream",
				...(sessionId ? { "mcp-session-id": sessionId } : {}),
			},
			body: JSON.stringify(payload),
			signal: signal ?? timeout,
		});
		const assigned = response.headers.get("mcp-session-id");
		if (assigned) sessionId = assigned;
		if (!response.ok) {
			throw new Error(
				`HTTP ${response.status} ${response.statusText} from ${serverUrl()}`,
			);
		}
		const body = await response.text();
		// Notifications are acknowledged with 202 and an empty body.
		if (body.trim() === "") return {};
		return parsePayload(body);
	}

	async function request(method: string, params?: unknown): Promise<unknown> {
		const id = nextId++;
		const message = await post({ jsonrpc: "2.0", id, method, params });
		if (message.error)
			throw new Error(
				message.error.message ?? `MCP error ${message.error.code}`,
			);
		return message.result;
	}

	async function initialize(): Promise<void> {
		sessionId = undefined;
		await post({
			jsonrpc: "2.0",
			id: nextId++,
			method: "initialize",
			params: {
				protocolVersion: PROTOCOL_VERSION,
				capabilities: {},
				clientInfo: { name: "pi-structurizr-mcp", version: "0.1.0" },
			},
		});
		// Notification: no id, no response expected.
		await post({ jsonrpc: "2.0", method: "notifications/initialized" });
	}

	function ensureReady(): Promise<void> {
		if (ready) return ready;
		ready = initialize().catch((error) => {
			ready = undefined;
			const reason = error instanceof Error ? error.message : String(error);
			throw new Error(
				`Could not reach the Structurizr MCP server at ${serverUrl()}: ${reason}. ` +
					`Run it locally with "docker run -it --rm -p 3000:3000 -e PORT=3000 structurizr/mcp -dsl -mermaid -plantuml" ` +
					"and set STRUCTURIZR_MCP_URL=http://localhost:3000/mcp, or leave the variable unset to use the hosted server.",
			);
		});
		return ready;
	}

	async function callTool(
		mcpName: string,
		args: Record<string, unknown>,
	): Promise<string> {
		await ensureReady();
		let result: {
			content?: Array<{ type?: string; text?: string }>;
			isError?: boolean;
		};
		try {
			result = (await request("tools/call", {
				name: mcpName,
				arguments: args,
			})) as typeof result;
		} catch (error) {
			// A stale session shows up as an HTTP error; reconnect once and retry.
			const reason = error instanceof Error ? error.message : String(error);
			if (!reason.startsWith("HTTP "))
				throw new Error(`Structurizr MCP tool "${mcpName}" failed: ${reason}`);
			ready = undefined;
			await ensureReady();
			result = (await request("tools/call", {
				name: mcpName,
				arguments: args,
			})) as typeof result;
		}
		const text = (result.content ?? [])
			.filter((part) => part.type === "text" && typeof part.text === "string")
			.map((part) => part.text as string)
			.join("\n")
			.trim();
		if (result.isError)
			throw new Error(text || `Structurizr MCP tool "${mcpName}" failed`);
		return text || "(no output)";
	}

	/** The export tools answer with JSON such as {"definition": "graph TB\n…"}; show the diagram. */
	function unwrapExport(text: string): string {
		try {
			const parsed = JSON.parse(text) as { definition?: unknown };
			if (typeof parsed.definition === "string") return parsed.definition;
		} catch {
			// Not JSON: return the text as-is.
		}
		return text;
	}

	/** Register every exposed tool up front: a missing server must not hide the tools. */
	function registerTools(): void {
		for (const tool of EXPOSED_TOOLS) {
			if (registered.has(tool.pi)) continue;
			registered.add(tool.pi);
			pi.registerTool({
				name: tool.pi,
				label: `Structurizr: ${tool.mcp}`,
				description: `${tool.description} (through the Structurizr MCP server at ${serverUrl()})`,
				promptSnippet: tool.viewKey
					? `Export a Structurizr view as ${tool.mcp.replace("export-", "")}`
					: `Structurizr ${tool.mcp} for a DSL workspace`,
				parameters: Type.Object({
					dsl: Type.String({
						description: "The Structurizr DSL workspace source",
					}),
					...(tool.viewKey
						? {
								viewKey: Type.String({
									description: 'View key to export, e.g. "cont" or "ctx"',
								}),
							}
						: {}),
				}),
				async execute(_toolCallId, params) {
					const args: Record<string, unknown> = { dsl: params.dsl };
					if (tool.viewKey && params.viewKey) args.viewKey = params.viewKey;
					const text = await callTool(tool.mcp, args);
					return {
						content: [
							{ type: "text", text: tool.viewKey ? unwrapExport(text) : text },
						],
						details: { tool: tool.mcp },
					};
				},
			});
		}
	}

	registerTools();

	// Warm the connection so the first tool call is fast. A failure here is fine: the tool call
	// reports the problem with instructions on how to start the server.
	void ensureReady().catch(() => {});

	pi.registerCommand("structurizr-status", {
		description:
			"Show the Structurizr MCP server URL and whether pi can reach it",
		async handler(_args, ctx) {
			try {
				ready = undefined;
				await ensureReady();
				const listed = (await request("tools/list")) as { tools?: unknown[] };
				ctx.ui.notify(
					`Structurizr MCP: ${serverUrl()} (reachable, ${listed.tools?.length ?? 0} tools on the server)`,
					"info",
				);
			} catch (error) {
				ctx.ui.notify(
					error instanceof Error ? error.message : String(error),
					"error",
				);
			}
		},
	});
}
