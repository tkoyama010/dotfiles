# Session hygiene

## Delegate light work to a cheaper subagent

Routine, low-judgment subtasks do not need the main conversation's model. Hand them to the `light-task` subagent (Haiku) instead of doing them inline:

- reading a file, log or command output and reporting what it says
- checking the status of a CI run, pull request or background job
- appending a line to an existing log, ledger or checklist file
- re-checking something already looked at, to see whether it changed

Keep work that needs design decisions, careful review or a long chain of reasoning in the main conversation.

## Split long sessions at natural breakpoints

A long session resends its whole context on every turn, so cost per turn keeps growing even when each step is small. When a unit of work is finished (a PR is opened, a question is answered, a task moves to a different topic), and the conversation has grown long:

1. Write a short handoff: the goal, what is done, decisions made and why, open questions, and the next concrete step, with file paths, branch names and links.
2. Suggest that the user start a new session (or run `/compact` with that handoff as the focus) instead of continuing the old one.

Do not split in the middle of a change that is not yet committed or verified.
