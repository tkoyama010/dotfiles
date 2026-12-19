# Structurizr — tooling and commands

Sources: <https://docs.structurizr.com/commands>, <https://docs.structurizr.com/export>, <https://docs.structurizr.com/ai/mcp> (as of 2026-12).

## Install

```sh
# nixpkgs build of the Java CLI — good for validate / inspect / export
nix run nixpkgs#structurizr-cli -- validate -w workspace.dsl

# Structurizr local (the equivalent of Lite): view diagrams and fix layout
docker run -it --rm -p 8080:8080 -v "$PWD:/usr/local/structurizr" structurizr/lite
# → http://localhost:8080
```

Note: the standalone `structurizr-cli` no longer receives updates; the consolidated tooling (`playground`, `local`, `server`, `export`, `push`, `pull`, …) replaces it. The `nixpkgs#structurizr-cli` build still validates and exports. Check [Commands](https://docs.structurizr.com/commands) for the current surface.

## Commands

| Command                                                                          | What it does                                              |
| -------------------------------------------------------------------------------- | --------------------------------------------------------- |
| `playground`                                                                     | Write DSL and see diagrams in the browser                  |
| `local`                                                                          | Run Structurizr local (Lite): view and edit layout         |
| `server`                                                                         | Run a Structurizr server (licensed)                        |
| `export`                                                                         | Export to PlantUML, Mermaid, static HTML, images, JSON     |
| `push` / `pull`                                                                  | Move workspaces to and from a server                       |
| `branches` / `create` / `delete` / `lock` / `unlock` / `merge`                    | Server workspace management                                |
| `validate`                                                                       | Check the workspace parses and is consistent               |
| `inspect`                                                                        | Run inspections (naming, missing descriptions, direction…) |
| `list`                                                                           | List the elements in a workspace                           |
| `version` / `help`                                                               | —                                                          |

Java CLI examples (arguments are `-w` / `-f` / `-o`):

```sh
structurizr-cli validate -w workspace.dsl
structurizr-cli inspect  -w workspace.dsl -severity error,warning
structurizr-cli list     -w workspace.dsl
structurizr-cli export   -w workspace.dsl -f mermaid -o diagrams
```

## Export formats (`export -format`)

| Format                                    | Use                                                                  |
| ----------------------------------------- | -------------------------------------------------------------------- |
| `plantuml` (= `plantuml/structurizr`)     | Default PlantUML output                                              |
| `plantuml/c4plantuml`                     | C4-PlantUML macros (the community standard)                          |
| `mermaid`                                 | Mermaid, pastes straight into GitHub and Markdown                    |
| `websequencediagrams`                     | For dynamic views                                                    |
| `static`                                  | Static HTML site, one file per view                                  |
| `png` / `svg`                             | Images via the browser-based renderer                                |
| `json`                                    | Structurizr JSON, to hand to other tools                             |
| `theme`                                   | Build a theme from the workspace styles and tags                     |
| fully qualified class name                | Custom exporter (put the JAR in a `plugins` directory)               |

- Without `-output`, files land next to the workspace; otherwise one file per view in the given directory
- PlantUML and Mermaid do **not** reproduce every style (shapes, icons, line colours). Use the playground / local / server to judge the looks

## inspect (model hygiene)

```sh
structurizr-cli inspect -w workspace.dsl -severity error,warning
```

Every violation is `error` by default. Change the severity with properties on the workspace or on an element:

```dsl
workspace {
    properties {
        structurizr.inspection.* info
        structurizr.inspection.model.element.disconnected info
        structurizr.inspection.model.softwaresystem.documentation info
    }
}
```

- Property name: `structurizr.inspection.` + the inspection type (for example `model.container.technology`)
- Wildcards work (`structurizr.inspection.model.*`); relationships can be narrowed by types (`model.relationship[component->component].technology`)
- Setting it higher up the model applies to everything below

Common inspection types: `workspace.scope` (container views spanning several systems), `model.person.description`, `model.softwaresystem.description` / `.documentation` / `.decisions`, `model.container.description` / `.technology`, `model.component.description` / `.technology`, `model.deploymentnode.description` / `.technology` / `.empty`, `model.infrastructurenode.description` / `.technology`, `model.element.disconnected` / `.noview`, `model.relationship.description` / `.technology`, `views.empty` / `views.view.empty` / `.key` / `.layout`.

A practical split for CI: fail on `-severity error,warning`, and downgrade the violations you accept on purpose to `info` via properties.

## Official MCP server (the vendor-supported way to let an agent drive Structurizr)

Structurizr ships a free MCP server (<https://github.com/structurizr/structurizr/tree/main/structurizr-mcp>). It runs standalone over stateless HTTP and exposes:

- `-dsl`: validate, parse, and inspect a DSL string
- `-mermaid` / `-plantuml`: export a view to Mermaid, PlantUML, or C4-PlantUML
- `-server-create` / `-server-read` / `-server-update` / `-server-delete`: manage workspaces on a Structurizr server

Two ways to reach it:

```sh
# Hosted instance (DSL, PlantUML, and Mermaid tools enabled). Zero install, but your
# DSL leaves the machine — avoid it for private architecture.
#   https://mcp.structurizr.com/mcp

# Self-hosted
docker pull structurizr/mcp
docker run -it --rm -p 3000:3000 -e PORT=3000 structurizr/mcp -dsl -mermaid -plantuml
```

Clients that only speak stdio (Claude Desktop, and pi without an MCP bridge extension) connect through `mcp-remote`:

```json
{ "mcpServers": { "structurizr-mcp": { "command": "npx", "args": ["mcp-remote", "http://localhost:3000/mcp"] } } }
```

pi has no built-in MCP support: it expects CLI tools documented by a skill (which is what this skill does), or an extension that bridges an MCP server. So the default here is the CLI; wire the MCP server only if you want the agent to call validate / inspect / export as tools.

## CI example

```yaml
- run: nix run nixpkgs#structurizr-cli -- validate -w docs/architecture/workspace.dsl
- run: nix run nixpkgs#structurizr-cli -- inspect -w docs/architecture/workspace.dsl -severity error,warning
- run: nix run nixpkgs#structurizr-cli -- export -w docs/architecture/workspace.dsl -f mermaid -o /tmp/diagrams
```

If you commit generated diagrams, have CI export them and fail when the diff is non-empty, so they cannot go stale.

## Alternatives to Structurizr

- **Mermaid C4 syntax** (`C4Context`): no extra dependency and a single file, but the model and the views are not separated, so several diagrams cannot share one model
- **C4-PlantUML**: one file per diagram, same limitation
- **D2 / Graphviz**: general purpose; you invent the C4 notation yourself

Pick Structurizr when you need one model and many views. For a single diagram, Mermaid is enough.
