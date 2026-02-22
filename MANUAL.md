# Voyager User Manual

> **⚠️ EXPERIMENTAL SOFTWARE - NOT PRODUCTION READY**

## Table of Contents

1. [Installation](#installation)
2. [Getting Started](#getting-started)
3. [Features](#features)
4. [Troubleshooting](#troubleshooting)
5. [Building from Source](#building-from-source)

---

## Installation

### From VSIX (Recommended)

1. Download `voyager-0.1.0.vsix`
2. Open VSCode
3. Go to Extensions view (Ctrl+Shift+X)
4. Click "..." menu → "Install from VSIX"
5. Select the downloaded file
6. Reload VSCode if prompted

### From Source

See [Building from Source](#building-from-source) below.

---

## Getting Started

### 1. Open Your Project

Open a workspace containing Rust, C, C++, or Java code.

### 2. Initialize the Database

Press `Ctrl+Shift+P` and run:
```
Voyager: Initialize Project
```

This creates a `.codemcp/codegraph.db` file with indexed symbols.

### 3. View the Monitor Panel

Look for "Voyager Monitor" in the Explorer sidebar. It shows:
- Database status
- Symbol count
- Reference count
- Watcher status

### 4. Search Your Code

Press `Ctrl+Shift+F` (or run `Voyager: Search Code Graph`) and type a symbol name.

Results appear in the "Search Results" panel.

---

## Features

### Monitor Panel

The Monitor panel shows live statistics about your codebase:

| Item | Description |
|------|-------------|
| Watcher | Shows if live indexing is active |
| Files | Number of indexed source files |
| Symbols | Total symbols (functions, structs, etc.) |
| References | Symbol reference relationships |
| Calls | Function call relationships |

Click items to start/stop the watcher.

### Search

**Keyboard:** `Ctrl+Shift+F`

Type any symbol name to search. Results are grouped by file.

Click a result to jump to that location in the code.

### CFG Viewer

**Keyboard:** `Ctrl+Shift+G`

Shows the Control Flow Graph for a function:

1. Place cursor on a function name (or select it)
2. Press `Ctrl+Shift+G`
3. The CFG opens in a new tab

The graph shows:
- Basic blocks (code sections)
- Control flow edges
- Entry and exit points

### Find References

Right-click any symbol → "Find References" (when available)

Shows all places where the symbol is used.

### Impact Analysis

Right-click any symbol → "Show Impact"

Shows what other code would be affected if you change this symbol.

---

## Troubleshooting

### "No codegraph.db found"

Run `Voyager: Initialize Project` first.

### Binary not found errors

The extension tries to find binaries in this order:
1. User-configured path (`voyager.<tool>.path`)
2. Bundled binaries in `binaries/<platform>/`
3. System PATH

If bundled binaries don't work, install tools via cargo:
```bash
cargo install magellan mirage llmgrep-cli splice-cli
```

### Indexing is slow

Large codebases may take time. The watcher runs in background.

### CFG doesn't render

Make sure you have internet access (loads d3-graphviz from CDN).

---

## Building from Source

### Prerequisites

- Node.js 18+
- npm
- VSCode

### Steps

```bash
# Clone the repository
git clone https://github.com/oldnordic/voyager.git
cd voyager

# Install dependencies
npm install

# Compile
npm run compile

# Package as .vsix
npm run package
```

The `.vsix` file will be created in the project root.

### Development

Press `F5` in VSCode to open the Extension Development Host.

---

## Support

This is an experimental project built for a friend. No official support is provided.

For issues, check the GitHub repository: https://github.com/oldnordic/voyager
