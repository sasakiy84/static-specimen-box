# Static Specimen Box

複数の静的 Web ツールをアプリごとに独立開発し、ひとつの Cloudflare Worker でまとめて公開するリポジトリです。公開サイトのトップページは `site/index.html` にあります。

## 収録アプリ一覧

| アプリ | ディレクトリ | 概要 |
| --- | --- | --- |
| 日本語 WordNet | `src/wordnet` | 日本語 WordNet 2.1 をブラウザ上で検索・閲覧できる辞書アプリ |
| 動画圧縮ツール | `src/video-compressor` | ブラウザ内の Web Worker で動画を圧縮・トリミングするツール |
| 一期一会 | `src/ichigo-ichie` | Hugging Face の公開 API から人物データを抽出するツール |
| img2pdf | `src/img2pdf` | 複数画像を並べ替えてブラウザ内で PDF 化するツール |
| 画像圧縮ツール | `src/image-compressor` | JPEG・PNG・WebP・AVIF の圧縮とリサイズ、全画面比較を行うツール |
| PDF黒塗り | `src/pdf-redactor` | 選択範囲に重なる文字を PDF 内部から削除して黒塗りするツール |
| PDFをテキストデータ化するサイト | `src/pdf-to-book` | ブラウザ内の NDLOCR-Lite で PDF を読み取り、Markdown や EPUB へ変換するツール |
| turris-altissima | `src/turris-altissima` | Google Drive 上の文献 CSV・Bib・Markdown ノートを管理するライブラリ |

## 各アプリの詳細と開発コマンド

基本の開発手順は各アプリのディレクトリで `npm ci` と `npm run dev` を実行し、配布物の作成には `npm run build` を使います（`ichigo-ichie` のみ依存パッケージがなく `npm run build` のみです）。

### 日本語 WordNet（`src/wordnet`）

Node.js 22.12 以降が必要です。`npm run preview` でビルド後の表示を確認できます。

```sh
cd src/wordnet
npm ci
npm run dev
npm run build
```

初回検索時に見出し語・読み・別表記・品詞の索引を読み込み、定義・例文・語義詳細・原文 XML は操作に応じて取得します。辞書データは [日本語 WordNet 2.1](https://github.com/bond-lab/wnja/releases/tag/v2.1) を使用しており、[ライセンス](src/wordnet/data/LICENSE.txt) は配布物とアプリ内の About 画面にも同梱しています。

### 動画圧縮ツール（`src/video-compressor`）

```sh
cd src/video-compressor
npm ci
npm run dev
npm run build
```

動画の圧縮とトリミングはブラウザ内の Web Worker で実行します。選択できる保存形式とコーデックはブラウザや端末に依存します。`npm run build` で型検査と `dist/` 生成を行います。利用ライブラリのライセンスと出典は [THIRD-PARTY-NOTICES.txt](src/video-compressor/public/THIRD-PARTY-NOTICES.txt) に記載しています。

### 一期一会（`src/ichigo-ichie`）

```sh
cd src/ichigo-ichie
npm run build
```

`index.html`、`app.js`、`style.css` を `dist/` へコピーします。人物データの抽出には、ブラウザから Hugging Face の公開 API（[NVIDIA Nemotron Personas](https://huggingface.co/collections/nvidia/nemotron-personas)）を呼び出します。

### img2pdf（`src/img2pdf`）

```sh
cd src/img2pdf
npm ci
npm run dev
npm run build
```

画像の読み込み、並べ替え、PDF 変換まですべてブラウザ内で処理します。

### 画像圧縮ツール（`src/image-compressor`）

```sh
cd src/image-compressor
npm ci
npm run dev
npm run build
```

JPEG・PNG・WebP・AVIF をブラウザ内で圧縮します。形式に応じた圧縮方式の選択、縮小率または長辺上限の指定、圧縮後サイズの確認、元画像と圧縮後画像の全画面プレビューに対応します。

### PDF黒塗り（`src/pdf-redactor`）

```sh
cd src/pdf-redactor
npm ci
npm run dev
npm run build
npx playwright install chromium
npm test
```

ページ上で黒塗り範囲を選ぶと、重なる文字を PDF 内部から削除して書き出します。処理はブラウザ内で完結し、範囲外の文字は出力後も検索・コピーできます。フォーム、注釈、添付ファイル、文書メタデータは出力から取り除きます。画像を含む選択ページや一部フォント・描画方式の PDF ではエラーを表示します。

PyMuPDF、Pillow、Tesseract の英語データがある環境では、ブラウザテストが出力した `input.pdf` を `tests/audit_export.py` に渡し、独立した文字抽出・描画・OCR で再検証できます。

### PDFをテキストデータ化するサイト（`src/pdf-to-book`）

```sh
cd src/pdf-to-book
npm ci
npm run dev
npm run build
npm test
```

選んだ PDF を端末内の NDLOCR-Lite v2.0.0 で読み取り、Markdown（`.md`）、画像付き Markdown（`.zip`）、EPUB のいずれかでダウンロードできます。表は Markdown でセル復元、EPUB で画像収録を行います（構造を判定できない表は、Markdown では読み取り文字、画像付き Markdown では表画像を保存します）。

- PDF に埋め込まれた文字を優先する: 有効にすると使える埋め込み文字を優先し、残りを OCR で補います。
- ルビを出力する: 初期状態はオフです。有効にすると Markdown では全角括弧、EPUB ではルビとして出力します。
- 実行バックエンド: 利用可能な環境では WebGPU を使い、非対応環境では WebAssembly（最大 4 スレッド）へ自動で切り替えます。

NDL 公式モデル（基本約 157 MB、表構造用約 28 MB）の分割ファイルは `src/pdf-to-book/models/` に収録しており、サイト自身から配信します。ブラウザが結合して SHA-256 を検証したうえでキャッシュします。

### turris-altissima（`src/turris-altissima`）

```sh
cd src/turris-altissima
npm ci
npm run dev
npm run build
npm test
```

Google Drive 上の 26 列 CSV と連携する文献ライブラリです。キーワードやタグ式での検索、画面内 Bib Formatter による新規 Bib 作成、Drive 上の Bib・Markdown ノート編集、PDF などの原文登録に対応します。保存後は一覧と CSV を自動更新します（更新に失敗した場合や Drive 側で直接編集した場合は「一覧・CSV を更新」を押してください）。

- 接続と運用: `https://static-specimen-box.sasakiy84.net` から、OAuth のテストユーザーに登録した Google アカウントで接続します。直下に `Bibs/`、`Originals/`、`Notes/`、`Scripts/` があるルートフォルダを選びます（新規 CSV は `Scripts/_entries.csv` に作成し、既存 CSV は同じファイル ID で更新します）。採番と編集の競合を防ぐため、1 つのルートを 1 人ずつ操作する前提です。
- サンプルモード: 「サンプルを見る」から一時データで編集・登録を試せます。文献追加の変換例は `/turris-altissima/new/?sample=1`、LLM 用プロンプトは `/turris-altissima/prompt/` にあります。
- テストと出典: `npm test` は Node.js と Bun の両方を使います。Bib 変換と PDF メタデータ処理は [Bib Formatter](https://github.com/sasakiy84/bib-formatter/tree/954072af0237d122dfcc44e929626c20d6943038) のソースを統合しています。参考文献・ライブラリの出典は [THIRD_PARTY.md](src/turris-altissima/public/THIRD_PARTY.md) を参照してください。

Google Drive 接続の自動更新を有効にする場合は、次の設定を行います。

1. Google OAuth ウェブクライアントの承認済みリダイレクト URI に `https://static-specimen-box.sasakiy84.net/turris-altissima/auth/callback` を登録します。
2. 同じクライアントのシークレットを Cloudflare Worker `static-specimen-box` の Secret `BIBLIOGRAPHY_GOOGLE_CLIENT_SECRET` に設定します。

設定後に一度接続を許可すると、Worker が Durable Object へ更新トークンを保存してアクセストークンを自動更新します。接続期限は最長 90 日ですが、Google OAuth の公開ステータスが「テスト」の場合は更新トークンが 7 日で期限切れになります。Secret 未設定の環境では短期接続で動作します。

## アプリの追加と公開

1. `src/<アプリ名>/` を作成し、独立した `package.json` を配置します。
2. 変更したアプリで `npm run build` を実行し、ソースと `dist/` を一緒にコミットします。新規アプリの場合は `site/index.html` にリンクを追加します。
3. `main` ブランチへ push すると、GitHub Actions が `site/` と各アプリの `dist/` を `_site/`（各アプリは `_site/<アプリ名>/`）へ集約し、Wrangler で Cloudflare Worker `static-specimen-box` へデプロイします。

リポジトリの GitHub Actions Secrets には次の 2 件を登録します。

| 名前 | 内容 |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | 対象 Worker をデプロイできる API トークン |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare のアカウント ID |

独自ドメインは Cloudflare ダッシュボードの `static-specimen-box` から Settings → Domains & Routes → Add → Custom domain で登録します。
