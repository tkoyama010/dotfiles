---
name: structurizr-dsl
description: Write, validate, and export C4 model architecture diagrams as code with Structurizr DSL (workspace.dsl). Use when asked to create or update architecture diagrams, document a system's context / containers / components / deployment, turn notes, whiteboards, or an existing repo into C4 diagrams, export diagrams to PlantUML / Mermaid / PNG / SVG / static HTML, or review an existing workspace.dsl.
---

# Structurizr DSL — C4 diagrams as code

Structurizr DSL is the reference implementation of the [C4 model](https://c4model.com): one `workspace.dsl` file holds a single model (people, software systems, containers, components, deployment nodes) and the views are projections of it. Diagrams are generated, never drawn by hand.

## When to use

- 構成を図で説明したい（システム構成、コンテナ構成、デプロイ構成、時系列）
- 既存のコードやインフラ（EC2、Cloud Run、Slack、CI/CD）から C4 の図を起こす
- 図を PR で更新し続けたい（PlantUML / Mermaid に書き出してレビューする）
- 設計の spec や ADR と対になる図が欲しい

**When not to use:** 画面遷移図、ER 図、シーケンスの細かい仕様（動的ビューで足りないなら別の道具を使う）。

## Workflow

1. **どのレベルを描くか決める**（いきなり全部描かない）
   - System Landscape → System Context → Container → Component。必要なレベルだけ
   - デプロイの話なら deployment view、時系列なら dynamic view
2. **モデルを書く**（`workspace.dsl`）。要素と関係だけを書き、図は `views` で選ぶ
3. **検証する**
   ```sh
   nix run nixpkgs#structurizr-cli -- validate -w workspace.dsl
   ```
4. **書き出す**（レビュー用。Markdown に貼れる形がよい）
   ```sh
   nix run nixpkgs#structurizr-cli -- export -w workspace.dsl -f mermaid -o diagrams
   nix run nixpkgs#structurizr-cli -- export -w workspace.dsl -f plantuml/c4plantuml -o diagrams
   ```
5. **git に入れる**。`workspace.dsl` が唯一の正。書き出した図は生成物として扱う
6. **CI で守る**（任意）: `validate` と `export` を CI で回すと、図が古くならない

## 最小の例

```dsl
workspace "Example" "説明" {

    model {
        user = person "利用者" "使う人"
        system = softwareSystem "対象システム" "何をするか" {
            web = container "Web アプリ" "画面" "React"
            api = container "API" "処理と保存" "FastAPI + SQLite"
        }

        user -> web "使う"
        web -> api "呼ぶ" "HTTPS/JSON"
    }

    views {
        systemContext system "ctx" "全体像" {
            include *
            autoLayout lr
        }
        container system "cont" "コンテナ" {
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

## 文法の要点

- **要素の入れ子**: `model` > `person` / `softwareSystem` > `container` > `component`。デプロイは `deploymentEnvironment` > `deploymentNode` > `infrastructureNode` / `containerInstance`
- **関係**: `a -> b "説明" "技術"`。要素の中で書くなら `-> b "説明"`（`this` が省略される）
- **識別子**: `id = person "名前"` で明示。省略すると名前から自動で作られる（`!identifiers flat|hierarchical` で変わる）
- **補足**: `description`、`technology`、`tags`、`url`、`properties`、`perspectives`、`instances`、`healthCheck`
- **まとめる**: `group "名前" { ... }`（同じレベルの要素だけ）
- **ビュー**: `systemLandscape` / `systemContext <system>` / `container <system>` / `component <container>` / `dynamic <*|system|container>` / `deployment <*|system> <environment>` / `filtered <baseKey> include|exclude <tags>` / `custom` / `image`
- **ビューの中**: `include` / `exclude`（識別子・式・`*`）、`autoLayout <tb|bt|lr|rl>`、`title`、`description`、`animation`、`default`
- **見た目**: `styles { element "<tag>" { ... } relationship "<tag>" { ... } light { } dark { } }`、`theme` / `themes`
- **ディレクティブ**: `!include`、`!docs`、`!adrs`、`!script`、`!identifiers`、`!impliedRelationships`、`!element(s)`、`!relationship(s)`、`!plugin`

## よくある間違い

- **view key を省略する** → 自動生成の key は安定せず、手で直したレイアウトが消える。`container system "cont" "説明"` のように必ず key を書く
- **`views` を 1 つでも書くと、既定のビューは作られない**（既定が欲しければ `!script groovy { workspace.views.createDefaultViews() }`）
- **`group` に違うレベルを混ぜる**（人とコンテナを同じ group に入れる等）→ エラー
- **`include *` の意味を取り違える**（システムコンテキストなら「対象システム + 直接つながる人とシステム」、コンテナなら「対象システムのコンテナ + 直接つながる人とシステム」）
- **識別子のモードを混同する**: 既定は flat。`!identifiers hierarchical` にしないと `system.container` の形で参照できない
- **関係を両方向に書く**: 1 本にして説明で表せないか先に考える
- **スタイルのタグは大文字小文字を区別する**。既定タグは `Element`、`Person`、`Software System`、`Container`、`Component`、`Deployment Node`、`Infrastructure Node`、`Software System Instance`、`Container Instance`、`Relationship`
- **styles / theme は PlantUML・Mermaid への書き出しで全部は効かない**（形・アイコン・線の色など）。見た目を作り込むなら playground / local / server で見る

## プロジェクトでの使い方

- 図は**プロジェクトのリポジトリ**に置く（`docs/architecture/workspace.dsl`）。この skill のリポジトリ（公開）には、プロジェクト固有の構成を書かない
- 設計の spec（`docs/superpowers/specs/` など）と対にする。`!adrs docs/decisions` で ADR をそのまま貼れる
- デプロイの話（EC2 と systemd、Cloud Run、Slack からの起動停止、CI/CD）は deployment view に書くと、図と運用が一致する
- 見せる相手で図を分ける（`filtered` ビュー）

## 参照

- `references/dsl-language.md` — 言語リファレンスの要約（要素、ビュー、スタイル、設定、ディレクティブ）
- `references/tooling.md` — コマンド（validate / export / local / inspect / push）と書き出し形式
- `references/cookbook.md` — 公式 cookbook のレシピ一覧と代表例
- 公式: <https://docs.structurizr.com/dsl/language>、<https://docs.structurizr.com/dsl/cookbook>、<https://c4model.com>
