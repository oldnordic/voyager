# Voyager Development TODO

**Goal**: VSCode extension for friend using magellan/llmgrep/mirage/splice
**Languages**: Rust, C, C++, Java only
**Scope**: Working MVP, not commercial

---

## Phase 1: Setup (1 day)

### 1.1 Repo Setup
- [x] Initialize git repo
- [x] Add Windows build scripts
- [x] Add Windows binaries
- [ ] Create proper .gitignore for Node/TypeScript
- [ ] Add LICENSE file

### 1.2 Dependencies
- [ ] Install all npm dependencies (`npm install`)
- [ ] Verify TypeScript compilation (`npm run compile`)
- [ ] Test CLI binary paths

---

## Phase 2: Core Extension (2-3 days)

### 2.1 Language Detection
File: `src/language.ts`

```typescript
// Only 4 languages
const LANGUAGES = {
  'rust': ['.rs'],
  'c': ['.c', '.h'],
  'cpp': ['.cpp', '.cc', '.cxx', '.hpp'],
  'java': ['.java']
};
```

- [ ] Create language detection module
- [ ] Test with sample files

### 2.2 Parser Loading
File: `src/parsers.ts`

- [ ] Load tree-sitter parsers for 4 languages
- [ ] Lazy load (only when file opened)
- [ ] Cache parsed trees

```typescript
import * as Parser from 'tree-sitter';

const parsers = {
  'rust': require('tree-sitter-rust'),
  'c': require('tree-sitter-c'),
  'cpp': require('tree-sitter-cpp'),
  'java': require('tree-sitter-java')
};
```

### 2.3 CLI Integration (Already done mostly)
File: `src/cliRunner.ts`

- [ ] Verify all 4 tools work via CLI runner
- [ ] Test JSON output parsing
- [ ] Error handling for missing database

---

## Phase 3: UI Panels (3-4 days)

### 3.1 Monitor Panel
File: `src/monitor.ts`

Features:
- [ ] Start/stop magellan watcher button
- [ ] Database stats display (files, symbols)
- [ ] Indexing progress indicator
- [ ] Binary status check

```typescript
// Pseudo-code
class MonitorPanel {
  async startWatcher() {
    await magellan.startWatcher(rootPath);
    this.updateStatus('watching');
  }
  
  async showStats() {
    const stats = await magellan.status();
    this.render(stats.files, stats.symbols);
  }
}
```

### 3.2 Search Results Panel
File: `src/search.ts`

Features:
- [ ] Input box for symbol name
- [ ] Dropdown for language filter (rust/c/cpp/java)
- [ ] Tree view showing results
- [ ] Click to navigate to file

```
Search: "process_request"
[Filter: All | Rust | C | C++ | Java]

Results (12):
  📁 src/
    📄 server.rs
      🔧 process_request (fn) - Line 42
    📄 handler.cpp
      🔧 process_request (method) - Line 128
```

### 3.3 CFG Viewer Panel
File: `src/cfg.ts`

Features:
- [ ] Webview panel for DOT graph rendering
- [ ] Function selection dropdown
- [ ] Render CFG using viz.js or d3-graphviz
- [ ] Show/hide path highlighting

```typescript
// Load DOT from mirage
const dot = await mirage.cfg(functionName, 'dot');
// Render in webview
webview.html = renderGraph(dot);
```

Graph rendering options:
1. **viz.js** - wasm port of graphviz (easiest)
2. **d3-graphviz** - animated transitions
3. **cytoscape.js** - interactive

### 3.4 Commands
Update `package.json` and `src/extension.ts`:

- [ ] `voyager.search.open` - Open search panel
- [ ] `voyager.cfg.open` - Show CFG for current function
- [ ] `voyager.monitor.start` - Start watcher
- [ ] `voyager.rename.symbol` - Rename with splice

---

## Phase 4: Language-Specific Features (2 days)

### 4.1 Rust
- [ ] Test with real Rust project
- [ ] Verify async/await handling
- [ ] Check macro expansion support

### 4.2 C
- [ ] Test with C project
- [ ] Handle header files correctly
- [ ] Verify preprocessor handling

### 4.3 C++
- [ ] Test with C++ project
- [ ] Template support
- [ ] Namespace handling

### 4.4 Java
- [ ] Test with Java project
- [ ] Package handling
- [ ] Inner classes

---

## Phase 5: Testing (1-2 days)

### 5.1 Test Projects
Create small test projects:

```
test-projects/
├── rust-sample/     (Cargo project)
├── c-sample/        (Makefile project)
├── cpp-sample/      (CMake project)
└── java-sample/     (Maven project)
```

### 5.2 Manual Testing Checklist

For each language:
- [ ] Index project
- [ ] Search for symbols
- [ ] View CFG
- [ ] Run impact analysis
- [ ] Rename symbol
- [ ] Check no false positives

### 5.3 Windows Testing
- [ ] Copy binaries to Windows VM or use Wine
- [ ] Test all features on Windows
- [ ] Check path handling (\ vs /)

---

## Phase 6: Packaging (1 day)

### 6.1 Build Extension
```bash
npm run compile
npx vsce package
```

### 6.2 Include Binaries
- [ ] Linux binaries (x64)
- [ ] Windows binaries (x64)
- [ ] macOS binaries (x64 + ARM)

### 6.3 Documentation
- [ ] INSTALL.md - How to install from .vsix
- [ ] USAGE.md - Quick start guide
- [ ] TROUBLESHOOTING.md - Common issues

---

## File Structure

```
voyager/
├── .gitignore
├── package.json
├── tsconfig.json
├── README.md
├── TODO.md
├── LICENSE
├── binaries/
│   ├── linux/
│   │   ├── magellan
│   │   ├── llmgrep
│   │   ├── mirage
│   │   ├── splice
│   │   └── parsers/
│   │       ├── tree-sitter-rust.node
│   │       ├── tree-sitter-c.node
│   │       ├── tree-sitter-cpp.node
│   │       └── tree-sitter-java.node
│   ├── windows/
│   │   └── ...
│   └── darwin/
│       └── ...
├── src/
│   ├── extension.ts      # Main entry
│   ├── cliRunner.ts      # CLI wrapper (done)
│   ├── platform.ts       # Binary paths (done)
│   ├── language.ts       # Language detection
│   ├── parsers.ts        # Tree-sitter loader
│   ├── monitor.ts        # Monitor panel
│   ├── search.ts         # Search panel
│   ├── cfg.ts            # CFG viewer
│   └── rename.ts         # Rename dialog
├── scripts/
│   ├── build-binaries.sh
│   └── build-and-test-windows.sh
└── docs/
    ├── INSTALL.md
    └── USAGE.md
```

---

## Daily Work Plan

### Day 1: Setup
1. Fix .gitignore
2. Install npm dependencies
3. Verify compilation works
4. Create test projects

### Day 2-3: Core UI
1. Build monitor panel
2. Build search panel
3. Test CLI integration

### Day 4-5: CFG Viewer
1. Setup webview panel
2. Integrate viz.js for graph rendering
3. Function selection UI
4. Path highlighting

### Day 6: Language Testing
1. Test Rust project
2. Test C project
3. Test C++ project
4. Test Java project
5. Fix bugs

### Day 7: Polish & Package
1. Fix UI issues
2. Add error handling
3. Package as .vsix
4. Write install docs

---

## Quick Commands

```bash
# Development
npm install
npm run watch          # Auto-compile on changes
npm run compile        # One-time compile

# Testing
npm test               # Run tests
npm run lint           # Check TypeScript

# Packaging
npx vsce package       # Create .vsix file
npx vsce publish       # Publish to marketplace (optional)

# Local install
code --install-extension voyager-0.0.1.vsix
```

---

## Resources

### Tree-Sitter Parsers
- tree-sitter-rust: https://github.com/tree-sitter/tree-sitter-rust
- tree-sitter-c: https://github.com/tree-sitter/tree-sitter-c
- tree-sitter-cpp: https://github.com/tree-sitter/tree-sitter-cpp
- tree-sitter-java: https://github.com/tree-sitter/tree-sitter-java

### VSCode Extension API
- Webview API: https://code.visualstudio.com/api/extension-guides/webview
- Tree View: https://code.visualstudio.com/api/extension-guides/tree-view
- Commands: https://code.visualstudio.com/api/extension-guides/command

### Graph Rendering
- viz.js: https://github.com/mdaines/viz.js
- d3-graphviz: https://github.com/magjac/d3-graphviz
- cytoscape.js: https://js.cytoscape.org/
