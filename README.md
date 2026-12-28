# walica-dashboard.github.io

## Walica Dashboard

Walicaから出力したCSVファイルを読み込み、月ごとの支出を可視化する家計簿ダッシュボードです。

## 主な機能

  - 月ごとの支出を積み上げ棒グラフで表示

  - 大分類（固定費・変動費・特別費・不明）によるフィルタリング

  - 月ごとの支出内訳をドーナツグラフで表示

  - 大分類・小分類ごとの支出明細の表示

  - 設定画面から小分類を追加・削除

  - 小分類の色の自動割り当て

## 使い方

  - WalicaからCSVファイルをエクスポートする。

  - CSVファイルに「大分類」「小分類」の列を追加し、各支出を分類する。

  - 本サイトでCSVファイルを選択する。

  - グラフや支出明細を確認する。

  - 小分類は、画面右上の設定ボタンから追加・削除できます。未登録の分類は「不明／未分類」として集計されます。

## データの取り扱い

  - CSVファイルの読み込み・集計はブラウザ内で完結し、外部サーバーへの送信は行いません。

  - 分類設定はブラウザのlocalStorageに保存されます。

  - CSVデータ自体は永続的に保存されません。

## Third-party Libraries

- Papa Parse
  - License: MIT License
  - Copyright (c) 2015 Matthew Holt
  - https://github.com/mholt/PapaParse
  - See LICENSE-PapaParse.txt
