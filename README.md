# 草地网球 · Centre Court

[**在线打球**](https://nutllwhy.github.io/centre-court/) · [单局快打](https://nutllwhy.github.io/centre-court/?quick=1) · [下载离线 HTML](https://github.com/nutllwhy/centre-court/releases/download/v1.2.0/Centre-Court.html) · [查看源码](src/)

在黄昏的草地中央球场与 AI 单打。把对手调到底线一角，再用切削放一记网前小球。手机和电脑共用一个网址，无需注册。

![玩家在中央球场发出一记 179 km/h 的发球](docs/preview.jpg)

## 第一场怎么玩

用支持 WebGL 2 的浏览器打开球场。开球前，左上角有两个可选按钮。

- **接球热身**　AI 交替喂球。看脚下的圈，亮绿时轻点「抽击」或单击鼠标左键。接回 3 个界内球即完成，失误可以继续，热身不计比分。
- **单局快打**　点亮闪电按钮，一局定胜负。开球前再点一次，恢复默认的先赢三局。也可以直接打开[快打链接](https://nutllwhy.github.io/centre-court/?quick=1)。

先选「轻松」可以多留一点反应时间。对手会留意重复的回球路线，试着向两侧变线，或者趁对手还在底线时放短球。

### 手机与平板

<img src="screenshots/touch.jpg" width="235" alt="热身时脚下亮绿，轻点右下角抽击">

- **发球**　轻点「抛球」，球到最高点时再点同一个按钮。也可以按住滑动选角度，亮绿时松手发球。轮到 AI 发球时点「接发」。
- **跑位**　默认自动跑位，拖动左下角的摇杆可以随时接管，松手后恢复辅助。在暂停菜单里可以关闭自动跑位。
- **抽击**　亮绿时轻点回中路。想变线时，在亮绿前按住「抽击」蓄力，左右滑动选方向，上滑打深，下滑打浅，亮绿时松手。
- **切削**　亮绿时轻点「切削」放短球，或提前按住左右滑动选角度，亮绿时松手。
- **暂停**　点右上角的暂停键调整难度、声音和操作方式。旋转屏幕或切走页面会暂停进行中的击球，点继续后有短暂准备时间。

如果手机仍显示「空格」，点一下球场，或在暂停菜单的「操作方式」中选择「触屏」。也可以直接打开[触屏入口](https://nutllwhy.github.io/centre-court/?input=touch)。手动选择的操作方式保存在当前浏览器中，随时可切回「自动」。

### 电脑键鼠

| 操作 | 用法 |
| --- | --- |
| 空格 | 按一次抛球，最高点附近再按一次。时机分为 Perfect、Good、Miss。轮到 AI 发球时按一次开始 |
| A / D | 左右移动，发球前也可以沿底线调整位置 |
| W / S | 上网 / 后退 |
| 移动鼠标 | 瞄准落点，黄绿圈是目标，白圈是来球的预计落点 |
| 左键 | 亮绿时单击，或提前按住蓄力、亮绿时松开。力量条到白线时力度适中，拉满更容易出界 |
| 右键 | 切削放短，也可以在左键蓄力时改打切削 |
| R | 一分结束后慢放最后一拍，按空格或 Esc 返回球场 |
| H | 查看操作说明 |
| Esc / M | 暂停或继续 / 开关声音 |

一发失误可二发，接发须等球落地一次，随后可以上网截击。每局按 0、15、30、40 计分，40 平后须连赢两分，AD 表示占先。每局交换发球权。分间点「下一分」或按空格可以跳过等待。结算页可回看赛点。

![15 拍对打后的慢动作回放，玩家在网前截击](screenshots/volley.jpg)

## 邀请朋友

| [默认比赛](https://nutllwhy.github.io/centre-court/) | [单局快打](https://nutllwhy.github.io/centre-court/?quick=1) |
| --- | --- |
| <img src="screenshots/play.png" width="164" alt="扫码打开默认比赛"> | <img src="screenshots/quick.png" width="180" alt="扫码打开单局快打"> |

暂停或在结算页点「分享球场」，可展示二维码、保存图片或复制链接。在支持系统分享的浏览器里，也可点「系统分享」。

正式比赛打出至少 3 拍后，可分享本机最长回合。比如打开 [10 拍挑战](https://nutllwhy.github.io/centre-court/?rally=10)，和 AI 在一分内合计打出 10 拍即可达标，发球计入拍数。每个人在自己的浏览器里单独挑战，可以选择只分享球场。

浏览器只在本地保存操作偏好和最长回合。分享链接仅带有可选的目标拍数和单局模式，不上传比赛记录。刷新或重新加载会清空正在进行的比赛。

## 离线与本地开发

电脑上下载 [Centre-Court.html](https://github.com/nutllwhy/centre-court/releases/download/v1.2.0/Centre-Court.html) 后，双击即可离线游玩。球场、看台、草地纹理、运动员和动作由代码生成，音效由 Web Audio 合成，二维码在浏览器中生成。构建时将依赖一起打包进 [docs/index.html](docs/index.html)，运行时无需请求额外资源。预览图供链接分享使用。

开发需要 Node.js 20 或更高版本，浏览器测试需要本机安装 Google Chrome。

```sh
npm ci
npm run build
npm test
npm run test:browser
npm run test:touch
```

- `npm test` 检查两种赛制、热身、发球判定、过网、压线、出界、低球回击和 AI 变线。
- `npm run test:browser` 在断网环境打开本地 HTML，检查发球、回球、暂停、回放和外部资源请求。
- `npm run test:touch` 在 Chrome 模拟手机横竖屏，检查触屏回球、长按发球、热身、挑战分享、设置保存、操作切换和备用入口。测试分享时使用模拟的剪贴板和系统分享接口。
- GitHub Pages 从 `main` 分支的 `/docs` 发布。修改源码后运行构建并一同提交生成的 HTML。两组浏览器测试均可追加线上网址，例如 `npm run test:touch -- https://nutllwhy.github.io/centre-court/`。

单文件 HTML 中保留了 [Three.js 的 MIT 许可证](THREE-LICENSE.txt) 和 [QR Code Generator 的 MIT 许可证](QRCODE-LICENSE.txt)。
