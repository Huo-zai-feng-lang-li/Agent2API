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

## 验证（2026-12-20 已完成）

1. 本地 `js-yaml` 解析通过，三个 job 为 `windows_desktop` / `windows_server` / `linux-server`；缓存 key、restore-keys、构建命令与 `build.yml` 一致。
2. 提交 `4cdebb5c` 已推送到 `main`；手动触发 `workflow_dispatch`（run `50631925144`，ref `main`，head `4cdebb5c`）。
3. 三个 job 全部成功（UTC）：
   - Linux 服务端：13:34:38 → 13:43:49（9m11s），`Cache not found`，保存 `Linux-cargo-v2-1c38bd82...`（485.6MB）。
   - Windows 服务端：13:34:34 → 13:46:33（11m59s），restore-key 命中旧缓存（568MB），保存 `Windows-cargo-server-v2-846658cb...`（720.9MB）。
   - Windows 桌面端：13:34:34 → 13:57:25（22m51s），restore-key 命中旧缓存（977MB），保存 `Windows-cargo-v2-846658cb...`（1,298.0MB）。
4. `gh api .../actions/caches` 确认上述三个新缓存的 `ref` 均为 `refs/heads/main`（此前 tag 缓存仍为 `refs/heads/refs/tags/v3.7.9`）。下一个 tag 的 `Cargo.lock` hash 变化后，`restore-keys` 前缀（`Windows-cargo-v2-` / `Windows-cargo-server-v2-` / `Linux-cargo-v2-`）可命中这些最新的 main 缓存。

后续机制：之后每次 `build` workflow 在 tag push 上成功，`workflow_run` 会自动在 `main` 作用域跑同一份预热流程；新缓存按各自 `Cargo.lock` hash 写入 `main`，供下一个 tag 恢复。