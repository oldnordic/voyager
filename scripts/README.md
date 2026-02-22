# Voyager Build Scripts

## Windows Cross-Compilation

These scripts enable building Windows binaries from Linux using MinGW cross-compiler and testing them with Wine.

### Prerequisites

```bash
# Install MinGW cross-compiler
sudo pacman -S mingw-w64-gcc

# Install Wine for testing
sudo pacman -S wine

# Add Windows target to Rust
rustup target add x86_64-pc-windows-gnu
```

### Build Windows Binaries

```bash
# Build all tools for Windows
./scripts/build-and-test-windows.sh build

# Build and test
./scripts/build-and-test-windows.sh all

# Test existing binaries only
./scripts/build-and-test-windows.sh test
```

### Manual Build

```bash
cd /home/feanor/Projects/magellan
cargo build --release --target x86_64-pc-windows-gnu --features "sqlite-backend,windows"

cd /home/feanor/Projects/llmgrep
cargo build --release --target x86_64-pc-windows-gnu --features "windows"

cd /home/feanor/Projects/mirage
cargo build --release --target x86_64-pc-windows-gnu --features "windows"

cd /home/feanor/Projects/splice
cargo build --release --target x86_64-pc-windows-gnu --features "windows"
```

### Test with Wine

```bash
wine binaries/windows/magellan.exe --version
wine binaries/windows/llmgrep.exe --version
wine binaries/windows/mirage.exe --version
wine binaries/windows/splice.exe --version
```

## Windows Support Status

| Tool | Status | Notes |
|------|--------|-------|
| magellan | ✅ Analysis-only | Watch mode has reduced performance |
| llmgrep | ✅ Full support | Read-only, no limitations |
| mirage | ✅ Analysis-only | No file watching on Windows |
| splice | ✅ Full support | All refactoring features work |

### Key Differences (Windows vs Linux)

1. **Path Separators**: Automatically handled by Rust's std::path
2. **Signal Handling**: Ctrl+C behavior varies on Windows
3. **File Watching**: Reduced performance, recommend manual reindex
4. **Background Processes**: Not supported on Windows

### Cross-Compilation Configuration

The `.cargo/config.toml` in each project sets up MinGW linking:

```toml
[target.x86_64-pc-windows-gnu]
linker = "x86_64-w64-mingw32-gcc"
```

### Feature Flags

Each tool has a `windows` feature flag:

```toml
[features]
windows = []  # Enables Windows-specific code paths
```

Build with: `--features windows`
