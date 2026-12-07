# 项目线索估价 · DeepSeek Harness 插件

版本：0.1.0。目标：把早期客户需求变成可讨论的预算范围，再按需要生成明细或可直接转发的简短回复。

## 安装

这是 DeepSeek Harness 原生组合包（bundle），不是普通聊天网页的浏览器扩展。

1. 将 `dsh-plugin-project-lead-estimator-0.1.0.tgz` 下载到运行 Harness 的电脑。
2. 在 Harness 打开“插件 → 添加插件”，选择本地安装方式或输入该文件的完整路径，完成安装并启用。
3. 在选好工作区的会话中输入 `/project-lead-estimator`，粘贴客户需求。

如果使用远程 Web UI，安装路径必须是 Harness 运行主机能读取的路径。只下载到浏览器所在电脑并不等于主机已有该文件。

也可在 Harness 创造模式输入：

> 请将这个本地插件包安装并启用到当前正在使用的配置中：`这里替换为安装包完整路径`。安装后检查 project-lead-estimator 技能是否可调用。

已安装 dsh CLI 的用户可使用官方安装命令；`当前profile`需要替换为实际使用的配置：

```sh
dsh plugin --profile 当前profile add /完整路径/dsh-plugin-project-lead-estimator-0.1.0.tgz
```

无需发布npm、无需构建脚本、无额外运行时依赖。本插件复用 Harness 已配置的模型，不增加独立API密钥。宿主原有模型调用仍遵循该服务的费用和数据处理条款。

## 常用输入

快速估价：

> /project-lead-estimator 客户需求如下：……。先给一个大概报价范围。

按需拆分：

> 在刚才范围基础上，拆分软件、硬件、集成和实施费用，核对合计，给内部评估。

客户简讯：

> 用两三段简要表述直接回复客户，沿用已确认预算，不展开内部分析。

修订：

> 只把实施周期和税费口径补清楚，其余范围和价格不变。

特殊情况：

> 本项目还有两个异地现场和夜间施工要求，检查是否已计入预算，再评估增量。

## 工作方式

主流程是：**快速估价 → 按需拆分 → 客户简短回复**。

- 信息不完整时，先给带明确假设的预算，不默认长篇追问。
- 区分客户原话、估价假设和待确认事项。
- 保留客户原始范围，不把“动作识别”自动变成两个固定场景。
- 按需要加载计算与参考资料，不把所有规则都塞进每次客户回复。
- **跨境仅属于特殊报价因素**；普通国内软件项目不出现跨境提示或费用。
- 其他特殊因素包括明确的特殊环境、多现场、赶工、复杂接口、AI数据/研发不确定性等；只有相关时启用。
- 内部成本、销售报价、税口径和毛利计算分别处理。
- 内置澳洲案例仅用于回顾该次100万—150万元预算，不能作为其他项目的价格基准。

## 金额校验

随包的 `scripts/quote-math.mjs` 是无网络、无写文件的确定性计算器，通过宿主已授权的终端能力运行。它检查区间加总、包含关系、重复收费键、混合币种/单位、毛利/加成和建议金额。

```sh
node scripts/quote-math.mjs examples/australia-factory.json
node scripts/quote-math.mjs examples/domestic-software.json
npm test
```

脚本只验证输入数字与结构，不证明单价、法规或项目工作量真实准确。宿主没有可执行Node的终端能力时，技能仍可给出文字草稿，但不得声称已通过脚本校验。

## 开发与升级

开发与 CI 使用 Node.js 24。当前项目没有外部运行依赖，测试和打包无需先执行 `npm install`。

1. 按改动目的编辑文件：估价行为在 `resources/`，金额计算在 `scripts/quote-math.mjs`，插件注册在 `index.js`。
2. 修改计算或注册逻辑时，补充对应的回归测试；修改回复规则时，检查相关场景的输出是否符合预期。
3. 在项目根目录执行检查：

   ```sh
   npm test
   npm pack --dry-run --ignore-scripts
   ```

4. 准备新版本时，更新 `package.json` 的版本号、本文中的版本及安装包文件名，并在 [CHANGELOG.md](CHANGELOG.md) 记录变更。修复通常递增补丁版本，新增兼容能力通常递增次版本；改变输入格式或已有行为时明确说明迁移影响。
5. 执行 `npm pack --ignore-scripts` 生成与版本号对应的 `.tgz`，再将代码和变更记录提交到 GitHub。安装包可作为对应版本的附件保留，不提交进源码目录。
6. 在实际使用的 Harness 配置中安装新包：

   ```sh
   dsh plugin --profile 当前profile add /完整路径/新版安装包.tgz
   ```

   确认新包已启用，并在会话中检查 `/project-lead-estimator` 是否可调用。保留上一版安装包，便于需要时在同一配置中重新安装。

GitHub Actions 在代码推送、拉取请求和手动触发时执行测试与打包预检查；工作流只有仓库内容读取权限，不发布 npm 包或自动更新用户的 Harness。修改仓库中的源码也不会自动替换已安装的 `.tgz` 版本。

## 权限与数据

插件加载时只注册一项技能并读取随包指令；不替换全局提示词，不修改权限，不打开端口，不读取API密钥，不设网络请求、遥测、CRM或客户资料库，不自动发送报价。客户输入会由用户当前配置的宿主模型处理。联网查价、保存文件和运行计算，继续使用Harness原有工具及授权。

## 兼容性与验证范围

按2026-12-07可读取的官方bundle及`ctx.skills.register`文档制作。Harness仍处于技术预览，宿主API可能变化。

本地验证覆盖：入口注册契约、资源存在、预算计算及异常输入、打包后资源完整性。没有在用户的Harness实例内安装或执行真实模型调用；本地契约测试不等于真实宿主集成测试。

如果安装后未显示，先确认安装包已启用、工作区已选择、当前会话的技能目录已刷新，并核对实际宿主版本和错误信息。不要修改安全策略来绕过加载错误。

## 官方依据

- 打包及安装：https://deepseek-harness.github.io/deepseek-harness/develop/basic/publish
- 技能注册与目录：https://deepseek-harness.github.io/deepseek-harness/reference/subsystems/skills
- 插件管理界面：https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/client/ui-plugin-manager/README.zh.md
- 插件名称元数据：https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/cookbook/adding-a-package.md

源码与测试均包含在安装包内，便于审阅和后续维护；未上传到公共插件市场。
