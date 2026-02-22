#!/bin/bash
# Build SQLiteGraph CLI binaries for bundling in Voyager extension
#
# Usage: ./scripts/build-binaries.sh (linux|windows|all)

set -e

PLATFORM="${1:-all}"
PROJECTS_ROOT="/home/feanor/Projects/voyager"
BINARIES_DIR="$PROJECTS_ROOT/binaries"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

log_info() {
    echo -e "${GREEN}[INFO]${NC} $1"
}

log_warn() {
    echo -e "${YELLOW}[WARN]${NC} $1"
}

log_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# Build a single tool for a specific platform
build_tool() {
    local tool=$1
    local platform=$2

    local tool_path="/home/feanor/Projects/$tool"

    if [ ! -d "$tool_path" ]; then
        log_error "Tool directory not found: $tool_path"
        return 1
    fi

    log_info "Building $tool for $platform..."

    cd "$tool_path"

    local output_dir="$BINARIES_DIR/$platform"
    mkdir -p "$output_dir"

    if [ "$platform" = "windows" ]; then
        # Windows build with mingw cross-compiler
        # Uses x86_64-pc-windows-gnu target for maximum compatibility
        if [ "$tool" = "magellan" ]; then
            # Magellan needs both sqlite-backend and windows features
            cargo build --release --target x86_64-pc-windows-gnu --features "sqlite-backend,windows"
        else
            # Other tools use windows feature
            cargo build --release --target x86_64-pc-windows-gnu --features "windows"
        fi
        cp "target/x86_64-pc-windows-gnu/release/${tool}.exe" "$output_dir/" 2>/dev/null || true
    else
        # Linux/Unix build
        cargo build --release
        cp "target/release/$tool" "$output_dir/" 2>/dev/null || true
    fi

    if [ "$platform" = "windows" ]; then
        if [ -f "$output_dir/${tool}.exe" ]; then
            log_info "✓ Built ${tool}.exe for $platform"
        else
            log_error "✗ Failed to build ${tool}.exe"
            return 1
        fi
    else
        if [ -f "$output_dir/$tool" ]; then
            log_info "✓ Built $tool for $platform"
        else
            log_error "✗ Failed to build $tool"
            return 1
        fi
    fi
}

build_platform() {
    local platform=$1

    log_info "========================================"
    log_info "Building binaries for $platform"
    log_info "========================================"

    build_tool "magellan" "$platform"
    build_tool "llmgrep" "$platform"
    build_tool "mirage" "$platform"
    build_tool "splice" "$platform"

    log_info "========================================"
    log_info "✓ All binaries built for $platform"
    log_info "========================================"
    echo ""
}

# Main
case "$PLATFORM" in
    linux)
        build_platform "linux"
        ;;
    windows)
        build_platform "windows"
        ;;
    all)
        build_platform "linux"
        build_platform "windows"
        ;;
    *)
        log_error "Unknown platform: $PLATFORM"
        log_error "Usage: $0 (linux|windows|all)"
        exit 1
        ;;
esac

log_info "Binaries are ready in: $BINARIES_DIR"
