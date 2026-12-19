# Structurizr DSL — language reference (summary)

出典: <https://docs.structurizr.com/dsl/language>（2026-12 時点）。`<...>` は必須、`[...]` は任意。

## workspace

```
workspace [name] [description] { ... }
workspace extends <file|url> { ... }
```

子: `name` / `description` / `properties` / `!identifiers` / `!docs` / `!adrs` / `model` / `views` / `configuration`。

`extends` した workspace では、元の識別子がそのまま使える。`extends` / `!include` / `!script` / `!plugin` / `!docs` / `!adrs` / `theme` などを使うと DSL は「portable でない」と見なされ、`structurizr.dsl` プロパティにソースが保存されない（`structurizr.dsl.source false` で抑止）。

## model

子: `!identifiers` / `archetypes` / `group` / `person` / `softwareSystem` / `deploymentEnvironment` / `element` / `->`。

### 要素

| キーワード       | 書き方                                                   | 既定タグ                 | 子                                                                                                                    |
| ---------------- | -------------------------------------------------------- | ------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| `person`         | `person <name> [description] [tags] { }`                 | Element, Person          | description, tags, url, properties, perspectives, `->`                                                                |
| `softwareSystem` | `softwareSystem <name> [description] [tags] { }`         | Element, Software System | `!docs`, `!adrs`, group, container, description, tags, url, properties, perspectives, `->`                            |
| `container`      | `container <name> [description] [technology] [tags] { }` | Element, Container       | `!docs`, `!adrs`, group, component, `!components`, description, technology, tags, url, properties, perspectives, `->` |
| `component`      | `component <name> [description] [technology] [tags] { }` | Element, Component       | `!docs`, `!adrs`, description, technology, tags, url, properties, perspectives, group, `->`                           |
| `element`        | `element <name> [metadata] [description] [tags] { }`     | Element                  | description, tags, url, properties, perspectives, `->`（C4 の外の要素。custom view で使う）                           |

### デプロイ

| キーワード               | 書き方                                                                                        |
| ------------------------ | --------------------------------------------------------------------------------------------- |
| `deploymentEnvironment`  | `deploymentEnvironment <name> { }`（子: group, deploymentGroup, deploymentNode, `->`, `-/>`） |
| `deploymentGroup`        | `deploymentGroup <name>`（関係の複製をその範囲に限る）                                        |
| `deploymentNode`         | `deploymentNode <name> [description] [technology] [tags] [instances] { }`（入れ子可）         |
| `infrastructureNode`     | `infrastructureNode <name> [description] [technology] [tags] { }`（LB、FW、DNS など）         |
| `softwareSystemInstance` | `softwareSystemInstance <identifier> [deploymentGroups] [tags] { }`                           |
| `containerInstance`      | `containerInstance <identifier> [deploymentGroups] [tags] { }`                                |
| `instanceOf`             | `softwareSystemInstance` / `containerInstance` の別名                                         |
| `healthCheck`            | `healthCheck <name> <url> [interval(秒,既定60)] [timeout(ms,既定0)]`                          |

`instances` は数か範囲（`1..N`、`0..1`、`1..3`、`0.._` など）。

### 関係

```
<identifier> -> <identifier> [description] [technology] [tags] { }
-> <identifier> [description] [technology] [tags]     // スコープ内の要素から
--https-> <identifier> ...                            // archetype を使った関係
```

`-/>` は関係の削除。同じ要素間に複数の関係を持たせると図が混むので、説明を分けられないか先に考える。

### 要素・関係への追記

`tag` / `tags` / `description` / `technology` / `instances` / `url` / `properties { name value }` / `perspectives { name description [value] }`。

`!element <identifier> { }`、`!elements <expression> { }`、`!relationship <identifier> { }`、`!relationships <expression> { }` で後からまとめて付与できる（workspace 拡張や一括操作に使う）。

## views

`views { ... }`。子: systemLandscape / systemContext / container / component / filtered / dynamic / deployment / custom / image / styles / theme / themes / terminology / properties。

| ビュー           | 書き方                                           | `include *` の意味                                               |
| ---------------- | ------------------------------------------------ | ---------------------------------------------------------------- |
| System Landscape | `systemLandscape [key] [description] { }`        | すべての人とソフトウェアシステム                                 |
| System Context   | `systemContext <system> [key] [description] { }` | 対象システム + 直接つながる人とシステム（`*?` で関係だけに限定） |
| Container        | `container <system> [key] [description] { }`     | 対象システムのコンテナ + 直接つながる人とシステム                |
| Component        | `component <container> [key] [description] { }`  | 対象コンテナのコンポーネント + 直接つながる要素                  |
| Dynamic          | `dynamic <*                                      | system                                                           | container> [key] [description] { }`                          | 使わない。中に関係を書く（`<order>: a -> b "説明"`） |
| Deployment       | `deployment <*                                   | system> <environment> [key] [description] { }`                   | 環境内のデプロイノード・インフラノード・コンテナインスタンス |
| Filtered         | `filtered <baseKey> include                      | exclude <tags> [key] [description] { }`                          | 使わない。base ビューにタグで絞る                            |
| Custom           | `custom [key] [title] [description] { }`         | 使わない（`element` だけ）                                       |
| Image            | `image <*                                        | element> [key] { plantuml                                        | mermaid                                                      | kroki                                                | image <file | url | viewKey> }` | 使わない |

ビューの中: `include` / `exclude`（識別子・式・`*`、関係は `exclude "a -> b"` の形も可）、`autoLayout [tb|bt|lr|rl] [rankSep] [nodeSep]`、`title`、`description`、`animation { <要素...> を 1 行ずつ }`、`default`、`properties`。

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

`theme <name|url|file>` / `themes <...>`、`terminology { person <term> ... }` で用語を差し替えられる（日本語の図にしたいときに使う）。

## configuration

```
configuration {
    scope <landscape|softwaresystem|none>
    visibility <private|public>
    users { <username> <read|write> }
    properties { name value }
}
```

## ディレクティブ

| ディレクティブ                     | 用途                                                       |
| ---------------------------------- | ---------------------------------------------------------- |
| `!include <file                    | directory                                                  | url>`                         | DSL の断片を取り込む          |
| `!identifiers <hierarchical        | flat>`                                                     | 識別子のスコープ（既定 flat） |
| `!impliedRelationships <true       | false                                                      | fqcn>`                        | 暗黙の関係の作り方            |
| `!docs <path>`                     | Markdown / AsciiDoc を workspace・system・container に貼る |
| `!adrs <path>`                     | ADR を貼る（`docs/decisions` などをそのまま使える）        |
| `!script <groovy                   | kotlin                                                     | ruby                          | javascript>`/`!script <file>` | JVM 上のスクリプトで workspace を操作 |
| `!plugin <fqcn>`                   | Java プラグイン                                            |
| `!element(s)` / `!relationship(s)` | 既存の要素・関係を探して追記                               |
