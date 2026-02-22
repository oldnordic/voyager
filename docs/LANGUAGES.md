# Language Support Architecture

## Overview

Voyager provides first-class support for 7 programming languages through tree-sitter parsers. This document explains how language support is implemented and how to extend it.

## Supported Languages

### Current Support

| Language | Parser | Symbol Extraction | CFG Construction | Refactoring |
|----------|--------|-------------------|------------------|-------------|
| Rust | tree-sitter-rust | ✅ | ✅ | ✅ |
| C | tree-sitter-c | ✅ | ✅ | ✅ |
| C++ | tree-sitter-cpp | ✅ | ✅ | ✅ |
| Java | tree-sitter-java | ✅ | ✅ | ✅ |
| JavaScript | tree-sitter-javascript | ✅ | ✅ | ✅ |
| TypeScript | tree-sitter-typescript | ✅ | ✅ | ✅ |
| Python | tree-sitter-python | ✅ | ✅ | ✅ |

### Language Detection

Languages are automatically detected from file extensions:

```typescript
// src/language.ts
const LANGUAGE_MAP: Record<string, string> = {
  '.rs': 'rust',
  '.c': 'c',
  '.cpp': 'cpp',
  '.cc': 'cpp',
  '.cxx': 'cpp',
  '.hpp': 'cpp',
  '.java': 'java',
  '.js': 'javascript',
  '.ts': 'typescript',
  '.tsx': 'typescript',
  '.py': 'python',
};
```

## Tree-Sitter Integration

### Parser Loading

Tree-sitter parsers are compiled as native Node.js addons and bundled with the extension:

```
binaries/
├── linux/
│   ├── parsers/
│   │   ├── tree-sitter-rust.node
│   │   ├── tree-sitter-c.node
│   │   ├── tree-sitter-cpp.node
│   │   └── ...
│   ├── magellan
│   ├── llmgrep
│   ├── mirage
│   └── splice
└── windows/
    └── ...
```

### Using Tree-Sitter Directly

For advanced features, Voyager can use tree-sitter directly in the extension:

```typescript
// Example: Custom syntax highlighting
import * as Parser from 'tree-sitter';

const parser = new Parser();
parser.setLanguage(require('tree-sitter-rust'));

const tree = parser.parse(sourceCode);
const rootNode = tree.rootNode;

// Query specific node types
function findUnsafeBlocks(node: Parser.SyntaxNode): Parser.SyntaxNode[] {
  const unsafeBlocks: Parser.SyntaxNode[] = [];
  
  function walk(node: Parser.SyntaxNode) {
    if (node.type === 'unsafe_block') {
      unsafeBlocks.push(node);
    }
    for (const child of node.children) {
      walk(child);
    }
  }
  
  walk(node);
  return unsafeBlocks;
}
```

## LSP Integration Roadmap

### Phase 1: Basic LSP Features

Integrate with existing language servers while adding graph-aware enhancements:

```typescript
// src/lsp/enhancedProvider.ts
export class GraphEnhancedProvider implements vscode.DefinitionProvider {
  constructor(
    private baseProvider: vscode.DefinitionProvider,
    private magellan: MagellanRunner
  ) {}

  async provideDefinition(
    document: vscode.TextDocument,
    position: vscode.Position,
    token: vscode.CancellationToken
  ): Promise<vscode.Definition | undefined> {
    // Get standard LSP results
    const baseResults = await this.baseProvider.provideDefinition(
      document, position, token
    );
    
    // Enhance with graph data
    const symbol = await this.magellan.findSymbolAtPosition(
      document.fileName,
      position.line,
      position.character
    );
    
    if (symbol) {
      // Add blast zone information
      const impact = await this.magellan.impactAnalysis(symbol.id);
      
      return {
        ...baseResults,
        // Add command to show impact analysis
        command: {
          title: `⚡ ${impact.affectedSymbols} symbols affected`,
          command: 'voyager.showImpact',
          arguments: [symbol.id]
        }
      };
    }
    
    return baseResults;
  }
}
```

### Phase 2: Language-Specific LSP Servers

Bundle lightweight LSP servers for languages without good support:

| Language | LSP Server | Status |
|----------|-----------|--------|
| Rust | rust-analyzer | Use existing |
| C/C++ | clangd | Use existing |
| Java | jdtls | Use existing |
| JavaScript/TypeScript | typescript-language-server | Use existing |
| Python | pylsp | Use existing |

### Phase 3: Voyager-Native LSP

Build a custom LSP that combines tree-sitter with our graph database:

```typescript
// src/lsp/voyagerServer.ts
export class VoyagerLspServer {
  private connection: Connection;
  private documents: TextDocuments<TextDocument>;
  private graph: CodeGraph;

  constructor() {
    this.connection = createConnection();
    this.documents = new TextDocuments(TextDocument);
    
    // Connect to magellan database
    this.graph = new CodeGraph('.codemcp/codegraph.db');
  }

  onDefinition(params: DefinitionParams): Definition | undefined {
    const { textDocument, position } = params;
    
    // 1. Get symbol at position from tree-sitter
    const symbol = this.getSymbolAtPosition(
      textDocument.uri,
      position.line,
      position.character
    );
    
    // 2. Query graph for definition
    const definition = this.graph.getDefinition(symbol.id);
    
    // 3. Return location with graph metadata
    return {
      uri: definition.file,
      range: definition.range,
      // Voyager-specific data
      data: {
        symbolId: symbol.id,
        complexity: symbol.cyclomaticComplexity,
        fanIn: symbol.fanIn,
        fanOut: symbol.fanOut
      }
    };
  }

  onHover(params: HoverParams): Hover | undefined {
    const symbol = this.getSymbolAtPosition(
      params.textDocument.uri,
      params.position.line,
      params.position.character
    );
    
    if (!symbol) return undefined;
    
    // Rich hover with graph data
    return {
      contents: {
        kind: MarkupKind.Markdown,
        value: `
**${symbol.name}** (${symbol.kind})

📍 ${symbol.file}:${symbol.line}
📊 Complexity: ${symbol.cyclomaticComplexity}
📥 Fan-in: ${symbol.fanIn} callers
📤 Fan-out: ${symbol.fanOut} callees

[View CFG](command:voyager.cfg.open?${symbol.id})
[Impact Analysis](command:voyager.blastZone?${symbol.id})
        `
      }
    };
  }
}
```

## Adding New Languages

### Step 1: Add Tree-Sitter Parser

```bash
# Add to magellan/Cargo.toml
cargo add tree-sitter-go
cargo add tree-sitter-zig
```

### Step 2: Register Parser

```rust
// magellan/src/parsers/mod.rs
pub fn get_parser(language: &str) -> Option<Parser> {
    match language {
        "rust" => Some(tree_sitter_rust::language()),
        "c" => Some(tree_sitter_c::language()),
        "cpp" => Some(tree_sitter_cpp::language()),
        "java" => Some(tree_sitter_java::language()),
        "javascript" => Some(tree_sitter_javascript::language()),
        "typescript" => Some(tree_sitter_typescript::language_typescript()),
        "python" => Some(tree_sitter_python::language()),
        // Add new languages here
        "go" => Some(tree_sitter_go::language()),
        "zig" => Some(tree_sitter_zig::language()),
        _ => None,
    }
}
```

### Step 3: Define Symbol Queries

```scheme
// queries/go/symbols.scm
(function_declaration
  name: (identifier) @name) @function

(method_declaration
  name: (field_identifier) @name) @method

(type_declaration
  (type_spec
    name: (type_identifier) @name)) @type
```

### Step 4: Update Voyager Extension

```typescript
// voyager/src/language.ts
const LANGUAGE_MAP: Record<string, string> = {
  // ... existing languages
  '.go': 'go',
  '.zig': 'zig',
};
```

## Packaging Tree-Sitter Parsers

### Build Process

```bash
#!/bin/bash
# scripts/build-parsers.sh

PARSERS=("rust" "c" "cpp" "java" "javascript" "typescript" "python")
TARGET_DIR="binaries/$PLATFORM/parsers"

mkdir -p "$TARGET_DIR"

for parser in "${PARSERS[@]}"; do
  echo "Building tree-sitter-$parser..."
  
  cd "tree-sitter-$parser"
  
  # Compile to shared library
  gcc -shared -fPIC \
    -I src \
    src/parser.c \
    src/scanner.c \
    -o "$TARGET_DIR/tree-sitter-$parser.node"
  
  cd ..
done
```

### Runtime Loading

```typescript
// voyager/src/parsers/loader.ts
export class ParserLoader {
  private parsers: Map<string, Parser> = new Map();

  async loadParser(language: string): Promise<Parser> {
    if (this.parsers.has(language)) {
      return this.parsers.get(language)!;
    }

    const platform = getCurrentPlatform();
    const parserPath = join(
      getExtensionPath(),
      'binaries',
      platform,
      'parsers',
      `tree-sitter-${language}.node`
    );

    const languageModule = require(parserPath);
    
    const parser = new Parser();
    parser.setLanguage(languageModule);
    
    this.parsers.set(language, parser);
    return parser;
  }
}
```

## Performance Considerations

### Lazy Loading

Tree-sitter parsers are loaded on-demand:

```typescript
// Only load parser when file is opened
vscode.workspace.onDidOpenTextDocument(async (doc) => {
  const language = detectLanguage(doc.fileName);
  if (language) {
    await parserLoader.loadParser(language);
  }
});
```

### Memory Management

```typescript
// Parse trees are cached with LRU eviction
class ParseCache {
  private cache = new LRUCache<string, Parser.Tree>({
    max: 100,
    dispose: (tree) => tree.delete() // Free native memory
  });
}
```

## Testing Language Support

```typescript
// Test each language parser
describe('Language Support', () => {
  const languages = ['rust', 'c', 'cpp', 'java', 'javascript', 'typescript', 'python'];
  
  for (const language of languages) {
    test(`${language} parser loads`, async () => {
      const parser = await parserLoader.loadParser(language);
      expect(parser).toBeDefined();
    });
    
    test(`${language} can parse sample file`, async () => {
      const sample = loadSample(language);
      const parser = await parserLoader.loadParser(language);
      const tree = parser.parse(sample);
      
      expect(tree.rootNode).toBeDefined();
      expect(tree.rootNode.hasError).toBe(false);
    });
  }
});
```
