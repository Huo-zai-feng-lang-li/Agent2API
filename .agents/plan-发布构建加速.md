# 发布构建加速

> 状态：已完成并合并到 `main`（`ab9e5c7f`）；最终实测 Windows 双 job 12m58s。基线：v3.6.20 发布后。目标：缩短 Windows 全量 release 构建，不改变安装包内容与编译参数。

## 现状实测

- Linux 服务端：约 7 分钟
- Android APK：约 1.5 分钟
- Windows 桌面 NSIS：约 24 分钟
- Windows 服务端 exe：约 13 分钟（紧接桌面端串行）
- Windows job 合计约 37 分钟，整轮约 38–39 分钟

## 方案

1. `windows` 拆成 `windows_desktop` 与 `windows_server` 两个并行 job，各自上传独立 artifact，Release 通过 `download-artifact` 合并。
2. Windows 桌面端 / 服务端 / Linux 都使用官方 `actions/cache@v4` 缓存 Cargo registry 与**仓库根 `target/`**（`.cargo/config.toml` 的 `target-dir = "target"`）；服务端使用独立 key，避免与桌面端互相覆盖，同时用旧的 `Windows-cargo-` 兜底复用历史缓存。
3. 仓库 Actions 白名单只允许 GitHub 官方与已验证 action，因此不引入 `Swatinem/rust-cache`、`sccache-action` 等第三方 action；实测第三方 action 会让 workflow 直接 `startup_failure`。
4. Release job 改为所有平台成功才发布（手动 `workflow_dispatch` 允许按平台跳过）；新增 `dry_run` 输入，只构建不发布，便于验证。

## 不变量

- 不改 `Cargo.toml` 的 release profile（`lto` / `opt-level` / `strip` / `codegen-units`）。
- 不改 NSIS 打包命令、服务端构建命令与产物命名。
- 不修改版本号、不创建 tag。

## 验证

- `actionlint 1.7.12` 对 `.github/workflows/build.yml` 通过。
- 第三方 action（`Swatinem/rust-cache` / `mozilla-actions/sccache-action`）实测会被仓库 Actions 白名单拦截，workflow 直接 `startup_failure`；已全部移除。
- 在 `ci/build-speed` 分支用 `workflow_dispatch` + `platform=windows` + `dry_run=true` 跑通：
  - run `48946492479`，整体 **16 分 11 秒**（原 Windows 串行约 37 分钟，整轮 38 分 32 秒）。
  - Windows 桌面端 **16 分 11 秒**，Windows 服务端 **14 分 39 秒**，两个 job 并行。
  - 产物：`windows-desktop-assets`（`Agent2API_3.6.20_x64-setup.exe`，24,659,481 字节）与 `windows-server-assets`（`agent2api-server-windows-x86_64.exe`，45.25 MB）。
  - `发布 GitHub Release` 按 `dry_run` 跳过，v3.6.20 Release 未被改动（仍 4 个附件）。
- 下一版正式 tag 后复核 Windows 两个 job 耗时与 Release 四类产物。

## 缓存路径修正（2026-12-12）

- 复查 Actions cache API：`Windows-cargo-server-*` 与 `Windows-cargo-*` 均只有 **62.14 MB**，`v3.6.20` tag 缓存也只有 159.39 MB；对 Rust release 构建明显偏小。
- 根因：`.cargo/config.toml` 设置 `target-dir = "target"`（仓库根），`cargo metadata` 返回 `desktop-tauri/src-tauri/../../target`；workflow 实际缓存的是 `desktop-tauri/src-tauri/target/`，该目录几乎为空，等于只缓存了 Cargo registry。
- 修正：
  - 缓存路径增加仓库根 `target/`。
  - cache key 改为 `*-cargo-v2-*` / `*-cargo-server-v2-*`，避免与已存在的同 key 不可变缓存冲突。
  - 清理旧 bundle 时同时清仓库根 `target/release/bundle` 与 `desktop-tauri/src-tauri/target/release/bundle`，防止缓存复用到旧安装包。
- 下一步：在 `main` 上跑 `workflow_dispatch` + `platform=windows` + `dry_run=true` 预热并验证；缓存应明显大于 62 MB，桌面端耗时应低于 16m11s。

## 最终复测（2026-12-12）

- 预热 run `48954095041`（`main`，冷缓存）：成功，Windows 桌面端 19m01s、服务端 17m34s；保存 `Windows-cargo-v2-*` 976.51 MB、`Windows-cargo-server-v2-*` 567.84 MB。
- 命中缓存 run `48955864647`（`main`，同一提交）：成功，Windows 桌面端 **12m58s**、服务端 **10m08s**，整轮 **12m58s**；两个 job 均显示 `Cache hit` 并恢复对应 v2 key，`Post 缓存` 因命中主 key 不重复保存。
- 产物：`windows-desktop-assets` 24,676,432 字节（内含 `Agent2API_3.6.20_x64-setup.exe`），`windows-server-assets` 19,117,489 字节；`发布 GitHub Release` 按 `dry_run` 跳过，v3.6.20 Release 未变。
- 对比 v3.6.20 的 Windows 串行约 37 分钟 / 整轮 38m32s：整轮缩短约 **25m34s**；对比旧 dry-run 16m11s：再缩短约 **3m13s**。
- 未改产品代码、版本号、Release profile、NSIS 命令和产物命名；只改 CI 缓存路径与文档。

## 回滚

只改 `.github/workflows/build.yml`；回滚该文件即可，无数据迁移、无版本号变更。
