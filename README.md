# 草地网球 · Centre Court

[**在线打球**](https://nutllwhy.github.io/centre-court/) · [下载单文件 HTML](https://github.com/nutllwhy/centre-court/releases/download/v1.1.0/Centre-Court.html) · [查看源码](src/)

在黄昏的草地中央球场，与 AI 打一场先赢三局的单打比赛。把对手调到底线一角，再用切削放一记网前小球。

![黄昏时分，从玩家底线望向中央球场](screenshots/court.jpg)

## 开打

用支持 WebGL 2 的浏览器打开[在线球场](https://nutllwhy.github.io/centre-court/)。手机和电脑共用同一个网址。电脑上也可以下载 HTML，双击离线游玩。

### 手机与平板

- **发球**　轻点右下角的「抛球」。球到最高点、指针进入绿色区时，再点同一个按钮。轮到对手发球时点「接发」。
- **跑位**　默认自动跑位，拖动左下角的摇杆可以随时接管。暂停菜单里可以关闭辅助。
- **抽击**　对手回球后按住「抽击」，左右滑动选方向，上滑打深，下滑打浅。脚下亮绿时松手。也可以在亮绿时直接轻点回中路。
- **切削**　轻点「切削」放短球，或按住左右滑动选角度，亮绿时松手。

如果仍显示「空格」，打开[触屏入口](https://nutllwhy.github.io/centre-court/?input=touch)，或点右上角暂停，选择「操作方式 → 触屏」。手动选择的操作方式保存在当前浏览器中，随时可以切回「自动」。

### 电脑键鼠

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

开发需要 Node.js 20 或更高版本。浏览器测试需要本机安装 Google Chrome。

```sh
npm ci
npm run build
npm test
npm run test:browser
npm run test:touch
```

- `npm test` 检查计分、发球判定、过网、压线、出界和底线低球的接球时机。
- `npm run test:browser` 在断网环境打开本地 HTML，用键鼠完成发球、回球、暂停和回放。
- `npm run test:touch` 用 Chrome 模拟手机横竖屏，检查触屏发球和回球、操作切换及备用入口。
- GitHub Pages 从 `main` 分支的 `/docs` 发布。修改源码后，运行构建并一同提交生成的 HTML。可用 `npm run test:browser -- https://nutllwhy.github.io/centre-court/` 检查线上版本。

Three.js 的 [MIT 许可证](THREE-LICENSE.txt) 同时保留在单文件 HTML 中。
