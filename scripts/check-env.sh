#!/usr/bin/env bash
set -uo pipefail

errors=0

pass() {
  printf 'OK   %s\n' "$*"
}

fail() {
  printf 'FAIL %s\n' "$*" >&2
  errors=$((errors + 1))
}

check_command() {
  local command_name="$1"
  local install_hint="$2"
  local version_output

  if ! command -v "$command_name" >/dev/null 2>&1; then
    fail "$command_name is not installed. $install_hint"
    return
  fi

  if version_output="$($command_name -version 2>/dev/null | head -n 1)" && [[ -n "$version_output" ]]; then
    pass "$command_name: $version_output"
  elif version_output="$($command_name --version 2>/dev/null | head -n 1)" && [[ -n "$version_output" ]]; then
    pass "$command_name: $version_output"
  else
    fail "$command_name was found but its version could not be read."
  fi
}

check_node() {
  local version major

  if ! command -v node >/dev/null 2>&1; then
    fail "node is not installed. Install Node.js 22 or newer: https://nodejs.org/"
    return
  fi

  version="$(node --version 2>/dev/null || true)"
  major="${version#v}"
  major="${major%%.*}"

  if [[ "$major" =~ ^[0-9]+$ ]] && ((major >= 22)); then
    pass "node: $version"
  else
    fail "node: ${version:-unknown version}; Node.js 22 or newer is required."
  fi
}

echo "Checking auto-motion prerequisites..."
check_command codex "Install Codex CLI: https://developers.openai.com/codex/cli"
check_command claude "Install Claude Code: https://docs.anthropic.com/en/docs/claude-code"
check_node
check_command ffmpeg "Install FFmpeg: https://ffmpeg.org/download.html"
check_command ffprobe "FFprobe is normally included with FFmpeg."
check_command jq "Install jq: https://jqlang.github.io/jq/download/"

if ((errors > 0)); then
  printf '\nEnvironment check failed with %d problem(s).\n' "$errors" >&2
  exit 1
fi

echo
echo "Environment check passed. Make sure Codex CLI and Claude Code are authenticated before running auto-motion."
