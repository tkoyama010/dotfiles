# Structurizr — ツールとコマンド

出典: <https://docs.structurizr.com/commands>、<https://docs.structurizr.com/export>（2026-12 時点）。

## インストール

```sh
# nixpkgs の structurizr-cli（Java 版。validate / export に使う）
nix run nixpkgs#structurizr-cli -- validate -w workspace.dsl

# ローカルで図を見ながらレイアウトを直す（旧 Structurizr Lite 相当）
docker run -it --rm -p 8080:8080 -v "$PWD:/usr/local/structurizr" structurizr/lite
# → http://localhost:8080
```

注意: 旧 `structurizr-cli` は更新が止まり、統合ツール（playground / local / server / export / push / pull …）に移行した。`nixpkgs#structurizr-cli` は Java 版で、`validate` と `export` は今も動く。最新のコマンドは公式の [Commands](https://docs.structurizr.com/commands) を見る。

## コマンド

| コマンド                                                       | 内容                                                      |
| -------------------------------------------------------------- | --------------------------------------------------------- |
| `playground`                                                   | ブラウザで DSL を書いて図を見る                           |
| `local`                                                        | Structurizr local を起動（Lite 相当。レイアウトを直せる） |
| `server`                                                       | Structurizr server を起動（ライセンスが必要）             |
| `export`                                                       | PlantUML / Mermaid / 静的 HTML などに書き出す             |
| `push` / `pull`                                                | server とのやりとり                                       |
| `branches` / `create` / `delete` / `lock` / `unlock` / `merge` | server のワークスペース管理                               |
| `validate`                                                     | workspace の検証（構文と整合）                            |
| `inspect`                                                      | 検査（命名、説明の欠落、関係の向きなど）                  |
| `list`                                                         | workspace の中の要素を一覧                                |
| `version` / `help`                                             | —                                                         |

Java 版 CLI の例（`structurizr-cli` の引数は `-w` / `-f` / `-o`）:

```sh
structurizr-cli validate -w workspace.dsl
structurizr-cli inspect  -w workspace.dsl
structurizr-cli list     -w workspace.dsl
structurizr-cli export   -w workspace.dsl -f mermaid -o diagrams
```

## 書き出し形式（`export -format`）

| 形式                                   | 用途                                           |
| -------------------------------------- | ---------------------------------------------- |
| `plantuml`（= `plantuml/structurizr`） | 既定の PlantUML。C4-PlantUML のマクロを使う    |
| `plantuml/c4plantuml`                  | C4-PlantUML（コミュニティの標準マクロ）        |
| `mermaid`                              | Mermaid。GitHub / Markdown にそのまま貼れる    |
| `websequencediagrams`                  | 動的ビュー向け                                 |
| `static`                               | 静的 HTML サイト（1 ビュー 1 ファイル）        |
| `png` / `svg`                          | ブラウザ版レンダラで画像にする                 |
| `json`                                 | Structurizr の JSON 形式（他ツールに渡す）     |
| `theme`                                | workspace の styles から theme を作る          |
| 完全修飾クラス名                       | 自作のエクスポータ（`plugins/` に JAR を置く） |

- 出力先を省略すると workspace と同じディレクトリに出る
- PlantUML / Mermaid は **styles のすべてを再現しない**（形・アイコン・線の色など）。見た目まで確認するなら playground / local / server で見る
- `-output` でディレクトリを指定する。1 ビュー 1 ファイル

## inspect（モデルの検査）

```sh
structurizr-cli inspect -w workspace.dsl -severity error,warning
```

既定の重大度はすべて `error`。workspace か要素の `properties` で変えられる。

```dsl
workspace {
    properties {
        structurizr.inspection.* info
        structurizr.inspection.model.element.disconnected info
        structurizr.inspection.model.softwaresystem.documentation info
    }
}
```

- `structurizr.inspection.` + 検査の種類（例: `model.container.technology`）
- ワイルドカード可（`structurizr.inspection.model.*`）。関係は `model.relationship[component->component].technology` の形で型ごとに指定できる
- 上位の要素に書くと、その配下にまとめて効く

主な検査の種類: `workspace.scope`（コンテナビューが複数システムにまたがる）、`model.person.description`、`model.softwaresystem.description` / `.documentation` / `.decisions`、`model.container.description` / `.technology`、`model.component.description` / `.technology`、`model.deploymentnode.description` / `.technology` / `.empty`、`model.infrastructurenode.description` / `.technology`、`model.element.disconnected` / `.noview`、`model.relationship.description` / `.technology`、`views.empty` / `views.view.empty` / `.key` / `.layout`

CI では `-severity error,warning` で回し、意図的に残すものは `properties` で `info` にする、という使い方が実用的。

## CI に入れる例

```yaml
- run: nix run nixpkgs#structurizr-cli -- validate -w docs/architecture/workspace.dsl
- run: nix run nixpkgs#structurizr-cli -- export -w docs/architecture/workspace.dsl -f mermaid -o /tmp/diagrams
```

図を生成物として commit するなら、CI で `export` して差分が出ないことを確かめる（図が古くならない）。

## Structurizr を使わない選択肢

- **Mermaid の C4 構文**（`C4Context`）: 依存を増やさず 1 ファイルで済む。モデルとビューが分離されず、複数の図で同じ要素を共有できない
- **PlantUML の C4-PlantUML**: 図ごとにファイルを書く。同じ問題がある
- **D2 / Graphviz**: 汎用。C4 の記法は自分で作ることになる

モデルを 1 つ持って複数の図を出す、という要件があるなら Structurizr を選ぶ。1 枚で足りるなら Mermaid で十分。
