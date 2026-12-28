<div align="center">

**简体中文** · [English](README.en.md)

<a href="https://github.com/chenxixianming/Starfolio/releases/latest">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/zh/hero-dark.webp">
  <source media="(prefers-color-scheme: light)" srcset="assets/screenshots/zh/hero-light.webp">
  <img src="assets/screenshots/zh/hero-light.webp" alt="星笺（Starfolio）：群星作笺，记下每一段提瓦特旅途。Windows 原神实时同步、内置 B 站攻略小窗与全局热键、Debian 局域网接收端。">
</picture>
</a>

**[⬇️ 下载正式版 (Releases)](https://github.com/chenxixianming/Starfolio/releases/latest)** · **[🧪 预览测试版 (`test-latest`)](https://github.com/chenxixianming/Starfolio/releases/tag/test-latest)** · **[📋 更新日志](CHANGELOG.md)** · **[💬 问题反馈](https://github.com/chenxixianming/Starfolio/issues)**

Windows 10/11（64 位）· Debian（`.deb` 局域网接收端）· 简体中文 / English · MIT 开源

</div>

---

## 核心模块与特性

### 一、实时自动同步与首页总览

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/zh/showcase-sync-home-dark.webp">
  <source media="(prefers-color-scheme: light)" srcset="assets/screenshots/zh/showcase-sync-home-light.webp">
  <img src="assets/screenshots/zh/showcase-sync-home-light.webp" alt="实时同步管线与首页总览：支持 1/5/15 秒刷新频率、四模式读取适配、资源与变化记录">
</picture>

- **可调实时节奏**：支持 `1 秒` / `5 秒` / `15 秒` 三档同步刷新间隔（历史变化仍按 15 秒汇总），提供 `自动 / pktmon / 兼容模式 / Npcap` 四种读取后端，登录多个游戏账号时自动识别切换。
- **首页重排与精简统计**：整合每日 / 每周 / 版本更新倒计时、今日与累计游戏时长、版本活动日历时间轴、原粹树脂与每日委托状态、深境螺旋 / 幻想真境剧诗 / 幽境危战进度；摩拉固定保留三位有效数字，数量卡片直接展示纠缠之缘与相遇之缘。
- **本地快照留存**：每个账号最近 `100` 份保留完整数据，更早快照自动精简保留时间、数量与摩拉/原石记录；引发变化的游戏消息保留 `30 天` 以便排查，逾期自动清理。

---

### 二、内置 B 站攻略播放器、置顶小窗与全局快捷键（Windows）

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/zh/showcase-guide-mini-dark.webp">
  <source media="(prefers-color-scheme: light)" srcset="assets/screenshots/zh/showcase-guide-mini-light.webp">
  <img src="assets/screenshots/zh/showcase-guide-mini-light.webp" alt="内置 B 站攻略播放器、690×400 置顶小窗与同步助手捕获的全局快捷键">
</picture>

- **内置原生体验**：在「攻略」页直接打开 B 站视频搜索与官方扫码/密码登录，隐藏弹幕发送栏；同一账号下按 BV 号合并最后观看的分 P 与进度，切换其他功能页时自动暂停、返回后自动续播。
- **置顶小窗（`690×400`）**：悬浮置顶于无边框游戏窗口上方，由 `50px` 极窄图标栏与缩放视图构成；所有标签页统一使用右下角半透明拖动与还原按钮，进入小窗自动收起分集栏。
- **游戏内单键遥控**：侧栏游戏连接状态为**绿色**、攻略视频已打开且**原神在前台**时，同步助手会拦截快捷键来控制视频。游戏以管理员权限运行时同样有效，切到其他窗口后按键恢复正常。可在「设置 → 视频快捷键」中改键或停用。

| 默认按键    | 动作        | 说明                        |
| :---------- | :---------- | :-------------------------- |
| `Caps Lock` | 暂停 / 继续 | 单键控制当前攻略播放状态    |
| `←`         | 快退 5 秒   | 快速回看解说或路线细节      |
| `→`         | 快进 15 秒  | 跳过过渡跑图片段            |
| `↓`         | 下一集      | 多分 P 攻略直接切换下一分集 |

---

### 三、祈愿分析、养成规划与配装

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/zh/showcase-wishes-planner-dark.webp">
  <source media="(prefers-color-scheme: light)" srcset="assets/screenshots/zh/showcase-wishes-planner-light.webp">
  <img src="assets/screenshots/zh/showcase-wishes-planner-light.webp" alt="祈愿分析预测与养成材料规划，含 UIGF v4.2 与小窗规划双列布局">
</picture>

- **祈愿记录与概率预测**支持按卡池查看保底、捕获明光与往期 UP（含集录祈愿五星），结合原石、结晶与星辉返还预测抽取概率。在游戏内打开祈愿历史或输入祈愿链接后，可增量或全量更新。支持导入导出 `UIGF v2 / v3 / v4.2`，也可从 Snap Hutao 和胡桃通行证导入记录。
- 开启 Windows 自动同步后，新祈愿会先显示为临时记录，读取官方历史后自动替换。UIGF 导出和设备互联只包含正式记录。分享图可隐藏昵称和 UID，支持复制到剪贴板或保存为 PNG。
- **养成规划**支持批量管理目标和导入导出 JSON。根据背包计算角色突破、武器与天赋所需材料，分拆经验书与摩拉消耗，列出合成、转换路径和可升级项目。保留盛材移涌及卡池首周秘境全天开放提示。小窗可切换为双列卡片，每行展示 5 件材料。
- **角色与配装**可查看好感度、祈愿记录和圣遗物词条加成，按优先级分配圣遗物、评估胚子和比较属性。配装仍为实验性功能，评分和推荐仅供参考。

---

### 四、任务与收集图鉴

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/zh/showcase-collection-dark.webp">
  <source media="(prefers-color-scheme: light)" srcset="assets/screenshots/zh/showcase-collection-light.webp">
  <img src="assets/screenshots/zh/showcase-collection-light.webp" alt="五维收集图鉴：成就、游逸旅闻、摆设套装、旋曜玉帛与料理">
</picture>

- **任务**可展开子任务、前置条件和关联成就，按角色名查找专属任务并对照等级、好感度要求。任务和成就笔记按账号保存。
- **成就**支持按版本筛选、按完成时间排序，状态计数随搜索实时更新。未完成的隐藏成就默认不显示，可手动开启。
- **游逸旅闻**：整合机制说明、印签总数与隐藏前置条件，支持按地区和角色过滤。
- **摆设与钓鱼兑换**可查看套装、单件摆设、图纸和配方。可筛选能领取原石的套装，复制摆设名称，核对缺失原料和各地钓鱼协会兑换时还缺的鱼。
- **旋曜玉帛 & 料理图鉴**：武器、料理、旋曜玉帛与往期卡池均支持即时搜索与一键清除筛选，料理页附带熟练度、特色料理及未解锁食谱获取途径。

---

### 五、Windows ↔ Debian 局域网设备互联与双更新通道

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/zh/showcase-link-release-dark.webp">
  <source media="(prefers-color-scheme: light)" srcset="assets/screenshots/zh/showcase-link-release-light.webp">
  <img src="assets/screenshots/zh/showcase-link-release-light.webp" alt="Windows 与 Debian 局域网设备互联及正式版/测试版双更新通道">
</picture>

#### 跨设备局域网互联流程

Windows 端负责采集并与游戏新版本同步资料包，Debian 端（`.deb`）作为独立客户端使用，**无需在 Debian 安装原神**：

1. 在 Windows 选定有快照的账号，打开「设置 → 设备互联」，选择刷新频率（`1` / `5` / `15` 秒，默认 15s）并核对局域网 IPv4 地址与端口（如 `192.168.1.100:24880`），点击「开启共享」（防火墙放行建议仅勾选“专用网络”）。
2. 私下将配对信息复制到 Debian 端首页或「设置 → 设备互联」点击「连接」（切勿在截图、日志或公开 Issue 中泄露配对信息）。
3. 传输基于带双向挑战验证的加密 TCP 长连接：首次连接与重连推送最新快照与祈愿记录；规划与待办由 Windows 单向同步，Debian 本机独立编辑的内容保留在本地、不回写 Windows。
4. 游戏发布新角色或材料后，只需更新并打开一次 Windows 端，新数据包会压缩发送给 Debian，重启 Debian 客户端即可使用（数据包仅含静态资料，不含可执行代码）。点击「关闭共享」立即撤销密钥。

#### 正式版与测试版双更新通道

- 在「关于」页支持切换「**正式版**」与「**测试版**（`test-latest` 预发布通道）」，支持线路测速与后台静默下载安装。
- 测试版通道使用 `-alphaN` / `-betaN` 后缀；当新的正式版版本号高于当前测试版时，测试版通道也会自动升级回正式版。

---

## 下载、安装与使用须知

从 0.8.8 或 0.8.9 alpha 升级时，星笺会自动升级数据库并保留原有记录。**如果需要保留回退旧版的能力**，请在升级前点击「设置 → 数据 → 打开文件夹」，完全退出星笺后复制整个目录。旧版无法直接打开升级后的数据库。

### 安装包选择

前往 [Releases 页面](https://github.com/chenxixianming/Starfolio/releases/latest) 展开底部 **Assets** 下载（请勿下载仓库首页绿色 **Code** 源码按钮；提前体验测试版可看 [`test-latest`](https://github.com/chenxixianming/Starfolio/releases/tag/test-latest)）：

| 对比项   | 安装版（推荐）                       | 便携版                                 |
| :------- | :----------------------------------- | :------------------------------------- |
| 下载文件 | `*_x64-setup.exe`                    | `*_x64-portable.zip`                   |
| 启动方式 | 运行安装程序，无需管理员权限         | 完整解压后运行其中的 `Starfolio.exe`   |
| 数据目录 | 当前用户 `AppData`（支持设置内迁移） | 程序同级目录中的 `app-data`            |
| 应用更新 | 支持应用内自动更新                   | 支持应用内自动更新（所在目录需可写）   |
| 卸载清理 | Windows「设置 → 应用」卸载           | 先在设置停用同步助手免确认，再删除目录 |

### 运行前提与无签名提示

- **系统环境**：Windows 10/11（64 位）与 **Microsoft Edge WebView2 Runtime 113+**（过旧会在启动时提示安装）；自动同步目前主要在国服 PC 客户端验证，暂不支持手机、云游戏与主机。
- **未签名提示**：因未配置商业代码签名证书，浏览器可能提示“不常见下载”（选择保留），运行时可能出现 SmartScreen 蓝窗（确认来源为本仓库 Releases 后点“更多信息 → 仍要运行”）。开启了“智能应用控制”强制模式的 Windows 11 无法直接运行未签名版本。
- **自动同步**读取游戏网络数据，无需登录米游社或 HoYoLAB。自动同步和管理员模式下的攻略快捷键使用单独的同步助手。启用免确认后会在 `Program Files` 保存助手副本并创建计划任务，可在「设置 → 自动同步」关闭并清理。祈愿链接按账号保存在本机 Windows 凭据管理器中，最长有效 24 小时，请勿分享。
- **游戏内操作仅限 Windows，需单独确认。** 定位、批量加解锁和换装会模拟鼠标及键盘输入，存在账号风险。使用时需手动以管理员身份运行星笺，开启自动同步，保持游戏窗口为 16:9 并关闭 HDR。按 Esc 或鼠标右键可中止。曾在 0.8.9 beta1 或 beta2 中使用这些操作的玩家，请在游戏中检查武器与圣遗物的锁和星标。
- **托盘与导入**：默认关闭窗口最小化到托盘保持同步（可在设置改为退出）；支持在「设置 → 数据」导入 [Teyvat.me Capture](https://github.com/tawan475/teyvat.me-capture) 的 Leyline `.json`、**Snap Hutao** 及 **胡桃通行证** 数据。

---

## 常见问题

<details>
<summary>如何保留登录卡住、委托领奖等问题的完整抓包？</summary>

1. 在启动游戏前，打开「设置 → 自动同步 → 保存完整抓包」，并开启自动同步。开关默认关闭，重启星笺后保留选择。已经登录时，请返回标题界面重新进入，之前的数据无法补录。
2. 复现问题并记下时间，关闭开关，点击「打开抓包目录」。每次录制保存在数据目录的 `recordings/<UTC 时间及随机后缀>/login.pcapng`。文件只包含自动同步实际收到的游戏数据，包含未识别的消息，无法恢复采集组件漏掉的数据。
3. 文件可能含账号、会话和网络信息。星笺不会上传或向配对设备同步这些文件。**不要附到公开 Issue**。抓包文件独立于快照和日志，总量到 2 GiB 时停止录制，不会自动删除。移走或删除不再需要的文件后，关闭再打开开关即可继续。

</details>

<details>
<summary>开启加速器后一直卡在“等待进入提瓦特”？</summary>

1. 切换加速器模式（如路由模式、进程模式或网卡/TUN 模式）并完全重启游戏。
2. 在「设置 → 自动同步 → 读取方式」改用 **Npcap** 并按引导安装官方驱动，随后返回游戏标题界面重新进入。
3. 也可先暂停加速器登录读取一次，或在「关于」页打开日志目录，附带最新日志与所用加速器信息到 [Issues](https://github.com/chenxixianming/Starfolio/issues) 反馈（日志不含 UID）。

</details>

<details>
<summary>数据备份、部分卡片无数据与安装包校验</summary>

- **备份与迁移**：在「设置 → 数据」打开目录，完全退出 Starfolio 后复制/替换该文件夹即可。
- **部分记录为空**：自动同步只解析游戏下发的数据。幽境危战记录需要在游戏中打开「战绩回顾」后才会同步。
- **校验文件哈希**：在文件目录运行 `Get-FileHash .\Starfolio*` 对照 Release 的 `sha256`，或使用 [GitHub CLI](https://cli.github.com) 运行 `gh attestation verify 文件名 --repo chenxixianming/Starfolio`。

</details>

---

## 从源码构建（开发者）

### Windows 桌面端

环境要求：Windows 10/11 x64、Rust stable（`1.100.0`+）、Node.js 24、`pnpm`、`cargo-deny` 与 `7-Zip`。

```sh
pnpm install --frozen-lockfile   # 安装依赖与 Git 钩子
cargo xtask gen-data             # 下载并生成前端数据表与界面字体（不纳入 Git）
cargo xtask pack                 # 构建 Windows 自动同步所需数据包
cargo xtask check                # 运行完整 CI 校验
pnpm --filter @starfolio/desktop tauri dev
```

安装包构建：`pnpm --filter @starfolio/desktop tauri build --bundles nsis` 或 `cargo xtask dist --no-sign`。

### Debian 接收端（`.deb`）

环境要求：带 WebKitGTK 4.1 的 Debian、Rust `1.100.0`、Node.js 24 与 `pnpm`。

```sh
sudo apt install build-essential pkg-config libssl-dev libwebkit2gtk-4.1-dev libayatana-appindicator3-dev librsvg2-dev libxdo-dev
pnpm install --frozen-lockfile
cargo xtask gen-data
cargo test --locked -p starfolio sharing::
pnpm --filter @starfolio/desktop typecheck
pnpm --filter @starfolio/desktop tauri build --bundles deb
```

### 发布流程（维护者）

- **签名配置**：运行 `pnpm --filter @starfolio/desktop exec tauri signer generate -w ~/.config/starfolio/updater.key`，公钥填入 `apps/desktop/src-tauri/tauri.conf.json` 的 `plugins.updater.pubkey`，私钥与密码写入仓库 Actions Secrets（`TAURI_SIGNING_PRIVATE_KEY`、`TAURI_SIGNING_PRIVATE_KEY_PASSWORD`）。
- **发版标签**：正式版推送 `vX.Y.Z`（或运行 `cargo xtask release X.Y.Z`）触发 `release.yml`；测试版推送 `vX.Y.Z-alphaN` / `vX.Y.Z-betaN` 触发 `release-test.yml` 发布到 `test-latest`。

---

## 致谢、许可证与声明

- **上游与开源生态致谢**：[Moongazer](https://github.com/Capybara-sea/moongazer)（本项目 fork 基础，遵循 MIT 协议）、[Teyvat.me Capture](https://github.com/tawan475/teyvat.me-capture)（Leyline 格式与自动同步解码）、[DimbreathBot/AnimeGameData](https://github.com/DimbreathBot/AnimeGameData) & [Snap.Metadata](https://github.com/wangdage12/Snap.Metadata)（静态游戏数据）、[Genshin Optimizer](https://github.com/frzyc/genshin-optimizer)（GOOD 格式校对）、[Snap Hutao](https://github.com/DGP-Studio/Snap.Hutao) / [Enka.Network](https://enka.network) / [Project Amber](https://gi.yatta.moe)（运行期图标及数据兼容参考）、[更纱黑体 Sarasa Gothic](https://github.com/be5invis/Sarasa-Gothic)（SIL OFL 1.1 字体）、B 站 UP 主栖霆杨的[「原神游逸旅闻」](https://www.bilibili.com/toy/genshin-travelers-tales)（经授权参考）、[Genshin Impact Wiki](https://genshin-impact.fandom.com/wiki/Genshin_Impact_Wiki)（食谱获取参考）。
- **许可证**：代码部分采用 [MIT](LICENSE) 许可证开源。**Starfolio（星笺）的自有 Logo、应用图标及本仓库重新设计的全套 README 视觉图均保留所有权利，不包含在 MIT 许可范围内**（涵盖 `assets/logo/`、`apps/desktop/src-tauri/icons/`、`assets/screenshots/` 与应用内品牌动效图形）。第三方组件与构建期资源许可详见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
- **免责声明**：星笺是非官方开源爱好者工具，与米哈游（miHoYo）及 COGNOSPHERE PTE. LTD.（HoYoverse）均无关联。《原神》及相关名称、数据与运行期加载的游戏图标版权归其各自权利人所有；本仓库源码及 README 配图不含任何游戏原始美术文件、字体或数据表。
