#!/bin/bash
# Build SQLiteGraph CLI binaries for Windows and test with Wine
#
# Usage: ./scripts/build-and-test-windows.sh [test|build|all]
#   build - Build Windows binaries only
#   test  - Test existing Windows binaries with Wine
#   all   - Build and test (default)

set -e

MODE="${1:-all}"
PROJECTS_ROOT="/home/feanor/Projects"
BINARIES_DIR="$PROJECTS_ROOT/voyager/binaries"
WINDOWS_DIR="$BINARIES_DIR/windows"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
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

log_test() {
    echo -e "${BLUE}[TEST]${NC} $1"
}

# Check if mingw is installed
check_mingw() {
    if ! command -v x86_64-w64-mingw32-gcc &> /dev/null; then
        log_error "MinGW cross-compiler not found"
        log_info "Install with: sudo pacman -S mingw-w64-gcc"
        exit 1
    fi
    log_info "MinGW cross-compiler found"
}

# Check if Wine is installed
check_wine() {
    if ! command -v wine &> /dev/null; then
        log_warn "Wine not found - tests will be skipped"
        log_info "Install with: sudo pacman -S wine"
        return 1
    fi
    log_info "Wine found: $(wine --version)"
    return 0
}

# Build a single tool for Windows
build_tool() {
    local tool=$1
    local tool_path="$PROJECTS_ROOT/$tool"

    if [ ! -d "$tool_path" ]; then
        log_error "Tool directory not found: $tool_path"
        return 1
    fi

    log_info "Building $tool for Windows (x86_64-pc-windows-gnu)..."

    cd "$tool_path"

    # Clean previous Windows build
    cargo clean --target x86_64-pc-windows-gnu 2>/dev/null || true

    # Build for Windows with mingw
    # The windows feature flag enables Windows-specific code paths
    if [ "$tool" = "magellan" ]; then
        # Magellan needs explicit windows feature
        cargo build --release --target x86_64-pc-windows-gnu --features "sqlite-backend,windows" 2>&1
    else
        # Other tools have windows feature
        cargo build --release --target x86_64-pc-windows-gnu --features "windows" 2>&1
    fi

    # Copy binary to voyager binaries directory
    mkdir -p "$WINDOWS_DIR"
    local binary_name="${tool}.exe"
    local source_path="target/x86_64-pc-windows-gnu/release/${binary_name}"
    
    if [ -f "$source_path" ]; then
        cp "$source_path" "$WINDOWS_DIR/"
        log_info "✓ Built $tool.exe for Windows ($(du -h "$WINDOWS_DIR/$binary_name" | cut -f1))"
    else
        log_error "Build succeeded but binary not found: $source_path"
        return 1
    fi
}

# Test a Windows binary with Wine
test_tool() {
    local tool=$1
    local binary_path="$WINDOWS_DIR/${tool}.exe"

    if [ ! -f "$binary_path" ]; then
        log_warn "Binary not found: $binary_path"
        return 1
    fi

    log_test "Testing $tool.exe with Wine..."

    # Test --version
    if WINEDEBUG=-all wine "$binary_path" --version 2>&1 | grep -E "[0-9]+\.[0-9]+\.[0-9]+" > /dev/null; then
        local version=$(WINEDEBUG=-all wine "$binary_path" --version 2>&1 | head -1)
        log_info "✓ $tool.exe --version works: $version"
    else
        log_error "✗ $tool.exe --version failed"
        return 1
    fi

    # Test --help
    if WINEDEBUG=-all wine "$binary_path" --help 2>&1 | grep -i "usage\|help\|command" > /dev/null; then
        log_info "✓ $tool.exe --help works"
    else
        log_warn "✗ $tool.exe --help may have issues"
    fi

    return 0
}

# Build all tools
build_all() {
    log_info "========================================"
    log_info "Building Windows Binaries"
    log_info "Target: x86_64-pc-windows-gnu"
    log_info "========================================"
    echo ""

    check_mingw

    mkdir -p "$WINDOWS_DIR"

    local tools=("magellan" "llmgrep" "mirage" "splice")
    local failed=()

    for tool in "${tools[@]}"; do
        if ! build_tool "$tool"; then
            failed+=("$tool")
        fi
        echo ""
    done

    log_info "========================================"
    if [ ${#failed[@]} -eq 0 ]; then
        log_info "✓ All Windows binaries built successfully"
        log_info "Location: $WINDOWS_DIR"
        ls -lh "$WINDOWS_DIR/"
    else
        log_error "✗ Failed to build: ${failed[*]}"
        exit 1
    fi
    log_info "========================================"
}

# Test all tools with Wine
test_all() {
    log_info "========================================"
    log_info "Testing Windows Binaries with Wine"
    log_info "========================================"
    echo ""

    if ! check_wine; then
        log_warn "Skipping tests - Wine not available"
        return 0
    fi

    # Initialize Wine prefix if needed
    if [ ! -d "$HOME/.wine" ]; then
        log_info "Initializing Wine prefix..."
        WINEDEBUG=-all wine --version > /dev/null 2>&1
    fi

    local tools=("magellan" "llmgrep" "mirage" "splice")
    local failed=()

    for tool in "${tools[@]}"; do
        if ! test_tool "$tool"; then
            failed+=("$tool")
        fi
        echo ""
    done

    log_info "========================================"
    if [ ${#failed[@]} -eq 0 ]; then
        log_info "✓ All Windows binaries passed Wine tests"
    else
        log_error "✗ Tests failed for: ${failed[*]}"
        exit 1
    fi
    log_info "========================================"
}

# Main
case "$MODE" in
    build)
        build_all
        ;;
    test)
        test_all
        ;;
    all)
        build_all
        echo ""
        test_all
        ;;
    *)
        echo "Usage: $0 [build|test|all]"
        echo "  build - Build Windows binaries only"
        echo "  test  - Test with Wine only"
        echo "  all   - Build and test (default)"
        exit 1
        ;;
esac
