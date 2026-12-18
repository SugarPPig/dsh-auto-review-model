# dsh-auto-review-model

[![DSH](https://img.shields.io/badge/DSH-Desktop%200.3.0--rc.3-4f6ef7)](https://github.com/deepseek-ai/deepseek-harness) [![License: MIT](https://img.shields.io/badge/License-MIT-2ea44f.svg)](LICENSE) [![Tests](https://img.shields.io/badge/tests-16%20passing-2ea44f.svg)](#测试)

给 DSH 的 **Auto review / 自动审查** 单独指定 **审查模型** 和 **思考强度**，让审查可以用更快、更便宜的模型，或者用更强、更谨慎的模型——同时保持主对话不变。

> **非官方社区插件。** 本项目独立开发和维护，不代表 DeepSeek，也未获得官方背书或审核。它使用 DSH Desktop 公开包中已有的插件扩展点，相关接口不是稳定的官方 API，DSH 升级后可能需要适配。

**中文** · [English summary](#english-summary)

## 为什么需要它

DSH 原生自动审查使用当前会话的提供方、模型和默认思考强度。要省成本，你可能想让主对话继续用强模型，而审查用 Flash 档；要在高风险任务里更保守，你可能反过来想让审查用更强模型并提高思考强度。原生设置没有单独的入口。

这个插件在 **设置 → 自动审查** 增加一页，把选择权交还给用户；不配置时行为与原生完全一致。

## 界面预览

![自动审查模型设置页的界面示意：展开的审查模型下拉列表，以及审查模型、思考强度两项设置](docs/settings-preview.png)

*界面示意图，用于说明布局和选项；实际配色、字体与控件外观由你所用的 DSH 主题和版本决定，请以实机为准。*

## 功能

- **审查模型独立选择**：列出 DSH 当前模型目录中的提供方和模型，并随目录变化刷新。
- **思考强度独立选择**：档位来自所选模型自身的 `reasoning.efforts`；可以保持「模型默认」，也可以显式固定某一档。
- **默认不改变行为**：保持「跟随会话模型（默认）」时，所有请求原样放行，与未安装插件一致。
- **只影响自动审查**：仅处理 `purpose === 'auto-review'` 的请求；不会改主对话、子代理、标题生成或嵌入等请求，也不会改提供方凭据和模型目录。
- **立即生效**：配置写入当前 DSH 配置档案，下一次自动审查请求即使用新选择，无需重启。
- **自动回退**：换模型后若旧思考强度不被新模型支持，思考强度回到「模型默认」，避免发送非法参数。
- **一键恢复**：「恢复跟随会话」清空三项配置，回到原生行为。
- **可解释的状态**：当前生效配置、只读配置层、模型目录局部加载失败、已失效模型等情况都有明确提示。

## 安装

### 方式一：安装 Release 里的离线压缩包（推荐）

1. 打开 [Releases](https://github.com/SugarPPig/dsh-auto-review-model/releases)，下载最新的 `dsh-auto-review-model-<版本>.tgz`。这是自包含的离线包，不需要解压，也不需要 Node 或联网下载依赖。
2. 在 DSH 打开 **插件** 页 → **添加插件** → **安装第三方插件**，填入该 `.tgz` 的**完整绝对路径**（例如 `C:\Users\alice\Downloads\dsh-auto-review-model-0.1.0.tgz`）并安装。
3. 按界面提示启用插件；若 DSH 提示需要重启，请重启 DSH。
4. 打开 **设置 → 自动审查**。不选择任何模型就是原生行为；选择后立即对新的自动审查请求生效。

如果所用 DSH 版本提供命令行，也可以使用 `dsh plugin add "<tgz 的绝对路径>"`；具体子命令以 `dsh plugin --help` 为准。卸载时在插件页移除 `dsh-auto-review-model` 即可。

> 离线包包含编译后的 Host / Client 代码、`cordis.patch.yml`、本说明、许可证，以及运行时依赖 `@deepseek-ai/schemastery`、`@deepseek-ai/cosmokit`。它**不包含**提供方配置、凭据、会话数据或任何账号信息。对方的 DSH 仍需自行配置模型提供方和 API Key；可选模型列表来自对方本机的实时模型目录。

### 方式二：从源码目录安装

想要跟进改动或自行修改时，可以克隆仓库并把本地插件目录链接进 DSH 配置档案：

1. 将插件链接到配置档案的 `node_modules`（Windows 可用目录 Junction，macOS / Linux 用符号链接）。
2. 在配置档案 `package.json` 的 `dependencies` 中加入 `"dsh-auto-review-model": "link:<插件目录的绝对路径>"`，并把 `dsh-auto-review-model` 加入 `dsh.profile.bundles` 数组。
3. 在配置档案 `cordis.patch.yml` 的补丁列表中加入以下条目：

   ```yaml
   - id: auto-review-model
     name: dsh-auto-review-model
     config:
       provider: ''
       model: ''
       reasoningEffort: ''
   ```

4. 重启 DSH，或保存一次档案补丁文件触发热重载。

如果要在本机关闭功能，在设置页点「恢复跟随会话」，移除上面三个配置项即可。

## 使用说明

| 设置项 | 行为 |
| --- | --- |
| **审查模型** | 默认「跟随会话模型（默认）」，随每个会话当前选择的模型变化。固定某个提供方的具体模型后，所有新的自动审查请求都改用该模型。 |
| **思考强度** | 仅在固定具体模型后可设。选「模型默认」时不写入 `reasoningEffort`，由模型/适配器决定默认档位；选具体档位时把该档位传给所选模型。 |
| **恢复跟随会话** | 清空模型与强度配置，回到原生跟随行为。 |

注意事项：

- 自动审查会在几乎每个被审查的工具调用前额外请求一次模型。选择更快或更低的思考强度可以降低这部分延迟和费用；选择更慢或思考更深的模型则相反。是否「够用」取决于模型对审查策略的理解，尤其是对实际副作用、用户授权范围和敏感数据跨边界的判断；请勿把极弱模型当作可靠的安全边界。
- 所选提供方/模型被移除、凭据失效或请求失败时，自动审查可能失败或阻塞工具调用。页面会保留旧配置并显示模型不在目录中的警告，方便发现和修正。
- 插件只改变自动审查请求的**路由和思考强度**，不修改、放宽或绕过 DSH 自己的审查策略、决定解析、失败处理或权限模型，也不改变主会话使用的模型。
- 切换强度后，如果所选模型不支持之前存的档位，会自动回到「模型默认」。不同提供方是否支持、是否计费某项努力档位由其自身决定。

## 实现

DSH Desktop `0.3.0-rc.3` 里自动审查通过 `ctx.llm.stream({ purpose: 'auto-review', ... })` 发起请求。插件由 Host 半和浏览器端半组成，均随同一个 npm 包分发：

- **Host 半（`index.js`）**：监听 `llm/stream` waterfall。当 `options.purpose === 'auto-review'` 且已配置 `provider`、`model` 时，用 `{ ...options, provider, model }` 新建请求；`reasoningEffort` 非空就写入，为空就删除，让适配器使用模型默认档位。随后通过 `ctx.llm.stream()` 重新进入完整请求链，使适配器选择和能力校验都基于改写后的模型；`WeakSet` 防止重复改写。三项配置都是 Schemastery `.volatile()` 字段，更新后无需重启即可读取。
- **浏览器端半（`client.js`）**：预编译的浏览器模块，通过 `settings.section` 注册「自动审查」设置区块；复用 `configForms` 读取和写入本插件的配置命名空间；通过 `remote.models.catalog()` 读取实时模型目录和思考强度档位，并在提供方、适配器或凭据变化时自动刷新。

```text
dsh-auto-review-model/
├─ index.js              # Host 半：只改写 auto-review 请求
├─ client.js             # 浏览器端半：设置页
├─ cordis.patch.yml      # bundle patch，注册 auto-review-model 条目
├─ package.json
├─ scripts/pack.mjs      # 生成自包含离线 tgz
├─ scripts/preview.html  # 界面示意图的 HTML 源
├─ docs/settings-preview.png
├─ test/                 # node:test 单元测试
├─ LICENSE
└─ README.md
```

## 从源码构建与打包

需要 Node.js 22 或更新版本。

```powershell
npm install
npm test
npm run pack:share
```

产物在 `dist/dsh-auto-review-model-<version>.tgz`。打包脚本把 `package.json#files` 列出的运行时文件和 `bundledDependencies` 复制到临时目录，再用 `npm pack` 打包，因此收到的用户不需要安装 Node 或下载依赖。修改版本号后重新打包，即可发布新 Release。

打包脚本会把 `README.md`、`LICENSE` 一并放进压缩包；`docs/`、`scripts/`、`test/` 只保留在源码仓库，不进入离线包。

## 测试

```powershell
node --test test/host.test.mjs test/client.test.mjs
```

共 16 项测试：

- **Host（9 项）**：默认跟随会话时原样放行、固定模型改写、思考强度覆盖与清除、非 auto-review 请求不受影响、重复进入 waterfall 只改写一次、配置热更新可见。
- **Client（7 项）**：注册、字典完整性、模型目录加载/失败/部分失败/重试、固定模型与思考强度选择、切换模型时强度回退、恢复跟随、保存被拒绝时的回读与报错。

验证范围：源码链接安装已在一个实际运行的 DSH Desktop `0.3.0-rc.3` 配置档案中验证插件热加载、浏览器端设置区块渲染、实时模型目录读取和配置保存。自包含离线包则在隔离目录中通过 `pnpm add <tgz> --offline` 完成安装验证，并在打包副本上重新运行全部 16 项测试；尚未在第二个全新的 DSH 配置档案中实装该离线包进行界面验证。

## 兼容性与排错

- 构建和验证版本：**DSH Desktop `0.3.0-rc.3`**（包含 auto-review 与 `settings.section` 设置区块 API 的版本）。过旧或 API 不兼容的 DSH 可能无法加载或不会出现设置区块。
- 插件依赖 DSH 内部的 `llm/stream` waterfall、`configForms`、`remote.models.catalog`、`settings.section` 等扩展点；它们不是官方稳定 ABI。若新版本 DSH 改了名称或签名，需要适配后再发布。
- 设置页看不到「自动审查」：确认插件已启用、DSH 已重启，并检查版本兼容性。
- 模型列表缺少某个提供方：先确认该提供方在 DSH 的模型设置里可用且已配置凭据；页面会显示部分提供方加载失败提示并允许重试。
- 选中的模型显示「当前不在模型目录中」：提供方或模型可能已被移除；请重新选择，或点「恢复跟随会话」。
- 自动审查拒绝或失败：先在设置页确认所选模型可用；恢复跟随会话可排除插件因素。失败时错误由 DSH 自动审查自身报告和处理。

## 许可与参与

[MIT License](LICENSE)。这是社区项目：欢迎在 **Issues / Discussions** 报告兼容性问题、提供复现步骤或提交 Pull Request。上游 DSH 仓库当前不接受外部 PR，因此这里作为独立社区插件维护。

## English summary

An **unofficial community plugin** for DSH Desktop `0.3.0-rc.3` that lets you pick a dedicated model and reasoning effort for Auto review, independently of the main conversation. With no configuration it follows the session exactly as before. It only rewrites `llm/stream` requests whose `purpose` is `auto-review`; it does not change review policy, approval behavior, or any other model request.

Download the self-contained `dsh-auto-review-model-0.1.0.tgz` from [Releases](https://github.com/SugarPPig/dsh-auto-review-model/releases), install it from DSH's Plugins page using its absolute path, then open **Settings → Auto review**. You still need your own model provider and credentials. Requires DSH Desktop `0.3.0-rc.3`; newer or older builds may differ. Build from source with `npm install`, `npm test`, and `npm run pack:share`. MIT licensed.
