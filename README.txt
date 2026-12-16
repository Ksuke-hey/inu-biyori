いと日和 初版
1. MacでZIPを展開。GitHubでリポジトリ ito を作り、index.html、manifest.json、sw.js、assets フォルダをアップロード。Settings > Pages > Deploy from a branch > main / root > Save。公開されたHTTPS URLを確認。
2. iPhone SafariでURLを開き、共有 > ホーム画面に追加。地点ボタンから現在地の許可または都市検索。初期地点は東京。
3. Scriptableをインストールし、＋で新規スクリプトを作成。widget.js の全文を貼り付け、BASEを実際のURL（末尾 /）に変更。名前を「いと日和」にして実行しプレビュー。
4. ホーム画面長押し > ウィジェット追加 > Scriptable > 中サイズ。追加したウィジェットを編集し、スクリプト「いと日和」を選択。固定地点の場合は Parameter に 東京,35.6812,139.7671 の形式で入力。空欄ならGPS（失敗時は東京）。
注意：GitHub Pagesの通常の無料公開サイトは誰でも閲覧できます。個人写真そのものは含めていませんが、犬のイラストは公開されます。地点設定は端末内保存、気象取得時は座標がOpen-Meteoに送信されます。Webとウィジェットの設定は別々です。更新頻度はiOS次第。雨雲は気象庁外部リンク。服装・傘・洗濯は独自の簡易判定。実機とAPI通信は未検証。
