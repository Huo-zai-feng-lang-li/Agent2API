# 发版提交前自检（硬性）

适用：改版本号、准备发布提交、推 `main` / `beta` / tag 之前。规则来源与细节见
[`.agents/skills/release-flow/SKILL.md`](../skills/release-flow/SKILL.md) 第 4、5、8.6 节。

## 一条命令先过一遍

```bash
node scripts/prepare-release.mjs
```

必须同时看到：

- `✅ 6+2 处版本号完全一致`
- `✅ Cargo.lock 与 Cargo.toml 版本一致`
- `✅ 工作区干净`（准备提交时）

版本号一律用 `node scripts/prepare-release.mjs <版本>` 改，**禁止手改**。它会跑
`cargo check` 刷新锁文件，并断言 `Cargo.lock` 已同步；`--skip-checks` 也拦锁文件漂移
（除非再加 `--force`）。

## 本仓库 CI 的三道闸

| 工作流 | 触发 | 会卡什么 | 推送前怎么自查 |
|---|---|---|---|
| `rust-tests` | push 到 `main` / `beta`，命中 `desktop-tauri/src-tauri/**` 等路径 | `cargo test --locked`；锁文件过期会报 `cannot update the lock file ... because --locked was passed` | `cd desktop-tauri/src-tauri && cargo tree --locked -p agent2api-server --depth 0`，退出码必须 0（约 6 秒，不编译） |
| `frontend-artifacts` | push / PR 到 `main` / `beta` | `desktop-tauri/ui` 下的入库产物必须能由源码逐字节复现 | `npm --prefix desktop-tauri/ui-islands run build`、`npm --prefix desktop-tauri/mobile run build`、`node desktop-tauri/i18n/build.mjs`，然后 `git status --porcelain -- desktop-tauri/ui` 必须为空 |
| `build` | 推 `v*` tag | 全平台构建；本仓库（fork）是自建构建，直接发布到本仓库 Release | tag 落在发布提交上，六处版本号与 tag 逐字一致 |

## 提交时必须带上的两处锁文件

```bash
git add -- package.json desktop-tauri docs
git diff --cached --name-only | grep -E 'desktop-tauri/(src-tauri/Cargo\.lock|mobile/package-lock\.json)'
```

- `desktop-tauri/src-tauri/Cargo.lock`：workspace 两个 crate 的版本都在里面，漏了 `rust-tests` 必红。
- `desktop-tauri/mobile/package-lock.json`：顶层 `version` 与 `packages[""].version` 都要与 `mobile/package.json` 一致（`npm ci` 不会替你改）。

**禁止 `git add .`**：本机 `.antigravitycli/`、`.agents/handoff.md` 等工具或草稿文件不应进发布提交。

## 常见红灯对照

- `cannot update the lock file ... because --locked was passed` → 锁文件没刷新，见 release-flow 8.6。
- 前端产物不同源 → 改了 `ui-islands/src/**` / `mobile/src/**` / `i18n/i18n-src/**` 却没重建，按上表三行命令重跑。
- `cargo metadata --locked --no-deps` 通过**不代表**锁文件没问题：`--no-deps` 不解析依赖，过期也会 0 退出。
