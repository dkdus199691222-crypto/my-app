#!/bin/sh
# macOS에 들어 있는 자바스크립트 엔진으로 계산 로직을 테스트한다.
cd "$(dirname "$0")/.." || exit 1
exec /System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc js/core.js tests/core.test.js
