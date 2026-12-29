#!/bin/sh
# index.html, css, js의 내용으로 버전을 만들어 index.html에 적는다.
# tools/stamp.sh          버전 갱신
# tools/stamp.sh --check  갱신을 빠뜨렸으면 실패
cd "$(dirname "$0")/.." || exit 1
plain() { sed -E -e 's/ data-version="[^"]*"//' -e 's/\?v=[0-9a-f]+//g' index.html; }
v=$( { plain; cat css/*.css js/*.js; } | shasum | cut -c1-8)
new=$(plain | sed -E -e "s/<html /<html data-version=\"$v\" /" -e "s/(href|src)=\"((css|js)\/[^\"]+)\"/\1=\"\2?v=$v\"/")
if [ "$1" = "--check" ]; then
  [ "$new" = "$(cat index.html)" ] && echo "버전 확인: $v" && exit 0
  echo "버전이 갱신되지 않았어요. tools/stamp.sh를 실행하세요."; exit 1
fi
printf '%s\n' "$new" > index.html
echo "버전: $v"
