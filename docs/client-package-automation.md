# 客户端打包自动化技术方案

> 适用项目：tankWar（Cocos Creator 3.8.8，微信小游戏，游戏 ID 20001）。
> 当前状态：执行器、模板目录和 OSS 路径问题均已修复。当前本地产物为版本 `0.0.3`（已应用自定义 openDataContext），远程资源已按正确目录上传到 `https://qiudaoyu-miniapp.oss-cn-hangzhou.aliyuncs.com/game20001/v0.0.3/remote/` 并通过 108/108 公网校验。同一版本可以重复打包上传，OSS 同名文件会直接覆盖。

## 1. 结论

三个阶段可以串成一条命令依次执行：

```text
读取配置并校验环境
  → 阶段 1：Cocos Creator 命令行构建微信小游戏
  → 阶段 2：把构建产物 remote/ 递归上传到阿里云 OSS
  → 校验 remote 内全部公网 URL 可读
  → 阶段 3：上传微信小游戏代码（成为微信后台的开发版本）
```

- 本地配置入口：[tools/packaging/packaging.config.jsonc](../tools/packaging/packaging.config.jsonc)。该文件含 OSS AccessKey，已被 `.gitignore` 忽略；仓库共享模板为 [packaging.config.example.jsonc](../tools/packaging/packaging.config.example.jsonc)，不含密钥。
- Cocos 构建参数统一来自 [buildConfig_wechatgame.json](../tools/packaging/buildConfig/buildConfig_wechatgame.json)（本地文件，已被 Git 忽略；真实 AppID 只保存在该本地模板中）。自动化读取该模板，按版本号计算远程 OSS 地址并只替换运行副本的 `server`，不直接改写模板文件，也不在自动化配置中重复填写平台、场景、构建路径、AppID 等构建参数。
- 阶段 3 推荐使用官方 `miniprogram-ci`：它就是微信开发者工具中抽离出的编译、上传模块，可在不打开开发者工具的情况下上传，适合无人值守流水线。配置同时保留了微信开发者工具 CLI 的参数，只需把 `wechat.uploader` 改为 `devtools-cli`。
- 上传微信成功只代表生成一个“开发版本”；提交审核、设为体验版、发布正式版不在本次三阶段范围内。
- 必须先成功上传并验证远程资源，再上传微信包。否则新包会引用尚未就绪的资源地址。

## 2. 当前仓库核对结果

| 项目 | 现状 | 对自动化的影响 |
| --- | --- | --- |
| 引擎 | Cocos Creator 3.8.8，本机路径 `C:\ProgramData\cocos\editors\Creator\3.8.8\CocosCreator.exe` | 命令行可执行文件已存在，路径已写入配置 |
| Cocos 构建模板 | `tools/packaging/buildConfig/buildConfig_wechatgame.json`（本地文件，已被 Git 忽略）：方向 `landscapeRight`，`buildPath` 为 `project://build`，`outputName` 为 `wechatgame-001`，当前 `server` 为旧版本 `.../game20001/v0.0.1` | 所有 Cocos 构建参数以模板为准；真实 AppID 只保存在本地模板中，文档和测试不记录 |
| 远程 Bundle | 当前构建的 `src/settings.*.json` 指向 OSS，`remoteBundles` 含 `resources`、`fgui`、`protocol`、`sound` | 构建后必须生成 `remote/resources` 等目录 |
| 旧资源布局 | OSS 上 `v0.0.1` 的对象位于 `game20001/v0.0.1/remote/<bundle>/...`，对应的 `server` 为 `.../game20001/v0.0.1` | 已确认 Cocos 运行时会自动追加 `remote/`；自动化上传目录也必须带 `remote/` |
| 当前 `build/wechatgame-001` | `0.0.3` 产物：`server` 为 `.../game20001/v0.0.3/`，108 个远程文件（约 4.46 MB）；`openDataContext/index.js` 已为项目自定义好友邀请版本 | 与当前 OSS 正确目录 `game20001/v0.0.3/remote/` 匹配；`0.0.2` 的旧构建已由 `0.0.3` 取代 |
| 本机微信开发者工具 | 已安装，CLI 位于 `C:\Program Files (x86)\Tencent\微信web开发者工具\cli.bat` | 仅在选用 `devtools-cli` 时需要 |
| 忽略规则 | `build/`、`tools/package-private-keys/`、`tools/packaging/packaging.config.jsonc`、`tools/packaging/buildConfig/buildConfig_wechatgame.json` 已被 `.gitignore` 忽略 | 构建产物、包含 AppID/密钥信息的本地配置和微信上传私钥不应提交 |

## 3. 需要你提供或确认的参数

### 3.1 必须提供或确认

| 配置项 | 说明 | 当前值 / 状态 |
| --- | --- | --- |
| `release.version` | 本次打包版本号，不带 `v`，同时用于 OSS 目录和微信上传版本 | 版本号可重复使用；本地配置当前为 `0.0.3`，也可改成其他版本 |
| 模板中的 AppID | 位于 `buildConfigTemplate` 的 `packages.wechatgame.appid`，Cocos 构建和微信上传共用 | 从本地模板读取，文档不记录真实 AppID；如需修改直接改模板 |
| `wechat.uploader` | 上传方式：`miniprogram-ci` 或 `devtools-cli` | 默认推荐 `miniprogram-ci` |
| `oss.region`、`oss.bucket` | OSS 地域和 Bucket | 推断为 `oss-cn-hangzhou`、`qiudaoyu-miniapp`，请确认 |
| `oss.publicBaseUrl` | 游戏访问远程资源使用的 HTTPS 根地址 | 已填入现有 OSS 直连域名；换 CDN 时替换为 CDN 域名 |
| `oss.objectPrefix` | 版本根目录，也是 Cocos `server` 的路径部分；实际上传前缀会自动追加 `remote/` | `game20001/v{{version}}/`；实际上传目录为 `game20001/v{{version}}/remote/` |
| OSS 访问凭证 | 写入本地配置的 `oss.credentials.accessKeyId` 和 `oss.credentials.accessKeySecret`；如用 STS，再增加 `securityToken` | 已按你提供的 AccessKey/Secret 写入本地配置；该文件不进 Git，不要把值复制到共享模板或文档 |
| 微信代码上传密钥 | 仅 `miniprogram-ci` 需要。由小游戏管理员在微信公众平台下载；IP 白名单如开启，需把构建机公网出口 IP 加入 | 放在 `tools/package-private-keys/` 下，由本地配置的 `wechat.privateKeyPath` 指向；文档不记录真实文件名 |
| 开发者工具登录与服务端口 | 仅 `devtools-cli` 需要：本机已登录、在“设置 → 安全设置”开启服务端口 | 不需要代码上传密钥；可在本机手动完成一次登录 |
| 合法域名 | 在微信公众平台把远程资源域名加入小游戏的 `downloadFile` 合法域名 | 使用 OSS 直连域名时加入 `https://qiudaoyu-miniapp.oss-cn-hangzhou.aliyuncs.com`；换 CDN 后加入 CDN 域名 |
| 公网可读权限 | OSS 上的远程资源必须可被玩家匿名读取 | 通过 Bucket 或前缀级策略授予匿名 `GetObject`；地址校验阶段会用 HTTP HEAD 检查 |

### 3.2 已有默认值，通常不用改

- `cocos.buildConfigTemplate`：Cocos 构建模板路径。平台、输出目录、场景、md5Cache、AppID、微信小游戏选项等全部来自该模板，自动化配置中不再重复定义。日常调整构建参数直接修改模板。
- `cocos.executable`、`cocos.version`：本机引擎路径与版本校验值。迁移到另一台构建机时检查这两个值。
- `cocos.expectedRemoteBundles`：当前四个远程 Bundle。以后新增或取消远程 Bundle 时同步修改。
- `release.description`：微信版本备注，`{{version}}` 会替换成版本号。
- `oss.upload`：并发数、分片阈值、分片大小和 `Cache-Control`。
- `wechat.robot`、`wechat.threads`：`miniprogram-ci` 机器人编号（1~30）和本地编译线程数。
- `wechat.compileSettings`：默认 `null`，不覆盖项目编译配置；需要额外调整时按 `miniprogram-ci` 的 `setting` 字段填写。
- `wechat.devtoolsCli.port`：默认 `null` 使用工具默认端口。

### 3.3 OSS 凭证与本地配置安全

1. 本地 `packaging.config.jsonc` 直接保存 OSS AccessKey/Secret，并已被 `.gitignore` 忽略。不要执行 `git add -f`，不要把该文件提交、发到公开仓库或复制到共享盘。
2. 确认该 AccessKey 属于专用的打包 RAM 用户，并且只授予目标前缀的上传权限。最小策略可参考：

```json
{
    "Version": "1",
    "Statement": [
        {
            "Effect": "Allow",
            "Action": "oss:PutObject",
            "Resource": "acs:oss:*:*:qiudaoyu-miniapp/game20001/*"
        }
    ]
}
```

    `oss:PutObject` 已覆盖简单上传和分片上传。校验阶段是匿名 HTTP HEAD，不需要给打包账号 `GetObject`；以后增加列举、清理旧版本功能时再单独授权。
3. 共享配置结构时使用 `tools/packaging/packaging.config.example.jsonc`，复制为 `tools/packaging/packaging.config.jsonc` 后再填凭证。仓库里的模板、文档、日志和报错信息都不应出现真实密钥。
4. 如以后要交给 CI 或多人使用，建议改用 STS 临时凭证或 CI Secret，并定期轮换 AccessKey；一旦怀疑泄露，应立即在阿里云禁用并重建。
5. 真实 AppID、微信密钥文件名和私钥内容不要写入测试、文档、提交信息或截图；测试统一使用假值（如 `wx0000000000000000`），这些信息只保存在本地被忽略的配置和模板中。

### 3.4 运行方式

执行器使用 Node.js 编写，需要 Node.js 20 或更高版本（本机为 24.19.0）。在仓库根目录执行：

最简入口是根目录的 `pack.bat`：双击后按提示输入版本号，完整流程在上传前会再次要求输入 `Y` 确认；也可以在终端直接带参数执行：

```powershell
.\pack.bat                 # 交互输入版本号，执行完整流程
.\pack.bat 0.0.3           # 指定版本，执行完整流程
.\pack.bat dry-run 0.0.3   # 只预检，不构建、不上传
.\pack.bat build 0.0.3     # 仅构建并校验产物
.\pack.bat remote 0.0.3    # 复用当前产物上传 OSS 并校验
.\pack.bat wechat 0.0.3    # 复用当前产物上传微信小游戏代码
```

带参数执行结束时不会暂停；双击或直接运行 `pack.bat` 结束时会等待按键。脚本使用 UTF-8 代码页，会检查 Node.js 和本地配置文件，然后调用同一个 Node.js 执行器。

也可以直接使用 npm 脚本：

```powershell
# 只预检并打印计划，不构建、不写文件、不上传
npm run package:dry-run

# 完整流水线：构建 → 上传 OSS → 校验远程资源 → 上传微信；版本号可临时覆盖
npm run package:all -- --version 0.0.3

# 分阶段执行
npm run package:build
npm run package:remote
npm run package:wechat

# 单元测试（不访问网络）
npm run package:test
```

- `package:remote` 和 `package:wechat` 会复用当前构建产物，并要求产物中的版本地址与本次版本号一致；新版本仍应先执行 `package:build` 或 `package:all`。
- `--version` 仅覆盖本次运行，不修改本地配置文件；不传时使用 `release.version`。
- 本地配置文件被 Git 忽略；共享模板不会自动生成真实配置，新环境需先复制模板并填写凭证。
- 源码位于 `tools/packaging/`：`pack.mjs` 为入口，`core.mjs` 负责配置与产物校验，`oss.mjs` 负责 OSS，`wechat.mjs` 负责微信上传，`pack.test.mjs` 为测试。

## 4. 三阶段技术方案

### 4.1 阶段 1：Cocos Creator 命令行构建（模板驱动）

官方入口为 `CocosCreator.exe --project <工程路径> --build "configPath=<构建配置.json>"`。这里的构建配置不再由自动化配置拼装，而是直接以 `tools/packaging/buildConfig/buildConfig_wechatgame.json` 为模板生成。执行器按以下步骤生成运行副本：

1. 读取模板 JSON，保留其中全部 Cocos 构建参数。
2. 计算本次 `server`：去除 `oss.publicBaseUrl` 末尾斜杠，拼上对 `{{version}}` 替换后的 `oss.objectPrefix` 并去掉末尾斜杠。例如版本 `0.0.3` 得到 `https://qiudaoyu-miniapp.oss-cn-hangzhou.aliyuncs.com/game20001/v0.0.3`；Cocos 运行时会再自动追加 `remote/<bundle>`，所以 OSS 上传根目录是 `game20001/v0.0.3/remote/`。
3. 仅把副本中的 `server` 替换为上述地址。模板当前写死的 `v0.0.1` 不参与自动化构建，运行时始终以 `oss.publicBaseUrl` 和 `oss.objectPrefix` 计算结果为准。
4. 将副本写入 `build/automation/wechatgame.build.json`，通过 `configPath` 传给 Cocos Creator；**不要改写仓库中的模板文件**。构建前执行器会先清空模板 `buildPath` + `outputName` 指向的旧产物目录。

因此，构建时以下值均取自模板：`platform`、`buildPath`（当前 `project://build`）、`outputName`（当前 `wechatgame-001`）、`taskName`、`debug`、`md5Cache`、场景列表、`startScene`、`packages.wechatgame`（含 AppID 和平台选项）以及 Bundle 配置等。执行器只允许改动生成副本的 `server`，不得用自动化配置中的旧字段覆盖它们。

示例：

```powershell
& "C:\ProgramData\cocos\editors\Creator\3.8.8\CocosCreator.exe" `
    --project "C:\Users\qiudaoyu\Documents\code\tankWar" `
    --build "configPath=C:\Users\qiudaoyu\Documents\code\tankWar\build\automation\wechatgame.build.json"
```

关键点：

- 命令行需要可用的图形界面会话；在 Windows CI 上不能用无桌面的系统服务账号直接运行。
- **退出码 36 才表示构建成功**；32 表示参数不合法，34 表示构建过程失败。不能按普通进程“0 成功”的习惯判断。
- 模板中的 `server` 字段是 3.8.8 实际的资源服务器地址字段（不是文档表格中的旧字段名）；自动化只覆盖这一个字段。
- 执行器应独占工程构建，不与其他构建或手动构建并发；构建完成后读取实际产物，而不是只看命令输出。

**目录处理说明与模板验证结果（2026-12-31）**：

- `build-templates/wechatgame/` 会被 Cocos 自动使用，不需要自动化脚本手动复制，也**不能在打包后清理**。隔离构建实测：该目录下的探针文件会按相对路径出现在产物中；`game.json` 会与编辑器生成的配置融合，探针字段被保留，`deviceOrientation` 由构建参数覆盖为 `landscapeRight`。
- `build-templates/wechatgame/openDataContext/` 下的普通文件会被自动复制。自定义好友邀请开放数据域原先放在顶层 `build-templates/openDataContext/`，隔离构建确认该位置**不会生效**，产物拿到的是 Cocos 默认开放数据域（`index.js` 为 740 字节，且没有 `render/data.js`）。现已移动到 `build-templates/wechatgame/openDataContext/`，再次隔离构建后，产物中的 `index.js` 和 `render/data.js` 与模板逐字节一致。
- 执行器现在会做三项保护：构建前拒绝顶层 `build-templates/openDataContext/`；构建后校验 `openDataContext/index.js` 等普通模板文件已复制且内容一致；`remote --dry-run`/`wechat` 复用旧产物时也会校验，所以修复前的 `0.0.2` 旧产物会被拒绝。
- `build-templates/` 本身打包后不删除、不修改；`tools/packaging/buildConfig/` 只读取并生成运行副本 `build/automation/wechatgame.build.json`。执行器只清理 `buildPath` + `outputName` 指向的旧产物目录；构建产物和微信上传临时目录都不包含 `build-templates/` 或 `buildConfig/` 目录。

构建后至少做这些检查，任何一项失败都不进入 OSS 上传：

1. 产物目录由生成副本的 `buildPath` 和 `outputName` 得到（模板当前为 `build/wechatgame-001`），其中存在 `project.config.json`、`game.json`、`src/`。
2. `project.config.json` 的 AppID 与模板的 `packages.wechatgame.appid` 一致。
3. `remote/` 存在且非空；`src/settings.*.json` 的 `remoteBundles` 包含全部 `expectedRemoteBundles`，且每个远程 Bundle 在 `remote/` 下有文件。
4. 构建产物 `src/settings.*.json` 的 `assets.server` 等于本次配置计算出的远程 URL（允许末尾斜杠差异）。
5. `build-templates/wechatgame/` 下的普通文件（`.json` 和 `.ejs` 除外）已复制到产物对应位置，内容逐字节一致；例如 `openDataContext/index.js`、`openDataContext/render/data.js`。

### 4.2 阶段 2：上传 remote 到阿里云 OSS

使用阿里云官方 Node.js SDK `ali-oss`，启用 V4 签名（`authorizationV4: true`），Bucket、地域、HTTPS 和凭证直接取自本地配置的 `oss` 节点（该配置文件不进 Git）。OSS 没有真正的文件夹，上传目录就是给每个 Object Key 加前缀。映射规则：

Cocos 引擎加载远程 Bundle 时使用 `remoteServerAddress + "remote/" + bundle`（已在产物 `engine-adapter.js` 中核实，旧 `v0.0.1` 的 OSS 目录也是这种结构），所以映射规则为：

```text
Cocos server：https://<域名>/game20001/v<版本>
本地文件：<产物目录>/remote/<相对 remote 的路径>
OSS 上传前缀：game20001/v<版本>/remote/
Object Key：game20001/v<版本>/remote/<相对 remote 的路径>
公网 URL：https://<域名>/game20001/v<版本>/remote/<相对 remote 的路径>
```

例如 `remote/resources/import/xx.json` 会上传为 `game20001/v0.0.3/remote/resources/import/xx.json`，运行时请求地址也是这个路径。`oss.objectPrefix` 只表示版本根目录，执行器会自动追加 `remote/`，不能把 `remote/` 重复写进 `objectPrefix`。

- 递归上传全部文件，保持相对目录和原文件名（MD5 文件名由 Cocos 生成，不要重命名）。
- 小于阈值使用 `put`，大文件使用 `multipartUpload`，失败按策略重试；按文件路径设置 `Cache-Control: public, max-age=31536000, immutable`。
- 上传完成后，对每个文件按公网 URL 执行 HTTP HEAD，确认 2xx 且长度一致；全部通过才允许进入微信上传。403 通常表示 Bucket/对象未公开可读或域名错误。
- 同一版本可以重复上传，OSS 中同名对象会直接覆盖。资源文件名带 MD5 后缀，内容变化后会生成新的 URL；如果同一版本内覆盖了不带 MD5 的固定文件名，CDN 或客户端缓存可能仍持有旧内容，必要时手动刷新缓存。
- 不要自动删除旧版本目录。线上已发布的微信版本仍会引用各自的远程目录，只能在确认没有线上包引用后单独清理。
- `publicBaseUrl` 是访问域名，`objectPrefix` 是 `server` 的版本路径，实际上传目录再追加固定的 `remote/`；以后切 CDN 只改访问根地址，不改 OSS Key 生成规则。

### 4.3 阶段 3：上传微信小游戏代码

#### 方案 A：miniprogram-ci（推荐）

`miniprogram-ci` 是微信开发者工具中抽离出的编译、上传模块，官方推荐在流水线中使用。Node 调用所需参数：

| 参数 | 配置来源 | 说明 |
| --- | --- | --- |
| `appid` | 模板的 `packages.wechatgame.appid` | 小游戏 AppID |
| `type` | `wechat.projectType` | 小游戏为 `miniGame` |
| `projectPath` | 微信上传临时目录 | 从产物复制到 `build/automation/wechat-upload`，已排除 `remote/` |
| `privateKeyPath` | `wechat.privateKeyPath` | 微信公众平台下载的代码上传密钥文件路径 |
| `version` | `release.version` | 上传的自定义版本号 |
| `desc` | `release.description` | 版本备注，替换 `{{version}}` |
| `setting` | `wechat.compileSettings` | 为 `null` 时不传，沿用项目编译配置 |
| `robot`、`threads` | `wechat.robot`、`wechat.threads` | 可选上传机器人与本地编译线程数 |

上传前，执行器会把构建产物复制到 `build/automation/wechat-upload/`，复制时排除远程资源目录，原 `build/wechatgame-001` 保持不变供 `remote` 阶段复用。`miniprogram-ci` 使用该临时目录作为 `projectPath`，并额外传入 `remote/**/*` 的 `ignores`；开发者工具 CLI 同样指向临时目录。这样 `remote/` 不会被重复打进微信代码包。

前置条件：使用小游戏管理员账号在微信公众平台“开发管理 → 开发设置”下载代码上传密钥。后台的 IP 白名单如开启，需要把构建机的公网出口 IP 加入；如关闭 IP 限制则不需要配置白名单（官方建议开启）。把密钥文件放到 `.gitignore` 已忽略的 `tools/package-private-keys/`。密钥遗失后需在后台重置。

#### 方案 B：微信开发者工具 CLI

若坚持使用已安装的开发者工具 CLI，需先打开工具并登录，在“设置 → 安全设置”开启服务端口，然后执行：

```powershell
& "C:\Program Files (x86)\Tencent\微信web开发者工具\cli.bat" upload `
    --project "C:\Users\qiudaoyu\Documents\code\tankWar\build\automation\wechat-upload" `
    --version 0.0.3 `
    --desc "tankWar 0.0.3 自动构建"
```

需要固定端口时在命令前加 `--port <端口>`。CLI 官方文档以 0 表示成功、-1 表示错误。此方式不需要上传密钥，但依赖 GUI、登录状态和新版 CLI；官方更推荐不依赖开发者工具的流水线使用 `miniprogram-ci`。

两种方式都只负责上传为微信后台的开发版本；提审、体验、发布仍按微信流程完成。

## 5. 建议的执行顺序与失败策略

1. 读取自动化配置和 Cocos 构建模板，校验版本号、模板中的 AppID、工具路径和凭证是否齐全；禁止把凭证打印到日志。
2. 计算版本对应的 OSS 地址，生成只替换 `server` 的构建配置副本，调用 Cocos 构建；按退出码 36 和产物检查判定成功。
3. 上传 `remote/` 全部文件到版本前缀。
4. 对全部远程 URL 做 HTTP HEAD，全部通过后继续。
5. 复制产物到 `build/automation/wechat-upload` 并排除 `remote/`，再调用 `miniprogram-ci` 或开发者工具 CLI 上传微信包，记录上传返回的版本与包体信息。
6. 任一步失败立即停止，保留日志和已生成产物；不要用旧 `remote/` 或旧构建目录继续后续阶段。

构建产物目录始终以模板的 `buildPath` + `outputName` 为准，当前为 `build/wechatgame-001`。版本号可以重复使用：重复执行会用新产物覆盖 OSS 中同名对象，并重新上传同版本微信开发版本。资源文件名带 MD5 后缀，内容变化会生成新文件名；如果覆盖了不带 MD5 的固定文件名，CDN 或客户端缓存可能仍持有旧版本，必要时刷新缓存。

## 6. 当前实现与后续可选增强

- 已实现 `all`、`build`、`remote`、`wechat` 四个命令及 `--version`、`--config`、`--dry-run` 参数。
- 已实现模板深拷贝和仅替换 `server`；配置中的版本号同时驱动 OSS 前缀、Cocos 资源地址、微信上传版本和版本备注。
- 已实现 OSS `put`/`multipartUpload` 自动选择、并发控制、失败重试、`Cache-Control`、Content-Type、HTTP HEAD 公网校验，以及微信上传前排除 `remote/`。
- 已为 `miniprogram-ci` 和 `devtools-cli` 两种分支准备参数；默认推荐 `miniprogram-ci`，实际使用 `devtools-cli` 时需要本机登录和开启服务端口。
- 已包含 14 项不访问网络的单元测试；真实配置的 `--dry-run`、本地构建、OSS 上传与校验和微信上传均已验证。
- 历史上 `0.0.2` 的首次上传目录缺少 `remote/`，且当时构建的 `openDataContext` 是默认模板；当前以修复后的 `0.0.3` 为准。
- 修复模板目录后，`0.0.3` 本地产物已包含自定义 `openDataContext`；修复 OSS 路径后，`0.0.3` 的 108 个远程文件已重新上传到 `oss://qiudaoyu-miniapp/game20001/v0.0.3/remote/`，108/108 个公网 URL 校验通过。
- 当前 OSS 上仍有误传到 `game20001/v0.0.3/{fgui,protocol,resources,sound}/` 的重复对象，`0.0.2` 也存在类似旧对象。这些错误路径不被当前构建使用，未自动删除；确认没有其他用途后可单独清理。
- 版本号允许重复使用；本地配置当前为 `0.0.3`。重复执行会覆盖 OSS 同名对象并重新上传同版本微信开发版本。`0.0.3` 的微信包若已在后台，当前正确 OSS 资源已就绪。
- 后续可选增强：上传报告与日志归档、构建超时控制、OSS 旧版本清理、发布后通知等；当前版本未包含这些能力。

## 7. 官方资料

- [Cocos Creator 3.8 命令行发布项目](https://docs.cocos.com/creator/3.8/manual/zh/editor/publish/publish-in-command-line.html)
- [Cocos Creator 3.8 发布到微信小游戏](https://docs.cocos.com/creator/3.8/manual/zh/editor/publish/publish-wechatgame.html)
- [Cocos Creator 3.8 构建选项介绍](https://docs.cocos.com/creator/3.8/manual/zh/editor/publish/build-options.html)
- [阿里云 OSS Node.js SDK](https://help.aliyun.com/zh/oss/developer-reference/nodejs-sdk)
- [阿里云 OSS 上传本地文件](https://help.aliyun.com/zh/oss/developer-reference/upload-a-local-file)
- [微信小游戏 miniprogram-ci](https://developers.weixin.qq.com/minigame/dev/devtools/ci.html)
- [微信小游戏开发者工具命令行调用](https://developers.weixin.qq.com/minigame/dev/devtools/cli.html)
- [微信小游戏服务器域名配置](https://developers.weixin.qq.com/minigame/dev/guide/base-ability/network.html)
