# Structurizr DSL — language reference (summary)

Source: <https://docs.structurizr.com/dsl/language> (as of 2026-12). `<...>` is required, `[...]` is optional.

## workspace

```
workspace [name] [description] { ... }
workspace extends <file|url> { ... }
```

Children: `name` / `description` / `properties` / `!identifiers` / `!docs` / `!adrs` / `model` / `views` / `configuration`.

An extended workspace can reuse every identifier from the base workspace. Using `extends`, `!include`, `!script`, `!plugin`, `!docs`, `!adrs`, or `theme` makes the DSL "not portable", so the source is not stored in the `structurizr.dsl` property (suppress that with `structurizr.dsl.source false`).

## model

Children: `!identifiers` / `archetypes` / `group` / `person` / `softwareSystem` / `deploymentEnvironment` / `element` / `->`.

### Elements

| Keyword          | Form                                                     | Default tags             | Children                                                                                                              |
| ---------------- | -------------------------------------------------------- | ------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| `person`         | `person <name> [description] [tags] { }`                 | Element, Person          | description, tags, url, properties, perspectives, `->`                                                                |
| `softwareSystem` | `softwareSystem <name> [description] [tags] { }`         | Element, Software System | `!docs`, `!adrs`, group, container, description, tags, url, properties, perspectives, `->`                            |
| `container`      | `container <name> [description] [technology] [tags] { }` | Element, Container       | `!docs`, `!adrs`, group, component, `!components`, description, technology, tags, url, properties, perspectives, `->` |
| `component`      | `component <name> [description] [technology] [tags] { }` | Element, Component       | `!docs`, `!adrs`, description, technology, tags, url, properties, perspectives, group, `->`                           |
| `element`        | `element <name> [metadata] [description] [tags] { }`     | Element                  | description, tags, url, properties, perspectives, `->` (things outside the C4 model; use with a custom view)          |

### Deployment

| Keyword                  | Form                                                                                               |
| ------------------------ | -------------------------------------------------------------------------------------------------- |
| `deploymentEnvironment`  | `deploymentEnvironment <name> { }` (children: group, deploymentGroup, deploymentNode, `->`, `-/>`) |
| `deploymentGroup`        | `deploymentGroup <name>` (limits relationship replication to the group)                            |
| `deploymentNode`         | `deploymentNode <name> [description] [technology] [tags] [instances] { }` (nestable)               |
| `infrastructureNode`     | `infrastructureNode <name> [description] [technology] [tags] { }` (load balancers, firewalls, DNS) |
| `softwareSystemInstance` | `softwareSystemInstance <identifier> [deploymentGroups] [tags] { }`                                |
| `containerInstance`      | `containerInstance <identifier> [deploymentGroups] [tags] { }`                                     |
| `instanceOf`             | alias for `softwareSystemInstance` / `containerInstance`                                           |
| `healthCheck`            | `healthCheck <name> <url> [interval seconds, default 60] [timeout ms, default 0]`                  |

`instances` takes a number or a range (`1..N`, `0..1`, `1..3`, `0.._`).

### Relationships

```
<identifier> -> <identifier> [description] [technology] [tags] { }
-> <identifier> [description] [technology] [tags]     // from the element in scope
--https-> <identifier> ...                            // relationship based on an archetype
```

`-/>` removes a relationship. Several relationships between the same pair clutter the diagrams, so first ask whether one relationship with a better description is enough.

### Adding to elements and relationships

`tag` / `tags` / `description` / `technology` / `instances` / `url` / `properties { name value }` / `perspectives { name description [value] }`.

`!element <identifier> { }`, `!elements <expression> { }`, `!relationship <identifier> { }`, and `!relationships <expression> { }` add things later in bulk (useful for workspace extension and bulk operations).

## views

`views { ... }`. Children: systemLandscape / systemContext / container / component / filtered / dynamic / deployment / custom / image / styles / theme / themes / terminology / properties.

| View             | Form                                             | Meaning of `include *`                                                                           |
| ---------------- | ------------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| System Landscape | `systemLandscape [key] [description] { }`        | All people and software systems                                                                  |
| System Context   | `systemContext <system> [key] [description] { }` | The system in scope plus directly connected people and systems (`*?` limits it to relationships) |
| Container        | `container <system> [key] [description] { }`     | The system's containers plus directly connected people and systems                               |
| Component        | `component <container> [key] [description] { }`  | The container's components plus directly connected elements                                      |
| Dynamic          | `dynamic <*                                      | system                                                                                           | container> [key] [description] { }`                                                 | Not used; list relationships inside (`<order>: a -> b "Description"`) |
| Deployment       | `deployment <*                                   | system> <environment> [key] [description] { }`                                                   | Deployment nodes, infrastructure nodes, and container instances in that environment |
| Filtered         | `filtered <baseKey> include                      | exclude <tags> [key] [description] { }`                                                          | Not used; filters a base view by tags                                               |
| Custom           | `custom [key] [title] [description] { }`         | Not used (custom `element`s only)                                                                |
| Image            | `image <*                                        | element> [key] { plantuml                                                                        | mermaid                                                                             | kroki                                                                 | image <file | url | viewKey> }` | Not used |

Inside a view: `include` / `exclude` (identifiers, expressions, `*`; relationships can use `exclude "a -> b"`), `autoLayout [tb|bt|lr|rl] [rankSep] [nodeSep]`, `title`, `description`, `animation { one line of elements per step }`, `default`, `properties`.

## styles

```
styles {
    light { element "<tag>" { ... } relationship "<tag>" { ... } }
    dark  { ... }
    element "<tag>" {
        shape Box|RoundedBox|Circle|Ellipse|Hexagon|Diamond|Cylinder|Bucket|Pipe|Person|Robot|Folder|WebBrowser|Window|Terminal|Shell|MobileDevicePortrait|MobileDeviceLandscape|Component
        icon <file|url>
        width <int>  height <int>
        background <#rrggbb|name>  color <#rrggbb|name>  stroke <#rrggbb|name>
        strokeWidth <1-10>  fontSize <int>  border solid|dashed|dotted  opacity <0-100>
        metadata <true|false>  description <true|false>
        properties { name value }
    }
    relationship "<tag>" {
        thickness <int>  color <#rrggbb|name>  style solid|dashed|dotted
        routing Direct|Orthogonal|Curved  jump <true|false>  fontSize <int>
        width <int>  position <0-100>  opacity <0-100>
    }
}
```

`theme <name|url|file>` / `themes <...>` and `terminology { person <term> ... }` let you rename the C4 vocabulary shown in the diagrams.

## configuration

```
configuration {
    scope <landscape|softwaresystem|none>
    visibility <private|public>
    users { <username> <read|write> }
    properties { name value }
}
```

## Directives

| Directive                          | Purpose                                                                      |
| ---------------------------------- | ---------------------------------------------------------------------------- |
| `!include <file                    | directory                                                                    | url>`                              | Pull in DSL fragments                 |
| `!identifiers <hierarchical        | flat>`                                                                       | Identifier scope (flat by default) |
| `!impliedRelationships <true       | false                                                                        | fqcn>`                             | How implied relationships are created |
| `!docs <path>`                     | Attach Markdown / AsciiDoc to a workspace, software system, or container     |
| `!adrs <path>`                     | Attach ADRs (point it at `docs/decisions` and they show up in the workspace) |
| `!script <groovy                   | kotlin                                                                       | ruby                               | javascript>`/`!script <file>`         | Manipulate the workspace with a script |
| `!plugin <fqcn>`                   | Run a Java plugin                                                            |
| `!element(s)` / `!relationship(s)` | Find existing elements or relationships and add to them                      |
