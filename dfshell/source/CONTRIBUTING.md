# Contributing to DFShell

Read [SPEC.md](SPEC.md) before changing behavior. Keep the host independent of individual apps. Preserve supported manifest versions and update the schema and reference when the contract changes.

Use PowerShell 7, the Windows x64 MSVC Rust toolchain, Visual Studio Build Tools with a Windows SDK, and the installed Evergreen WebView2 Runtime. The smoke examples need Python 3 and Node.js on PATH.

```powershell
cargo build --locked
cargo fmt --check
cargo clippy --locked --all-targets -- -D warnings
cargo test --locked manifest
cargo test --locked --test lifecycle
cargo test --locked --test recovery

$env:DFSHELL_RUN_DESKTOP_TESTS = '1'
cargo test --locked --test isolation -- --nocapture
cargo test --locked --test focus -- --nocapture
cargo test --locked shortcut -- --nocapture
pwsh -File tests/smoke.ps1 -Milestone 2
pwsh -File packaging/test-release.ps1
```

Run desktop checks in an interactive Windows session. The smoke runner uses a debug host to simulate missing runtime, denied storage and renderer failure. It prints which checks it skips. Record display scale and observed results for window changes using the [window QA rubric](docs/window-qa.md). Use an isolated profile for interactive taskbar pinning checks.

Use synthetic apps, temporary profiles and loopback servers for tests. Keep generated profiles and test evidence out of commits. Changes to ownership, activation or storage isolation should include a focused regression check.

Annotated tags carry release notes. The Windows workflow checks the tag against Cargo metadata, builds the locked x64 package and prepares a draft with a ZIP and SHA-256 checksum. The local release test uses fixture metadata and runs independently of GitHub.

Contributions use the project's MIT OR Apache-2.0 licensing terms.
