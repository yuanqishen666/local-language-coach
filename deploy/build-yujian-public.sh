#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(cd -- "$SCRIPT_DIR/.." && pwd)"
ARCHIVE="${1:-$SCRIPT_DIR/yujian-public-correct.tar.gz}"
PUBLIC_ORIGIN="${VITE_PUBLIC_ORIGIN:-https://school-work.cn}"
BETA_URL="${VITE_BETA_URL:-/yujian/pro}"
PUBLIC_BASE="${YUJIAN_PUBLIC_BASE:-/yujian/}"

command -v pnpm >/dev/null || { echo '未找到 pnpm' >&2; exit 1; }
command -v tar >/dev/null || { echo '未找到 tar' >&2; exit 1; }

cd "$PROJECT_DIR"
VITE_PUBLIC_ORIGIN="$PUBLIC_ORIGIN" VITE_BETA_URL="$BETA_URL" \
  pnpm exec vite build --config vite.web.config.ts --base="$PUBLIC_BASE"

PRIVACY_PAGE="$PROJECT_DIR/dist/site/zh/privacy/index.html"
test -f "$PROJECT_DIR/dist/site/index.html"
test -f "$PRIVACY_PAGE"
grep -Fq '[data-public] > header { display: flex' "$PRIVACY_PAGE"
grep -Fq '/data/app.db' "$PRIVACY_PAGE"
grep -Fq 'GitHub 源码' "$PRIVACY_PAGE"

mkdir -p "$(dirname -- "$ARCHIVE")"
COPYFILE_DISABLE=1 tar --no-xattrs -czf "$ARCHIVE" -C "$PROJECT_DIR/dist/site" .

if command -v sha256sum >/dev/null; then
  CHECKSUM="$(sha256sum "$ARCHIVE" | awk '{print $1}')"
else
  CHECKSUM="$(shasum -a 256 "$ARCHIVE" | awk '{print $1}')"
fi

printf '压缩包：%s\nSHA-256：%s\n' "$ARCHIVE" "$CHECKSUM"
