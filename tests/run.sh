#!/bin/sh
# macOS에 들어 있는 자바스크립트 엔진으로 계산 로직을 테스트하고, 버전 갱신을 빠뜨리지 않았는지 확인한다.
cd "$(dirname "$0")/.." || exit 1
/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc js/core.js tests/core.test.js || exit 1
tools/stamp.sh --check
