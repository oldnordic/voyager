# Voyager - Visual Code Graph Extension

[![License: GPL v3](https://img.shields.io/badge/License-GPLv3-blue.svg)](https://www.gnu.org/licenses/gpl-3.0)
[![Version](https://img.shields.io/badge/version-0.1.0-orange.svg)]()
[![Status](https://img.shields.io/badge/status-experimental-red.svg)]()

> **⚠️ EXPERIMENTAL - NOT PRODUCTION READY**
> 
> This extension was built to help a friend explore code structure. It's not polished, not extensively tested, and may break. Use at your own risk!

A VSCode extension for exploring code structure through interactive visualizations. Built on the SQLiteGraph ecosystem (magellan, llmgrep, mirage, splice).

**Supported Languages:** Rust, C, C++, Java

## Features

### 🔍 Code Search
- **Semantic symbol search** across your entire codebase
- **Find references** to any symbol
- Results shown in an organized tree view by file

### 🗺️ Control Flow Graph (CFG) Viewer
- Interactive visualization of function control flow
- See all execution paths through a function
- Built-in graph rendering using d3-graphviz

### 📊 Monitor Panel
- Real-time database statistics
- Watcher controls for live indexing
- Symbol, reference, and call counts

### 🔧 Code Intelligence
- **Impact Analysis**: See what code is affected by changing a symbol
- **Reference Navigation**: Jump to symbol definitions and usages
- **Auto-indexing**: Re-index on file save (optional)

## Quick Start

1. **Install the extension** from the .vsix file
2. **Open a project** with Rust, C, C++, or Java code
3. **Initialize Voyager**: Run `Voyager: Initialize Project` from the command palette (Ctrl+Shift+P)
4. **Start exploring**: Use the Voyager panel in the Explorer sidebar

## Commands

| Command | Keybinding | Description |
|---------|------------|-------------|
| `Voyager: Initialize Project` | - | Index your workspace |
| `Voyager: Search Code Graph` | `Ctrl+Shift+F` | Search for symbols |
| `Voyager: Show CFG` | `Ctrl+Shift+G` | Show control flow graph |
| `Voyager: Find References` | - | Find symbol references |
| `Voyager: Show Impact` | - | Impact analysis |
| `Voyager: Refresh Database` | - | Re-index workspace |

## Requirements

The extension bundles the SQLiteGraph CLI tools:
- `magellan` - Code indexer
- `llmgrep` - Semantic search
- `mirage` - CFG analysis
- `splice` - Code refactoring

Bundled for Linux (x64) and Windows (x64).

## Configuration

```json
{
  "voyager.databasePath": "",  // Auto-detected if empty
  "voyager.autoIndex": true,   // Re-index on save
  "voyager.showNotifications": true
}
```

## Known Issues

- This is an experimental project - expect bugs!
- Tree-sitter parsers may not be bundled (requires manual setup)
- Windows support is partially tested (via Wine)
- Large codebases may be slow

## License

GNU General Public License v3.0 - see [LICENSE](LICENSE) file for details.

## Acknowledgments

Built for a friend who wanted to explore code structure. Not meant to be a commercial product.
