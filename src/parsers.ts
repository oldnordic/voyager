/**
 * Tree-sitter parser loading and management
 * Only 4 languages: Rust, C, C++, Java
 */

import Parser from 'tree-sitter';
import * as path from 'path';
import * as vscode from 'vscode';
import { SupportedLanguage, getParserName } from './language';

// Cache for loaded parsers
const parserCache = new Map<SupportedLanguage, typeof Parser.prototype>();

/**
 * Get or load tree-sitter parser for a language
 */
export async function getParser(language: SupportedLanguage): Promise<typeof Parser.prototype> {
  // Return cached parser if available
  if (parserCache.has(language)) {
    return parserCache.get(language)!;
  }

  // Load parser from bundled binaries
  const parserModule = await loadParserModule(language);
  
  const parser = new Parser();
  parser.setLanguage(parserModule);
  
  // Cache for reuse
  parserCache.set(language, parser);
  
  return parser;
}

/**
 * Load parser module from extension binaries
 */
async function loadParserModule(language: SupportedLanguage): Promise<any> {
  const extension = vscode.extensions.getExtension('oldnordic.voyager');
  if (!extension) {
    throw new Error('Voyager extension not found');
  }

  const platform = getPlatform();
  const parserName = getParserName(language);
  const parserPath = path.join(
    extension.extensionPath,
    'binaries',
    platform,
    'parsers',
    `${parserName}.node`
  );

  try {
    // Load native module
    return require(parserPath);
  } catch (error) {
    throw new Error(`Failed to load parser for ${language}: ${error}`);
  }
}

/**
 * Parse source code
 */
export async function parseSource(
  language: SupportedLanguage,
  sourceCode: string
): Promise<ReturnType<typeof Parser.prototype.parse>> {
  const parser = await getParser(language);
  return parser.parse(sourceCode);
}

/**
 * Get current platform
 */
function getPlatform(): string {
  const platform = process.platform;
  switch (platform) {
    case 'win32':
      return 'windows';
    case 'darwin':
      return 'darwin';
    default:
      return 'linux';
  }
}

/**
 * Clear parser cache (for memory management)
 */
export function clearParserCache(): void {
  parserCache.clear();
}
