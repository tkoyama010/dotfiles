{ ... }:
{
  home.file.".claude/statusline.sh" = {
    source = ../../../.claude/statusline.sh;
    executable = true;
  };

  # A Haiku subagent for routine reads, status checks and small appends, so
  # they do not run on the main conversation's model. Deployed as a single
  # file because ~/.claude/agents also holds unmanaged local agents.
  # https://code.claude.com/docs/en/sub-agents.md
  home.file.".claude/agents/light-task.md".source = ./agents/light-task.md;

  # User-level rules load in every project, next to ~/.claude/CLAUDE.md,
  # which stays a hand-edited file.
  # https://code.claude.com/docs/en/memory.md#user-level-rules
  home.file.".claude/rules/session-hygiene.md".source = ./rules/session-hygiene.md;

  home.sessionVariables = {
    # Load MCP tool definitions upfront while they fit in 10% of the context
    # window and defer them behind tool search only above that, instead of
    # always deferring (the default). Small setups then skip the search
    # round trip; large ones behave as before.
    # https://code.claude.com/docs/en/mcp.md#configure-tool-search
    #
    # To keep one frequently used server loaded regardless of this setting,
    # set "alwaysLoad": true in that server's MCP configuration, e.g.
    #   "mcpServers": { "<server>": { ..., "alwaysLoad": true } }
    # https://code.claude.com/docs/en/mcp.md#exempt-a-server-from-deferral
    ENABLE_TOOL_SEARCH = "auto";

    # Auto-compaction can be made to trigger earlier with
    # CLAUDE_AUTOCOMPACT_PCT_OVERRIDE (1-100, lower compacts sooner) or
    # CLAUDE_CODE_AUTO_COMPACT_WINDOW (a token count of 100000 or more).
    # Left unset; rules/session-hygiene.md asks for a handoff to a new session
    # at natural breakpoints instead.
    # https://code.claude.com/docs/en/env-vars.md
  };
}
