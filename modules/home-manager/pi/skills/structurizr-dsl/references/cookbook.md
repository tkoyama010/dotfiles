# Structurizr DSL cookbook — recipes

Source: <https://docs.structurizr.com/dsl/cookbook> (as of 2026-12).

## Recipe index (official)

Amazon Web Services / Bulk operations (elements) / Component view / Container view / Container view (multiple software systems) / Custom elements / Custom view / DSL and code / Deployment groups / Deployment view / Dynamic view / Dynamic view (parallel sequences) / Element styles / Filtered view / Groups / Image view / Implied relationships / Perspectives (static, dynamic) / Relationship styles / Scripts / Shared components / System context view / Themes / Workspace / Workspace extension

## group (draw a boundary)

Only elements at the same level can share a group (people and systems in the model, containers in a software system, components in a container). Groups render as dashed boundaries.

```dsl
model {
    group "Internal" {
        a = softwareSystem "A"
    }
    group "External" {
        b = softwareSystem "B"
    }
    a -> b
}
```

- All groups: `element "Group" { color #ff0000 }`
- One group: `element "Group:Internal" { color #ff0000 }`
- Nested groups need a separator:

```dsl
model {
    properties {
        "structurizr.groupSeparator" "/"
    }
    group "Company 1" {
        group "Department 1" { a = softwareSystem "A" }
    }
}
views {
    styles {
        element "Group:Company 1/Department 1" { color #ff0000 }
    }
}
```

## deployment view (where it runs)

```dsl
model {
    s = softwareSystem "Software System" {
        webapp = container "Web Application" "" "Spring Boot"
        database = container "Database" "" "Relational database schema"
    }
    webapp -> database "Reads from and writes to"

    development = deploymentEnvironment "Development" {
        deploymentNode "Developer Laptop" {
            containerInstance webapp
            deploymentNode "MySQL" {
                containerInstance database
            }
        }
    }
}
views {
    deployment * development {      // scope is the environment identifier (or name)
        include *
        autoLayout lr
    }
}
```

- Deployment environments live inside `model`, not `views`
- `softwareSystemInstance` for a system, `containerInstance` for a container
- `instances "1..N"` expresses counts; `infrastructureNode` is for load balancers, firewalls, DNS
- One `deploymentEnvironment` per environment (development / staging / production)

## dynamic view (a flow over time)

Keep the static model to summary-level relationships, and put the step-by-step interaction in a dynamic view. Dynamic views show ordered _instances_ of relationships.

```dsl
views {
    container onlineBookStore { include * ; autoLayout lr }

    dynamic onlineBookStore {
        title "Request past orders feature"
        customer -> webapp "Requests past orders from"
        webapp -> database "Queries for orders using"
        autoLayout lr
    }
}
```

- Scope is `*`, a software system, or a container
- `1: a -> b "..."` fixes the order explicitly
- For parallel flows, see the Dynamic view (parallel sequences) recipe

## Other things worth knowing

- **Element styles**: `element "Container" { shape RoundedBox background "#438dd5" color "#ffffff" }`. Tags are case sensitive. Built-ins: `Group`, `Group:<name>`, `Element`, `Person`, `Software System`, `Container`, `Component`, `Deployment Node`, `Infrastructure Node`, `Container Instance`, `Software System Instance`, `Relationship`
- **Relationship styles**: `relationship "Asynchronous" { style dashed color #999999 }`, driven by tags you add to relationships (`a -> b "Sends" { tags "Asynchronous" }`)
- **Filtered views**: `filtered cont "include" "Element,Relationship" "cont-all" "Everything"` filters a base view by tags. The base view disappears from the list once a filtered view exists, so add a second filtered view that includes `Element,Relationship` if you still want it
- **Workspace extension**: `workspace extends base.dsl { ... }`, `!element <id> { tags "..." }`, `!elements "element.type==Container" { ... }`
- **Custom elements**: `element "Concept" "metadata"` plus a `custom view` for things outside the C4 model (org units, conventions)
- **AWS / Azure / GCP**: load the official themes with `themes` and tag elements (for example `element "Amazon EC2" { ... }`) to pick up icons — see the Amazon Web Services recipe
- **Splitting a workspace**: `!include` per element group; consider `!identifiers hierarchical` once it grows
- **Deriving from code**: `!script` or `!components` (Java) can extract elements from a codebase when hand-maintaining the model stops being realistic
