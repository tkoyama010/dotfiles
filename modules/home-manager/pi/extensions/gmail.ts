/**
 * Gmail: reads and draft saving only. Everything else is blocked. Sending is
 * never allowed.
 *
 * Why: an agent called the Gmail API directly and sent mail. The user wants to
 * check the recipient and the text before anything leaves, so the harness
 * closes the send paths.
 *
 * Allowed:
 * - Reading (the MCP list-inbox / get-email / search-emails tools, Gmail API GET)
 * - Saving a draft (the gmail_save_draft tool this extension registers)
 *
 * Blocked (everything outside the allowlist above):
 * - The MCP send-email / reply-to-email tools
 * - Unknown mail-ish tools (anything not on the allowlist is denied by default)
 * - Gmail API calls from bash that are not GET (POST / PUT / PATCH / DELETE)
 * - Gmail API calls from bash that carry a body (curl -d and friends, which
 *   turn into POST without naming the method)
 * - Gmail API write paths from bash (send, modify, trash, settings, labels, ...)
 * - Running the pi-google-services CLI from bash
 * - Driving the Gmail web UI in a browser (Playwright and friends). This is
 *   enforced for every tool that takes a URL, not only for bash.
 *
 * Host names are compared case-insensitively: DNS is case-insensitive too, so a
 * case-sensitive match would let an uppercase host slip past the gate.
 *
 * The send paths are the Gmail API and the Gmail web UI. This environment has
 * no SMTP credentials, but smtp.gmail.com is blocked anyway.
 */

import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";

const CONFIG_DIR = join(homedir(), ".config/pi-google-services");
const TOKENS_PATH = join(CONFIG_DIR, "tokens.json");
const CREDENTIALS_PATH = join(CONFIG_DIR, "credentials.json");
const GMAIL = "https://gmail.googleapis.com/gmail/v1/users/me";

/** Treat a token as expired this long before it actually expires. */
const EXPIRY_SLACK_MS = 60_000;

/** Lifetime to assume when the refresh response carries no expires_in. */
const FALLBACK_EXPIRES_IN_SECONDS = 3600;
const MILLIS_PER_SECOND = 1000;

/** A non-ASCII subject needs an RFC 2047 encoded-word or it arrives mangled. */
const ASCII_ONLY = /^[\x20-\x7e]*$/;

/**
 * The only tools that pass. Three read tools and the draft tool this extension
 * registers. Any other mail-ish tool is denied by default.
 */
const ALLOWED_TOOLS = new Set([
	"gmail_save_draft",
	"list-inbox",
	"get-email",
	"search-emails",
]);

/**
 * Tool names that count as mail-ish. Anything here that is not on the allowlist
 * is denied. draft / thread are left out on purpose: other extensions use them
 * too (slack_save_draft, zulip_get_drafts), so matching them would block
 * unrelated tools.
 */
const MAIL_TOOL = /(^|[-_])(gmail|mail|email|inbox)/i;

/**
 * HTTP methods that write. Only GET passes. Also matches the `--request=POST`
 * spelling with an equals sign.
 */
const WRITE_METHOD = /(-X|--request)[\s=]*["']?(POST|PUT|PATCH|DELETE)/i;

/**
 * curl spellings that send a body, and therefore a POST, without naming the
 * method. WRITE_METHOD cannot see these. The only read case is `curl -G -d`,
 * which is not worth carving out: refuse it and stay on the safe side.
 */
const IMPLIED_WRITE =
	/\s(-d\b|--data\S*|--json\b|-F\b|--form\b|-T\b|--upload-file\b)/;

/** Gmail API paths that are not reads. */
const WRITE_PATH =
	/\/(send|modify|trash|untrash|batchModify|batchDelete|delete|insert|import|settings|filters|labels|delegates|forwardingAddresses|watch|stop)\b/i;

/** The Gmail API host. */
const GMAIL_API = /gmail\.googleapis\.com/i;

/** The Gmail web UI. Never open it in a browser. */
const GMAIL_UI = /mail\.google\.com|gmail\.com\/mail/i;

/** Characters that would let a value inject another header. */
const CRLF = /[\r\n]/;

/**
 * Paths to stop when they show up in a bash command, in order. The reason text
 * is handed back to the agent as is.
 */
const BASH_BLOCKERS: Array<[RegExp, string]> = [
	[
		/send-email|reply-to-email/i,
		"Sending mail is not allowed. Use the MCP list-inbox / get-email / search-emails tools to read, and gmail_save_draft to save a draft.",
	],
	[
		/pi-google-services/i,
		"Running the pi-google-services CLI from bash is not allowed. Use the MCP tools (gmail_save_draft and friends) to read Gmail and save drafts.",
	],
	[
		/mail\.google\.com|gmail\.com\/mail/i,
		"Driving the Gmail web UI in a browser is not allowed. Use the MCP tools to read. The user sends mail by hand.",
	],
	[
		/smtp\.gmail\.com/i,
		"Sending over SMTP is not allowed. The user sends mail by hand from the Gmail web UI.",
	],
];

interface Tokens {
	access_token: string;
	refresh_token: string;
	expiry?: string;
}

interface Credentials {
	client_id: string;
	client_secret: string;
	token_uri: string;
}

// Reuse what pi-google-services already logged in with. tokens.json usually
// holds an expired access_token, so check the expiry and refresh when needed.
function credentials(): Credentials {
	const raw = JSON.parse(readFileSync(CREDENTIALS_PATH, "utf8")) as Record<
		string,
		Credentials
	>;
	const inner = raw.installed ?? raw.web;
	if (!inner) {
		throw new Error(`No OAuth client in ${CREDENTIALS_PATH}`);
	}
	return inner;
}

let cached: { token: string; expiresAt: number } | undefined;

function expired(expiresAt: number): boolean {
	return Date.now() + EXPIRY_SLACK_MS >= expiresAt;
}

async function refresh(
	tokens: Tokens,
): Promise<{ token: string; expiresAt: number }> {
	const client = credentials();
	const response = await fetch(client.token_uri, {
		method: "POST",
		headers: { "Content-Type": "application/x-www-form-urlencoded" },
		body: new URLSearchParams({
			client_id: client.client_id,
			client_secret: client.client_secret,
			refresh_token: tokens.refresh_token,
			grant_type: "refresh_token",
		}),
	});
	if (!response.ok) {
		throw new Error(
			`Google token refresh failed: ${response.status} ${await response.text()}`,
		);
	}
	const body = (await response.json()) as {
		access_token: string;
		expires_in?: number;
	};
	const seconds = body.expires_in ?? FALLBACK_EXPIRES_IN_SECONDS;
	return {
		token: body.access_token,
		expiresAt: Date.now() + seconds * MILLIS_PER_SECOND,
	};
}

async function accessToken(force = false): Promise<string> {
	if (!force && cached && !expired(cached.expiresAt)) {
		return cached.token;
	}
	const tokens = JSON.parse(readFileSync(TOKENS_PATH, "utf8")) as Tokens;
	let expiry = 0;
	if (tokens.expiry) {
		expiry = Date.parse(tokens.expiry);
	}
	if (!force && tokens.access_token && expiry && !expired(expiry)) {
		cached = { token: tokens.access_token, expiresAt: expiry };
		return cached.token;
	}
	cached = await refresh(tokens);
	return cached.token;
}

async function request(
	token: string,
	path: string,
	init: { method: string; body?: unknown },
): Promise<Response> {
	const options: RequestInit = {
		method: init.method,
		headers: {
			Authorization: `Bearer ${token}`,
			"Content-Type": "application/json; charset=utf-8",
		},
	};
	if (init.body !== undefined) {
		options.body = JSON.stringify(init.body);
	}
	return fetch(`${GMAIL}${path}`, options);
}

async function gmail(
	path: string,
	init: { method: string; body?: unknown } = { method: "GET" },
): Promise<Record<string, unknown>> {
	let response = await request(await accessToken(), path, init);
	if (response.status === 401) {
		response = await request(await accessToken(true), path, init);
	}
	const text = await response.text();
	if (!response.ok) {
		throw new Error(`Gmail ${path} failed: ${response.status} ${text}`);
	}
	return JSON.parse(text) as Record<string, unknown>;
}

function base64Url(input: string): string {
	return Buffer.from(input, "utf8").toString("base64url");
}

function encodeHeader(value: string): string {
	if (ASCII_ONLY.test(value)) {
		return value;
	}
	return `=?UTF-8?B?${Buffer.from(value, "utf8").toString("base64")}?=`;
}

function message(options: {
	to: string;
	cc?: string;
	subject: string;
	body: string;
}): string {
	// A newline lets a caller append headers such as Bcc, so even a draft can end
	// up addressed to someone the user never sees.
	if (CRLF.test(options.to) || CRLF.test(options.cc ?? "")) {
		throw new Error("to / cc must not contain CR or LF");
	}

	const lines = [`To: ${options.to}`];
	if (options.cc) {
		lines.push(`Cc: ${options.cc}`);
	}
	lines.push(
		`Subject: ${encodeHeader(options.subject)}`,
		"MIME-Version: 1.0",
		'Content-Type: text/plain; charset="UTF-8"',
		"Content-Transfer-Encoding: base64",
		"",
		Buffer.from(options.body, "utf8").toString("base64"),
	);
	return lines.join("\r\n");
}

/** Inspect a bash command string and return a reason to block it, if any. */
function bashBlockReason(command: string): string | undefined {
	for (const [pattern, reason] of BASH_BLOCKERS) {
		if (pattern.test(command)) {
			return reason;
		}
	}

	if (!GMAIL_API.test(command)) {
		return undefined;
	}

	const method = command.match(WRITE_METHOD);
	if (method) {
		return `The Gmail API allows reads (GET) only; ${method[2]} is not allowed. Use gmail_save_draft to save a draft.`;
	}

	const implied = command.match(IMPLIED_WRITE);
	if (implied) {
		return `The Gmail API allows reads (GET) only; ${implied[1]} sends a body, which is not a GET. Use gmail_save_draft to save a draft.`;
	}

	const path = command.match(WRITE_PATH);
	if (path) {
		return `The Gmail API write path (${path[1]}) is not allowed. Reads only.`;
	}

	return undefined;
}

export default function (pi: ExtensionAPI) {
	pi.registerTool({
		// The draft lands in the Gmail drafts folder. The user opens it, checks it,
		// and sends it by hand. Sending itself is not reachable from this extension.
		name: "gmail_save_draft",
		label: "Gmail: Save Draft",
		description:
			"Save an email as a Gmail draft. Shows up in the Drafts folder for review; the message is NEVER sent. Use this instead of any send tool. Pass thread_id to put a reply draft in an existing thread.",
		parameters: Type.Object({
			to: Type.String({ description: "Recipient, comma separated" }),
			subject: Type.String({ description: "Subject line" }),
			body: Type.String({ description: "Plain text body" }),
			cc: Type.Optional(Type.String({ description: "Cc, comma separated" })),
			thread_id: Type.Optional(
				Type.String({
					description:
						"Gmail thread id to draft a reply in. Get it from search-emails or get-email.",
				}),
			),
		}),
		async execute(_id, params) {
			const payload: Record<string, unknown> = {
				raw: base64Url(message(params)),
			};
			if (params.thread_id) {
				payload.threadId = params.thread_id;
			}
			const draft = await gmail("/drafts", {
				method: "POST",
				body: { message: payload },
			});
			const id = (draft.id as string | undefined) ?? "";
			return {
				content: [
					{
						type: "text",
						text: `Draft ${id} saved to Gmail. User reviews and sends it from Gmail.`,
					},
				],
				details: {},
			};
		},
	});

	pi.on("tool_call", (event) => {
		// 1. Deny by tool name. The allowlist means a mail tool added later is denied
		//    by default, without touching this file.
		if (MAIL_TOOL.test(event.toolName) && !ALLOWED_TOOLS.has(event.toolName)) {
			return {
				block: true,
				reason: `Gmail allows reads and draft saving only; ${event.toolName} is not allowed. The user sends mail by hand from the Gmail web UI.`,
			};
		}

		// 2. Keep every tool out of the Gmail web UI, not only bash. A tool that takes
		//    a URL never reaches the bash gate, so look at the input itself.
		//    Allowlisted tools are reads and draft saving only, so skip them: a draft
		//    body may legitimately contain a Gmail URL.
		if (
			!ALLOWED_TOOLS.has(event.toolName) &&
			GMAIL_UI.test(JSON.stringify(event.input ?? {}))
		) {
			return {
				block: true,
				reason:
					"Driving the Gmail web UI in a browser is not allowed. Use the MCP tools to read. The user sends mail by hand.",
			};
		}

		if (event.toolName !== "bash") {
			return;
		}

		// 3. Block the send paths from bash. The Gmail API passes as GET only.
		const command = String((event.input as { command?: string }).command ?? "");
		const reason = bashBlockReason(command);
		if (reason) {
			return { block: true, reason };
		}
	});
}
