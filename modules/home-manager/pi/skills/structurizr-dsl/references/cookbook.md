# Structurizr DSL cookbook — レシピ

出典: <https://docs.structurizr.com/dsl/cookbook>（2026-12 時点）。

## レシピ一覧（公式）

Amazon Web Services / Bulk operations (elements) / Component view / Container view / Container view (multiple software systems) / Custom elements / Custom view / DSL and code / Deployment groups / Deployment view / Dynamic view / Dynamic view (parallel sequences) / Element styles / Filtered view / Groups / Image view / Implied relationships / Perspectives (static, dynamic) / Relationship styles / Scripts / Shared components / System context view / Themes / Workspace / Workspace extension

## group（境界でまとめる）

同じレベルの要素だけを group に入れられる（model では人とシステム、system では container、container では component）。境界は破線で描かれる。

```dsl
model {
    group "社内" {
        a = softwareSystem "A"
    }
    group "外部" {
        b = softwareSystem "B"
    }
    a -> b
}
```

- すべての group の見た目: `element "Group" { color #ff0000 }`
- 個別の group: `element "Group:社内" { color #ff0000 }`
- 入れ子にするときは区切り文字を決める:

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

## deployment view（どこで動くか）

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
    deployment * development {      // 環境の識別子（または名前）で指定する
        include *
        autoLayout lr
    }
}
```

- デプロイ環境は `model` の中に書く（`views` ではない）
- ソフトウェアシステムのインスタンスは `softwareSystemInstance`、コンテナは `containerInstance`
- `instances "1..N"` で台数を表せる。`infrastructureNode` は LB / FW / DNS など
- 環境ごとに `deploymentEnvironment` を作る（development / staging / production）

## dynamic view（時系列）

静的なモデルには「概要の関係」だけを書き、細かいやりとりは dynamic view に書く。関係のインスタンスに順番を付けて見せる。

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

- スコープは `*` / software system / container
- `1: a -> b "..."` の形で順番を明示できる
- 並行する流れは Dynamic view (parallel sequences) のレシピを参照

## そのほか、よく使うもの

- **要素のスタイル**: `element "Container" { shape RoundedBox background "#438dd5" color "#ffffff" }`。タグは大文字小文字を区別する。`Group`、`Group:<名前>`、`Element`、`Person`、`Software System`、`Container`、`Component`、`Deployment Node`、`Infrastructure Node`、`Container Instance`、`Software System Instance`、`Relationship` が既定
- **関係のスタイル**: `relationship "非同期" { style dashed color #999999 }`。タグを関係に付けて使う（`a -> b "送る" { tags "非同期" }`）
- **filtered view**: `filtered cont "include" "Element,Relationship" "cont-all" "全部"`。base ビューをタグで絞る。base ビューは一覧から消えるので、全部を見たいときは `Element,Relationship` を含む filtered view をもう 1 つ作る
- **workspace の拡張**: `workspace extends base.dsl { ... }`、`!element <id> { tags "..." }`、`!elements "element.type==Container" { ... }`
- **カスタム要素**: `element "用語" "metadata"` + `custom view`。C4 の外のもの（組織、規約など）を描く
- **AWS / Azure / GCP**: 公式のテーマを `themes` で読み、`element "Amazon EC2" { ... }` のようなタグを付けてアイコンを当てる（cookbook の Amazon Web Services を参照）
- **workspace を分割**: `!include` で要素ごとにファイルを分ける。大きくなったら `!identifiers hierarchical` を検討
- **コードから起こす**: `!script` や `!components`（Java 版）でコードから要素を拾う。手で維持するのが現実的な範囲を超えたら使う
