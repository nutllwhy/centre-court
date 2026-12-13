# 草地网球 · Centre Court

[**在线打球**](https://nutllwhy.github.io/centre-court/) · [下载单文件 HTML](https://github.com/nutllwhy/centre-court/releases/download/v1.0.0/Centre-Court.html) · [查看源码](src/)

在黄昏的草地中央球场，与 AI 打一场先赢三局的单打比赛。用鼠标把对手调到底线一角，再用右键放一记网前小球。

![黄昏时分，从玩家底线望向中央球场](screenshots/court.jpg)

## 开打

使用支持 WebGL 2 的桌面浏览器，配合键盘和鼠标。也可以下载上面的 HTML，保存后双击打开，离线即可玩。

按一次 **空格** 抛球，在球到达最高点时再按一次。发球后看白圈预判来球，提前移动到位并按住左键。脚边亮绿时松开，把球打向黄绿圈。

| 操作 | 用法 |
| --- | --- |
| 空格 | 发球时按两次，时机分为 Perfect、Good、Miss。轮到 AI 发球时按一次开始 |
| A / D | 左右移动，发球前也可以沿底线调整位置 |
| W / S | 上网 / 后退 |
| 移动鼠标 | 瞄准落点，黄绿圈是目标，白圈是来球的预计落点 |
| 左键 | 按住蓄力，松开抽击。力量条到白线时力度适中，拉满更容易出界 |
| 右键 | 切削放短，也可以在左键蓄力时改打切削 |
| R | 一分结束后慢放最后一拍，按空格或 Esc 返回球场 |
| H | 查看帮助，选择轻松、标准或挑战难度，开关长回合制胜球自动回放 |
| Esc / M | 暂停或继续 / 开关声音 |

一发失误可二发，接发球须等球落地一次，随后可以上网截击。每局按 0、15、30、40 计分，40 平后须连赢两分，AD 表示占先。每局交换发球权。

![15 拍对打后的慢动作回放，玩家在网前截击](screenshots/volley.jpg)

## 本地构建与测试

游戏用 Three.js 绘制球场和运动员，用 Web Audio 合成音效。球、球拍、看台、草地纹理和动作都由代码生成。构建时将游戏和 Three.js 打包到 [docs/index.html](docs/index.html)，游玩时无需下载其他资源。

开发需要 Node.js 20 或更高版本。最后一项浏览器测试还需要本机安装 Google Chrome。

```sh
npm ci
npm run build
npm test
npm run test:browser
```

- `npm test` 检查计分、发球判定、过网、压线、出界和底线低球的接球时机。
- `npm run test:browser` 在断网环境打开本地 HTML，用键鼠完成发球、回球、暂停和回放。
- GitHub Pages 从 `main` 分支的 `/docs` 发布。修改源码后，运行构建并一同提交生成的 HTML。可用 `npm run test:browser -- https://nutllwhy.github.io/centre-court/` 检查线上版本。

Three.js 的 [MIT 许可证](THREE-LICENSE.txt) 同时保留在单文件 HTML 中。
