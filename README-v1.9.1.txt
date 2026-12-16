いぬ日和 Ver.1.9.1 差分更新（Ver.1.9適用済みが前提）
1. ZIPを解凍し、index.html、manifest.json、sw.js、widget.js、assets内の3つのPNGをGitHubへアップロードしCommit changes。
https://github.com/Ksuke-hey/inu-biyori/upload/main
既存のJPGやwidget-art-v19.jsonは削除・変更しない。
2. GitHub Pages反映後、アプリを閉じて開き直す。アルバム記録キーは従来のまま。既存のホーム画面アイコンはiOSのキャッシュによりすぐ変わらない場合がある。記録消失を避けるため既存アプリはすぐ削除しないこと。
3. Scriptableの既存コードをwidget.jsまたはTXTで全置換し、1回実行。右下に緑色の更新ボタンを配置。旧Scriptableではアプリを開いて実行するURLにフォールバック。
4. アルバムは天気・時間・季節・行事の各分類で通常→レア度1→2→3。同じレア度内は従来順。48種類、抽選確率、記録キー、画像データは変更なし。
GitHub PagesとiPhone実機は未検証。
