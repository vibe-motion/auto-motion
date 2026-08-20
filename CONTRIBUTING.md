# 参与贡献

感谢你参与 auto-motion。为了让修改更容易验证和审阅，请在开始较大改动前先创建 Issue，说明问题、建议方案和预计影响的文件。

## 开发环境

Fork 仓库后，将自己的 Fork 克隆到本地，并添加上游仓库：

```bash
git clone git@github.com:<your-name>/auto-motion.git
cd auto-motion
git remote add upstream https://github.com/vibe-motion/auto-motion.git
```

项目需要 Codex CLI、Claude Code、Node.js 22 或更高版本、FFmpeg、FFprobe 和 jq。运行下面的命令检查本地环境；该检查不会调用模型或产生 API 费用：

```bash
bash scripts/check-env.sh
```

运行完整端到端测试会调用 Codex 和 Claude Code，可能需要较长时间并产生费用：

```bash
bash auto-test/run.sh
```

## 开发流程

1. 从最新的上游 `main` 创建简短、聚焦的功能分支。
2. 每个 Pull Request 只解决一个明确问题。
3. 修改 Shell 脚本后至少运行 `bash -n <script>`；修改视频流程后运行相关验证脚本。
4. 不要提交 API 密钥、认证信息、生成日志、临时目录或大型视频产物。
5. 在 Pull Request 中说明修改目的、实现方式、验证命令和结果，以及测试是否调用了付费模型。

示例：

```bash
git fetch upstream
git switch main
git merge --ff-only upstream/main
git switch -c feat/short-description
```

## 项目约束

- `PROMPT.md` 是工作流的核心执行说明。修改它时必须保持字幕时间轴完整覆盖和最终 `final.mp4` 交付要求。
- 不要破坏 `exampleFolder/run-claude-ai.sh` 中的非交互式调用、阶段消息、日志文件名和输出文件契约。
- 默认按顺序执行单镜头 Claude Code 调用，不要在未讨论资源占用和稳定性的情况下改成并行渲染。
- 视频输出应保持 1080x1440、约 30fps、静音且无音轨，除非相关 Issue 明确决定修改规格。
- 修改 `PROMPT.md` 前请阅读根目录中的 `AGENTS.md`。

## 提交和 Pull Request

提交信息建议使用简洁的祈使句，也可以采用 Conventional Commits，例如：

```text
feat: add resumable scene rendering
fix: preserve subtitle gaps during scene splitting
docs: add local setup instructions
```

Pull Request 应包含：

- 关联的 Issue（如果存在）。
- 用户可见行为的变化。
- 执行过的验证命令和结果。
- 未运行完整测试时的原因。
- 日志或截图中已移除密钥、用户名及其他敏感信息的确认。

维护者可能会要求缩小修改范围、补充测试或调整执行契约。在仓库明确贡献条款或许可证之前，如果你对贡献代码的使用方式有疑问，请先联系维护者。
