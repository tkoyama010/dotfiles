/**
 * Gmail は読み取りと下書き登録だけ。それ以外は全部止める。送信は絶対に禁止。
 *
 * 経緯: エージェントが Gmail API を直に叩いてメールを送ってしまった。
 * 宛先や文面の確認は本人がやりたいので、ハーネス側で送信経路を塞ぐ。
 *
 * 許可するもの:
 * - 読み取り（MCP の list-inbox / get-email / search-emails、Gmail API の GET）
 * - 下書きの登録（この拡張が登録する gmail_save_draft）
 *
 * 止めるもの（上の許可以外の全部）:
 * - MCP ツールの send-email / reply-to-email
 * - 未知のメール系ツール（許可リストに無いものは既定で止める）
 * - bash から Gmail API を GET 以外で叩く（POST / PUT / PATCH / DELETE）
 * - bash から Gmail API の書き込みパスを叩く（send, modify, trash, settings など）
 * - bash から pi-google-services を起動して送信ツールを叩く
 * - ブラウザで Gmail の画面を操作する（Playwright などで mail.google.com を触る）
 *
 * 送信経路は Gmail API と Gmail の画面だけ。SMTP の資格情報はこの環境に無いが、
 * 念のため smtp.gmail.com も塞いでいる。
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

/** 期限切れとみなす余裕。 */
const EXPIRY_SLACK_MS = 60_000;

/** access_token の寿命が分からないときに使う秒数。 */
const FALLBACK_EXPIRES_IN_SECONDS = 3600;
const MILLIS_PER_SECOND = 1000;

/** 日本語の件名は RFC 2047 の encoded-word でないと文字化けする。 */
const ASCII_ONLY = /^[\x20-\x7e]*$/;

/**
 * 許可する MCP ツール。読み取り 3 つと、この拡張が登録する下書き 1 つだけ。
 * ここに無いメール系ツールは既定で止める。
 */
const ALLOWED_TOOLS = new Set([
	"gmail_save_draft",
	"list-inbox",
	"get-email",
	"search-emails",
]);

/** メール系とみなすツール名。許可リストに無ければ止める。 */
const MAIL_TOOL = /(^|[-_])(gmail|mail|email|inbox|draft|thread)/i;

/** GET 以外の HTTP メソッド。読み取りだけを通す。 */
const WRITE_METHOD = /(-X|--request)\s*["']?(POST|PUT|PATCH|DELETE)/i;

/** Gmail API のうち、読み取り以外のパス。 */
const WRITE_PATH =
	/\/(send|modify|trash|untrash|batchModify|batchDelete|delete|insert|import|settings|filters|delegates|forwardingAddresses|watch|stop)\b/i;

const GMAIL_API = /gmail\.googleapis\.com/;

/**
 * bash で見つかったら止める経路。上から順に見る。
 * 理由の文面はそのままエージェントに返る。
 */
const BASH_BLOCKERS: Array<[RegExp, string]> = [
	[
		/(send-email|reply-to-email)/,
		"メールの送信は禁止されている。読み取りは MCP の list-inbox / get-email / search-emails、下書きは gmail_save_draft を使う。",
	],
	[
		/pi-google-services/,
		"pi-google-services を bash から起動するのは禁止されている。Gmail の読み取りと下書きは MCP のツール（gmail_save_draft など）を使う。",
	],
	[
		/mail\.google\.com|gmail\.com\/mail/,
		"Gmail の画面をブラウザで操作するのは禁止されている。読み取りは MCP のツールを使う。送信は本人が手で行う。",
	],
	[
		/smtp\.gmail\.com/,
		"SMTP での送信は禁止されている。送信は本人が Gmail の画面から手で行う。",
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

// pi-google-services のログイン結果をそのまま使う。tokens.json は
// 期限切れの access_token を保持していることが多いので、期限を見て更新する。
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

/** bash のコマンド文字列を見て、止める理由があれば返す。 */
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
		return `Gmail API は読み取り（GET）だけ許可されている（${method[2]} は不可）。下書きは gmail_save_draft を使う。`;
	}

	const path = command.match(WRITE_PATH);
	if (path) {
		return `Gmail API の書き込みパス（${path[1]}）は禁止されている。読み取りだけ許可されている。`;
	}

	return undefined;
}

export default function (pi: ExtensionAPI) {
	pi.registerTool({
		// 下書きは Gmail の下書きフォルダに入る。本人が開いて確認してから送る。
		// 送信そのものはこの拡張からは呼べない。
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
		// 1. ツール名で止める。許可リスト方式なので、増えたメール系ツールも既定で止まる。
		if (MAIL_TOOL.test(event.toolName) && !ALLOWED_TOOLS.has(event.toolName)) {
			return {
				block: true,
				reason: `Gmail は読み取りと下書き登録だけ許可されている（${event.toolName} は不可）。送信は本人が Gmail の画面から手で行う。`,
			};
		}

		if (event.toolName !== "bash") {
			return;
		}

		// 2. bash から送信経路に入るのを止める。Gmail API は GET だけ通す。
		const command = String((event.input as { command?: string }).command ?? "");
		const reason = bashBlockReason(command);
		if (reason) {
			return { block: true, reason };
		}
	});
}
