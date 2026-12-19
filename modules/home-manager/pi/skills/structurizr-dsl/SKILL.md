---
name: structurizr-dsl
description: Model software architecture as C4 diagrams in code with Structurizr DSL, using the official Structurizr MCP server (validate, inspect, parse, export to Mermaid / PlantUML / C4-PlantUML). Use when asked to create or update architecture diagrams, document a system's context / containers / components / deployment, turn notes, whiteboards, or an existing repo into C4 diagrams, export diagrams for a README or PR, or review an existing workspace.dsl.
---

# Structurizr DSL — C4 diagrams as code

Structurizr DSL is the reference implementation of the [C4 model](https://c4model.com): one `workspace.dsl` file holds a single model (people, software systems, containers, components, deployment nodes), and every diagram is a view onto that model. Diagrams are generated, never drawn by hand.

This skill drives the **official Structurizr MCP server** (<https://docs.structurizr.com/ai/mcp>), which the `structurizr-mcp` extension bridges into pi:

| Tool                            | Use it for                                                                            |
| ------------------------------- | ------------------------------------------------------------------------------------- |
| `structurizr_validate`          | "OK" or the parse error. Run this after every edit                                    |
| `structurizr_inspect`           | C4 hygiene violations: missing descriptions, technology, disconnected elements, scope |
| `structurizr_parse`             | The workspace as Structurizr JSON (when you need to query the model)                  |
| `structurizr_export_mermaid`    | One view as Mermaid, ready for a README or PR comment                                 |
| `structurizr_export_plantuml`   | One view as PlantUML                                                                  |
| `structurizr_export_c4plantuml` | One view as C4-PlantUML                                                               |

If a tool reports that the server is unreachable, see "Running the server" below.

## When to use

- Explain a system's structure with diagrams (landscape, context, containers, components, deployment, dynamic)
- Derive C4 diagrams from existing code or infrastructure (EC2, Cloud Run, Slack, CI/CD)
- Keep diagrams up to date in pull requests (export to Mermaid and review the diff)
- Pair a design spec or an ADR with diagrams that cannot drift from it

**When not to use:** screen flows, ER diagrams, or step-by-step protocol details. If a dynamic view is not enough, reach for a different tool.

## Workflow

1. **Decide the level** (do not draw everything at once)
   - System landscape → system context → container → component. Only the levels the question needs
   - Talking about hosting? Add a deployment view. Talking about a flow? Add a dynamic view
2. **Write the model** (`workspace.dsl`): elements and relationships only; views select from them
3. **Validate** with `structurizr_validate`. Fix the reported line and repeat until it returns `OK`
4. **Inspect** with `structurizr_inspect` and fix what matters. Ignore the rest on purpose, not by accident (see "Silencing inspections")
5. **Export** the views you want to show with `structurizr_export_mermaid` (or PlantUML) and paste them into the README, the PR, or the design doc
6. **Commit `workspace.dsl`** as the single source of truth; treat exported diagrams as build output
7. **Guard it in CI** (optional): call the same validate / inspect / export through the MCP server, or the CLI (see `references/dsl-language.md` for the DSL side)

Keep the model in the **project repository** (`docs/architecture/workspace.dsl`), never in a public dotfiles or skill repository.

## Minimal example

```dsl
workspace "Example" "What this workspace models" {

    model {
        user = person "User" "Someone who uses it"
        system = softwareSystem "Target System" "What it does" {
            web = container "Web Application" "The UI" "React"
            api = container "API" "Business logic and storage" "FastAPI + SQLite"
        }

        user -> web "Uses"
        web -> api "Calls" "HTTPS/JSON"
    }

    views {
        systemContext system "ctx" "The big picture" {
            include *
            autoLayout lr
        }
        container system "cont" "Containers" {
            include *
            autoLayout lr
        }
        styles {
            element "Person" { shape Person }
            element "Software System" { background "#1168bd" color "#ffffff" }
            element "Container" { background "#438dd5" color "#ffffff" }
        }
    }
}
```

Validate it, then export `ctx` and `cont` as Mermaid.

## Grammar essentials

- **Element nesting**: `model` > `person` / `softwareSystem` > `container` > `component`. Deployment uses `deploymentEnvironment` > `deploymentNode` > `infrastructureNode` / `containerInstance`
- **One element per line.** `softwareSystem "S" { container "C" }` on a single line fails with "Too many tokens"
- **Relationships**: `a -> b "Description" "Technology"`, or `-> b "Description"` inside the source element (`this` is implied)
- **Identifiers**: declare with `id = person "Name"`; otherwise one is derived from the name (`!identifiers flat|hierarchical` changes the scope)
- **Extras**: `description`, `technology`, `tags`, `url`, `properties`, `perspectives`, `instances`, `healthCheck`
- **Grouping**: `group "Name" { ... }` (elements at the same level only)
- **Views**: `systemLandscape` / `systemContext <system>` / `container <system>` / `component <container>` / `dynamic <*|system|container>` / `deployment <*|system> <environment>` / `filtered <baseKey> include|exclude <tags>` / `custom` / `image`
- **Inside a view**: `include` / `exclude` (identifiers, expressions, `*`), `autoLayout <tb|bt|lr|rl>`, `title`, `description`, `animation`, `default`
- **Styling**: `styles { element "<tag>" { ... } relationship "<tag>" { ... } light { } dark { } }`, `theme` / `themes`
- **Directives**: `!include`, `!docs`, `!adrs`, `!script`, `!identifiers`, `!impliedRelationships`, `!element(s)`, `!relationship(s)`, `!plugin`

Full detail: `references/dsl-language.md`.

## Mistakes that actually bite

- **Omitting view keys.** Auto-generated keys are not stable, so hand-made layout is lost and exports are hard to target. Always write `container system "cont" "Description"`
- **Adding a `views` block removes the default views.** Bring them back with `!script groovy { workspace.views.createDefaultViews() }` if you want them
- **Mixing levels inside a `group`** (people and containers together) is an error
- **Misreading `include *`**: in a system context it means the system in scope plus directly connected people and systems; in a container view, the system's containers plus directly connected people and systems
- **Confusing identifier modes.** The default is flat; without `!identifiers hierarchical` you cannot reference `system.container`
- **Duplicating relationships in both directions.** Prefer one relationship with a clear description
- **`infrastructureNode` must sit inside a `deploymentNode`.** Writing it directly under `deploymentEnvironment` fails validation
- **Not every element pair can be related.** `containerInstance -> containerInstance` is rejected; the allowed combinations are fixed by the DSL
- **Style tags are case sensitive.** Built-ins: `Element`, `Person`, `Software System`, `Container`, `Component`, `Deployment Node`, `Infrastructure Node`, `Software System Instance`, `Container Instance`, `Relationship`
- **Styles and themes are only partly honoured by the Mermaid / PlantUML exporters** (shapes, icons, line colours). Judge the looks in Structurizr local, not in the export

## Silencing inspections

`structurizr_inspect` reports every violation as `ERROR`. Downgrade the ones you accept with workspace or element properties, then re-run it:

```dsl
workspace "Example" "What this workspace models" {
    properties {
        // Two applications in one model, so two container views are intentional
        structurizr.inspection.workspace.scope info
        // Deployment instances are connected by the platform, not by model relationships
        structurizr.inspection.model.element.disconnected info
        // Documentation and ADRs live in the repository, not in the model
        structurizr.inspection.model.softwaresystem.documentation info
        structurizr.inspection.model.softwaresystem.decisions info
    }
    ...
}
```

Names are `structurizr.inspection.` + the inspection type (`model.container.technology`, `model.relationship.technology`, …), wildcards work (`structurizr.inspection.model.*`), and setting a property higher up the model covers everything below it.

## Running the server

The extension talks to `STRUCTURIZR_MCP_URL`, default `https://mcp.structurizr.com/mcp`.

- The **hosted server** needs no setup, but your DSL is sent to a third party. Use it for public or practice material
- For anything private, run the official image locally and point the variable at it:

  ```sh
  docker run -it --rm -p 3000:3000 -e PORT=3000 structurizr/mcp -dsl -mermaid -plantuml
  export STRUCTURIZR_MCP_URL=http://localhost:3000/mcp
  ```

- `/structurizr-status` shows the URL pi is using and whether it answers
- To look at diagrams and fix layout interactively, run Structurizr local:

  ```sh
  docker run -it --rm -p 8080:8080 -v "$PWD:/usr/local/structurizr" structurizr/lite
  # → http://localhost:8080
  ```

## References

- `references/dsl-language.md` — condensed language reference (elements, views, styles, configuration, directives)
- `references/cookbook.md` — recipes from the official cookbook (groups, deployment view, dynamic view, styles, workspace extension)
- Official docs: <https://docs.structurizr.com/dsl/language>, <https://docs.structurizr.com/dsl/cookbook>, <https://c4model.com>, <https://docs.structurizr.com/ai>
