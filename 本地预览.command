#!/bin/zsh
cd "$(dirname "$0")" || exit 1
echo "本地预览地址：http://localhost:8000"
echo "按 Ctrl+C 停止服务"
python3 -m http.server 8000
