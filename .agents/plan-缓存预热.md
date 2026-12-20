# 构建缓存预热（main 作用域）

## 背景与取证

- 2026-12-20 检查最近 5 个 `build` workflow（v3.7.5～v3.7.9）：
  - 总耗时 17m10s～22m40s，Windows 桌面端是关键路径（16m40s～22m14s）。
  - Windows 桌面端 / Windows 服务端 Cargo 仅 `restore-key` 命中 `main` 上 2026-12-12 的旧缓存（977MB / 568MB），主 key 从不命中。
  - Linux 服务端 Cargo 5 次全部 `Cache not found`，每次 7m23s～9m24s 全量重编。
- 原因：
  1. 每次发版改版本号会改写 `Cargo.lock` 中 `agent2api-server` 版本，`hashFiles('desktop-tauri/src-tauri/Cargo.lock')` 随之变化，主 key 必然 miss。
  2. GitHub Actions 缓存按 ref 隔离：tag（`refs/tags/vX`）构建保存的缓存只属于该 tag，下一个 tag 读不到；默认分支 `main` 上的缓存才能被任意 tag 通过 `restore-keys` 复用。
  3. `build.yml` 只在 tag / workflow_dispatch 运行，`main` 上没有这一版的新缓存。

## 方案

新增 `.github/workflows/warm-build-cache.yml`：

- 触发：`workflow_run` 监听 `build` 成功完成（`event == 'push'`），另提供 `workflow_dispatch` 供首次手动预热。
- 运行在默认分支 `main` 作用域；checkout 使用 `github.event.workflow_run.head_sha || github.sha`，保证构建的是刚发布的那份源码。
- 只跑三个缓存相关 job，不上传产物、不发布 Release：
  - `windows_desktop`：复用 `build.yml` 相同缓存 key（`Windows-cargo-v2-<Cargo.lock hash>`）与 `npm run build`。
  - `windows_server`：key `Windows-cargo-server-v2-<Cargo.lock hash>`，执行 `cargo build --release -p agent2api-server --bin agent2api-server`。
  - `linux-server`：key `Linux-cargo-v2-<Cargo.lock hash>`，执行同样的服务端构建。
- `build.yml` 不改：下一个 tag 的 `restore-keys` 前缀会命中 `main` 上最新一版缓存（GitHub 取最近创建的匹配缓存），直接复用上一版 `target/` 增量编译。

## 验证

1. 本地检查 YAML 语法并确认三个缓存 key / restore-keys / 构建命令与 `build.yml` 完全一致。
2. 提交并推送 `main` 后手动触发一次 `warm-build-cache.yml`（`--ref main`，checkout 当前 v3.7.9 提交）。
3. 等待三个 job 成功；用 `gh api repos/.../actions/caches` 确认新增缓存 `ref` 为 `refs/heads/main`（v3.7.9 对应 lock hash `846658cb...` / `1c38bd82...`）。
4. 确认后续 tag 构建的 `restore-keys` 会优先匹配这些新建的 main 缓存。