# トランプ麻雀（Mahjong_Trump）

トランプ52枚＋ジョーカー2枚で遊ぶ、麻雀×ポーカー風の4人対戦ゲームです（あなた＋CPU3人、全8局）。スマホのブラウザでそのまま遊べます。

**▶ プレイ: https://miyajima5110.github.io/Mahjong_Trump/**

- 手札は5枚。4枚配られ、1枚引いて1枚捨てる。
- 「面子＋雀頭」か「ストレート」でアガリ。役はポーカー風（フルハウス、ストレート、フラッシュ…）＋麻雀風（タンヤオ、チャンタ、ジュンチャン）。
- 全員10翻スタート、親は×1.5、ポン・チー・リーチ・ドラ（表・裏）あり。
- ジョーカー2枚（何にでもなる・ドラにはならない）、ファイブカード（10翻）、ダブルリーチ・一発・海底摸月・河底撈魚（各+1翻）、天和・地和（各+2翻）、フリテン3種。表示牌がジョーカーなら5枚全部がドラ（+5翻）。タンヤオは2〜10、チャンタはA・J・Q・K。

詳しいルールと役は [RULES.md](RULES.md) を見てください（ゲーム内の「役の説明」でも読めます）。

## 構成
- `index.html` / `style.css` / `src/main.js` … 画面（ビルド不要の静的サイト）
- `src/engine.js` … ルールエンジン（DOMに依存しない）
- `src/ai.js` … CPU AI（聴牌・待ち枚数・期待翻・ドラ・リーチ者への安全牌を見て打牌、鳴き・リーチ判断）
- `tests/engine.test.mjs` … 単体テスト＋CPU同士の8局シミュレーション
- `tools/smoke.mjs` … Playwright（Pixel 7）での画面テスト
- `tools/sim.mjs` … CPU同士の対局シミュレーション（`node tools/sim.mjs 200`）

## 開発
```sh
node --test tests/*.test.mjs          # 単体テスト
python3 -m http.server 8777           # ローカルで遊ぶ → http://127.0.0.1:8777/
npm i && npx playwright install chromium && npm run smoke   # 画面テスト
```

main ブランチに push すると GitHub Actions がテストを通したうえで GitHub Pages に公開します。
