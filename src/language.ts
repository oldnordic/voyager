/**
 * Language detection for Rust, C, C++, Java
 */

import * as path from 'path';

// Only 4 languages - friend only needs these
export const SUPPORTED_LANGUAGES = ['rust', 'c', 'cpp', 'java'] as const;
export type SupportedLanguage = typeof SUPPORTED_LANGUAGES[number];

// File extension to language mapping
const EXTENSION_MAP: Record<string, SupportedLanguage> = {
  '.rs': 'rust',
  '.c': 'c',
  '.h': 'c',
  '.cpp': 'cpp',
  '.cc': 'cpp',
  '.cxx': 'cpp',
  '.hpp': 'cpp',
  '.java': 'java'
};

/**
 * Detect language from file path
 */
export function detectLanguage(filePath: string): SupportedLanguage | undefined {
  const ext = path.extname(filePath).toLowerCase();
  return EXTENSION_MAP[ext];
}

/**
 * Check if file is supported
 */
export function isSupportedFile(filePath: string): boolean {
  return detectLanguage(filePath) !== undefined;
}

/**
 * Get human-readable language name
 */
export function getLanguageDisplayName(lang: SupportedLanguage): string {
  const names: Record<SupportedLanguage, string> = {
    'rust': 'Rust',
    'c': 'C',
    'cpp': 'C++',
    'java': 'Java'
  };
  return names[lang];
}

/**
 * Get tree-sitter parser name
 */
export function getParserName(lang: SupportedLanguage): string {
  const parsers: Record<SupportedLanguage, string> = {
    'rust': 'tree-sitter-rust',
    'c': 'tree-sitter-c',
    'cpp': 'tree-sitter-cpp',
    'java': 'tree-sitter-java'
  };
  return parsers[lang];
}
