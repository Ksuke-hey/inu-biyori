いぬ日和 Ver.1.9 更新手順
1. ZIPを解凍。GitHubの inu-biyori/main ルートに index.html、sw.js、manifest.json、widget.js、widget-art-v19.json、assets フォルダをアップロードして Commit changes。
https://github.com/Ksuke-hey/inu-biyori/upload/main
assets 内の既存画像は削除しない。belly.jpg は新画像で上書き。その他17枚は新規。旧 widget-art-v17.json、widget-art.json は残す。
2. GitHub Pagesの反映後、アプリを閉じて再度開く。ホーム画面のアプリを削除しない（発見記録の消失防止）。
https://ksuke-hey.github.io/inu-biyori/
3. Scriptableの既存スクリプトを widget.js（または別配布のTXT）で全置換し、アプリ内で一度実行して全48画像のキャッシュを準備する。iOSの実更新時刻はOSが決める。

アルバム：天気9、時間22、季節5、行事12。特別枠なし。時間内に通常とレアを時系列で並べる。未発見のレアカードにもレア度のみ表示。発見記録キーと既存画像IDは維持。
抽選：行事最優先。早朝・夕方・夜・深夜は各5/3/2%（合計10%）、通常90%。日中は各1.5/0.75/0.25%（各レア度2種類、合計5%）、季節期間は季節30%・通常65%、それ以外は通常95%。時間の境界は従来通り。30分単位の共通抽選。ウィジェットでの表示はアルバムの発見記録に加算しない。
注意：GitHub Pagesおよび実機での動作は未確認。旧版のローカルファイルを基に更新。既存の気象機能・ナビ・設定・GPS・小型更新ボタンは維持。
