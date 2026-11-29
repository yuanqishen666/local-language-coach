#!/usr/bin/env bash
set -euo pipefail

ARCHIVE="${1:-/root/yujian-public-correct.tar.gz}"
EXPECTED_SHA256="${2:-}"
LIVE_DIR="${YUJIAN_LIVE_DIR:-/usr/yujian/.public-GiJXX5fN/yujian}"
VERIFY_URL="${YUJIAN_VERIFY_URL:-https://school-work.cn/yujian/zh/privacy/}"

test -n "$EXPECTED_SHA256" || {
  echo '用法：deploy-yujian-public.sh <压缩包> <SHA-256>' >&2
  exit 2
}
test -f "$ARCHIVE" || { echo "找不到压缩包：$ARCHIVE" >&2; exit 1; }

printf '%s  %s\n' "$EXPECTED_SHA256" "$ARCHIVE" | sha256sum -c -
tar -tzf "$ARCHIVE" | grep -Fx './index.html' >/dev/null
tar -tzf "$ARCHIVE" | grep -Fx './privacy/index.html' >/dev/null

mkdir -p "$LIVE_DIR"
tar -xzf "$ARCHIVE" -C "$LIVE_DIR"

test -f "$LIVE_DIR/index.html"
test -f "$LIVE_DIR/privacy/index.html"
grep -Fq '/data/app.db' "$LIVE_DIR/zh/privacy/index.html"
grep -Fq 'GitHub 源码' "$LIVE_DIR/zh/privacy/index.html"

ONLINE_PAGE="$(curl -fsS "${VERIFY_URL}?release=$(date +%s)")"
grep -Fq '/data/app.db' <<<"$ONLINE_PAGE"
echo '部署成功，线上页面验证通过。'
