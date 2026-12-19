---
name: structurizr-dsl
description: Write, validate, and export C4 model architecture diagrams as code with Structurizr DSL (workspace.dsl). Use when asked to create or update architecture diagrams, document a system's context / containers / components / deployment, turn notes, whiteboards, or an existing repo into C4 diagrams, export diagrams to PlantUML / Mermaid / PNG / SVG / static HTML, or review an existing workspace.dsl.
---

# Structurizr DSL — C4 diagrams as code

Structurizr DSL is the reference implementation of the [C4 model](https://c4model.com): one `workspace.dsl` file holds a single model (people, software systems, containers, components, deployment nodes) and the views are projections of it. Diagrams are generated, never drawn by hand.

## When to use

- Explain a system's structure with diagrams (landscape, context, containers, components, deployment, dynamic)
- Derive C4 diagrams from existing code or infrastructure (EC2, Cloud Run, Slack, CI/CD)
- Keep diagrams up to date in pull requests (export to PlantUML / Mermaid and review the diff)
- Pair a design spec or an ADR with diagrams that cannot drift from it

**When not to use:** screen flows, ER diagrams, or step-by-step protocol details. If a dynamic view is not enough, reach for a different tool.

## Workflow

1. **Decide the level** (do not draw everything at once)
   - System landscape → system context → container → component. Only the levels the question needs
   - Talking about hosting? Add a deployment view. Talking about a flow? Add a dynamic view
2. **Write the model** (`workspace.dsl`). Elements and relationships only; views select from them
3. **Validate**
   ```sh
   nix run nixpkgs#structurizr-cli -- validate -w workspace.dsl
   ```
4. **Export** something reviewers can read (Markdown-friendly formats are best)
   ```sh
   nix run nixpkgs#structurizr-cli -- export -w workspace.dsl -f mermaid -o diagrams
   nix run nixpkgs#structurizr-cli -- export -w workspace.dsl -f plantuml/c4plantuml -o diagrams
   ```
5. **Commit it.** `workspace.dsl` is the single source of truth; treat exported diagrams as build output
6. **Guard it in CI** (optional): run `validate` and `export` so diagrams cannot rot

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

## Grammar essentials

- **Element nesting**: `model` > `person` / `softwareSystem` > `container` > `component`. Deployment uses `deploymentEnvironment` > `deploymentNode` > `infrastructureNode` / `containerInstance`
- **Relationships**: `a -> b "Description" "Technology"`, or `-> b "Description"` inside the source element (`this` is implied)
- **Identifiers**: declare with `id = person "Name"`. Without one, an identifier is derived from the name (`!identifiers flat|hierarchical` changes the scope)
- **Extras**: `description`, `technology`, `tags`, `url`, `properties`, `perspectives`, `instances`, `healthCheck`
- **Grouping**: `group "Name" { ... }` (elements at the same level only)
- **Views**: `systemLandscape` / `systemContext <system>` / `container <system>` / `component <container>` / `dynamic <*|system|container>` / `deployment <*|system> <environment>` / `filtered <baseKey> include|exclude <tags>` / `custom` / `image`
- **Inside a view**: `include` / `exclude` (identifiers, expressions, `*`), `autoLayout <tb|bt|lr|rl>`, `title`, `description`, `animation`, `default`
- **Styling**: `styles { element "<tag>" { ... } relationship "<tag>" { ... } light { } dark { } }`, `theme` / `themes`
- **Directives**: `!include`, `!docs`, `!adrs`, `!script`, `!identifiers`, `!impliedRelationships`, `!element(s)`, `!relationship(s)`, `!plugin`

## Mistakes that actually bite

- **Omitting view keys.** Auto-generated keys are not stable, so hand-made layout is lost. Always write `container system "cont" "Description"`
- **Adding a `views` block removes the default views.** Bring them back with `!script groovy { workspace.views.createDefaultViews() }` if you want them
- **Mixing levels inside a `group`** (people and containers together) is an error
- **Misreading `include *`**: in a system context it means the system in scope plus directly connected people and systems; in a container view, the system's containers plus directly connected people and systems
- **Confusing identifier modes.** The default is flat; without `!identifiers hierarchical` you cannot reference `system.container`
- **Duplicating relationships in both directions.** Prefer one relationship and a clear description
- **`infrastructureNode` must sit inside a `deploymentNode`.** Writing it directly under `deploymentEnvironment` fails validation
- **Not every element pair can be related.** `containerInstance -> containerInstance` is rejected; the allowed combinations are fixed by the DSL
- **Style tags are case sensitive.** Built-in tags: `Element`, `Person`, `Software System`, `Container`, `Component`, `Deployment Node`, `Infrastructure Node`, `Software System Instance`, `Container Instance`, `Relationship`
- **Styles and themes are only partly honoured** by the PlantUML / Mermaid exporters (shapes, icons, line colours). Use the playground, local, or server to judge looks

## Using it on a project

- Keep the model in the **project repository** (`docs/architecture/workspace.dsl`), never in this public skill repository
- Pair it with the design spec (`docs/superpowers/specs/`). `!adrs docs/decisions` attaches ADRs as-is
- Hosting details (EC2 and systemd, Cloud Run, start/stop from Slack, CI/CD) belong in a deployment view, so the diagram matches how the system is actually run
- Split the audience with `filtered` views when one diagram cannot serve everyone

## References

- `references/dsl-language.md` — condensed language reference (elements, views, styles, configuration, directives)
- `references/tooling.md` — commands (`validate`, `inspect`, `export`, `local`), export formats, inspection severities, a CI example, and when not to reach for Structurizr
- `references/cookbook.md` — recipes from the official cookbook (groups, deployment view, dynamic view, styles, workspace extension)
- Official docs: <https://docs.structurizr.com/dsl/language>, <https://docs.structurizr.com/dsl/cookbook>, <https://c4model.com>
- AI + MCP: <https://docs.structurizr.com/ai> — Structurizr argues models-as-code fits AI workflows, and ships an MCP server (see `references/tooling.md`)
