# Voyager - Multi-Language Code Intelligence

**Graph-aware code exploration for Rust, C, C++, Java, JavaScript, TypeScript, and Python.**

Voyager brings advanced static analysis to VSCode, combining the power of Magellan, llmgrep, Mirage, and Splice into an integrated development environment.

## 🌍 Multi-Language Support

| Language | Indexing | CFG Analysis | Impact Analysis | Safe Refactor |
|----------|----------|--------------|-----------------|---------------|
| **Rust** | ✅ Full | ✅ Full | ✅ Full | ✅ Full |
| **C** | ✅ Full | ✅ Full | ✅ Full | ✅ Full |
| **C++** | ✅ Full | ✅ Full | ✅ Full | ✅ Full |
| **Java** | ✅ Full | ✅ Full | ✅ Full | ✅ Full |
| **JavaScript** | ✅ Full | ✅ Full | ✅ Full | ✅ Full |
| **TypeScript** | ✅ Full | ✅ Full | ✅ Full | ✅ Full |
| **Python** | ✅ Full | ✅ Full | ✅ Full | ✅ Full |

*Powered by tree-sitter parsers for accurate AST-based analysis across all languages.*

## ✨ Unique Features

### Control Flow Graph (CFG) Visualization
See execution paths through your functions. No other VSCode extension offers this for C++, Java, or Rust.

![CFG Viewer](docs/images/cfg-viewer.png)

### Impact Analysis (Blast Zone)
Before you refactor, see exactly what code will be affected. Cross-function, cross-file analysis.

```
Changing 'auth_check()' will affect:
  ├─ 12 direct callers
  ├─ 47 transitive callers  
  └─ 3 files require updates
```

### Path Enumeration
Discover all possible execution paths through a function. Essential for security auditing and testing.

### Graph-Aware Refactoring
Safe rename and patch operations that understand your entire codebase, not just the current file.

## 🚀 Quick Start

### Installation

```bash
# Install from VSCode Marketplace
code --install-extension oldnordic.voyager

# Or download .vsix from releases
```

### Index Your Codebase

1. Open your project in VSCode
2. Press `Ctrl+Shift+P` → "Voyager: Start Magellan Watcher"
3. Select your project root
4. Wait for indexing to complete

### Search Your Code Graph

```
Ctrl+Shift+P → "Voyager: Search Code Graph"
```

- Fuzzy symbol search
- Filter by kind (function, class, method, etc.)
- Filter by file path
- View call graphs and references

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────┐
│                  VSCode Extension                    │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐ │
│  │ Search Panel │ │ CFG Viewer   │ │ Monitor      │ │
│  └──────────────┘ └──────────────┘ └──────────────┘ │
└────────────────────┬────────────────────────────────┘
                     │ JSON-RPC / CLI
┌────────────────────┴────────────────────────────────┐
│              Native Code Intelligence                │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌────────┐ │
│  │ Magellan │ │ llmgrep  │ │  Mirage  │ │ Splice │ │
│  │ (Index)  │ │ (Search) │ │ (CFG)    │ │ (Edit) │ │
│  └──────────┘ └──────────┘ └──────────┘ └────────┘ │
└─────────────────────────────────────────────────────┘
         │
         ▼
┌─────────────────────────────────────────────────────┐
│           Tree-Sitter Parsers (Bundled)              │
│  Rust │ C │ C++ │ Java │ JS │ TS │ Python           │
└─────────────────────────────────────────────────────┘
```

## 📦 Bundled Components

Voyager includes everything you need:

- **CLI Tools**: magellan, llmgrep, mirage, splice (x64 Windows/Linux/macOS)
- **Tree-Sitter Parsers**: Native parsers for all 7 languages
- **No External Dependencies**: Works offline, no Docker required

## 🎯 Use Cases

### 1. Understanding Legacy Code
```
Problem: 10,000 line C++ file, no documentation
Solution: CFG visualization + impact analysis
Result: Understand control flow in minutes, not days
```

### 2. Safe Refactoring
```
Problem: Need to rename core function, afraid of breaking things
Solution: Blast zone analysis shows all affected code
Result: Confident refactoring with full visibility
```

### 3. Security Auditing
```
Problem: Find all paths that reach authentication bypass
Solution: Path enumeration from entry points
Result: Complete audit trail for security review
```

### 4. Code Review
```
Problem: Complex change across multiple files
Solution: Graph-aware diff showing semantic impact
Result: Faster, more thorough reviews
```

## 🔧 Configuration

```json
{
  "voyager.bundledBinaries": true,
  "voyager.database.path": ".codemcp/codegraph.db",
  "voyager.watch.root": "./src",
  "voyager.features.coverage": false
}
```

## 🖥️ Platform Support

| Platform | Status | Notes |
|----------|--------|-------|
| Linux | ✅ Full | Native performance |
| Windows | ✅ Full | Analysis-only (no file watcher) |
| macOS | ✅ Full | Intel & Apple Silicon |

## 📚 Documentation

- [User Guide](docs/USER_GUIDE.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Building from Source](docs/BUILDING.md)
- [Language Support](docs/LANGUAGES.md)

## 🤝 Comparison with Existing Tools

| Feature | Voyager | Rust Analyzer | clangd | IntelliJ |
|---------|---------|---------------|--------|----------|
| Multi-language | ✅ 7 langs | ❌ Rust only | ❌ C/C++ only | ✅ Many |
| CFG Visualization | ✅ | ❌ | ❌ | ❌ |
| Impact Analysis | ✅ | ❌ | ❌ | ⚠️ Limited |
| Path Enumeration | ✅ | ❌ | ❌ | ❌ |
| Real-time LSP | ⚠️ Planned | ✅ | ✅ | ✅ |

**Voyager complements your existing LSP** - use Rust Analyzer for daily coding, Voyager for deep analysis.

## 🛣️ Roadmap

- [ ] LSP integration for real-time analysis
- [ ] Go language support
- [ ] Zig language support
- [ ] WebAssembly target
- [ ] Remote development support
- [ ] Team collaboration features

## 📄 License

GPL-3.0-or-later

## 🔗 Related Projects

- [magellan](https://github.com/oldnordic/magellan) - Code indexing engine
- [llmgrep](https://github.com/oldnordic/llmgrep) - Semantic search
- [mirage](https://github.com/oldnordic/mirage) - CFG analysis
- [splice](https://github.com/oldnordic/splice) - Refactoring kernel
- [sqlitegraph](https://github.com/oldnordic/sqlitegraph) - Graph database
