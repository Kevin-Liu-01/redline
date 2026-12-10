#!/bin/zsh
# Builds Redline.app into mac/build: the Swift app, the Python engine and the web viewer it hosts.
# Usage: mac/build.sh [--debug] [--zip]
#   --debug  a debug build for this Mac only
#   --zip    also write mac/build/Redline.zip, the file the site's download button points at (attach it to a GitHub release)
set -euo pipefail
here=${0:A:h}
src=${here:h}/src/redline
config=release
zip=false
for a in "$@"; do
  case $a in
    --debug) config=debug ;;
    --zip) zip=true ;;
    *) echo "unknown option $a" >&2; exit 2 ;;
  esac
done

# Release builds run on Apple silicon and Intel.
arch=()
[[ $config == release ]] && arch=(--arch arm64 --arch x86_64)
swift build -c $config ${arch[@]} --package-path $here
bin=$(swift build -c $config ${arch[@]} --package-path $here --show-bin-path)/Redline

app=$here/build/Redline.app
rm -rf $app
mkdir -p $app/Contents/MacOS $app/Contents/Resources/engine
cp $bin $app/Contents/MacOS/Redline

version=$(sed -n 's/^version = "\(.*\)"/\1/p' ${here:h}/pyproject.toml)
sed "s/@VERSION@/$version/g" $here/Info.plist > $app/Contents/Info.plist

rsync -a --exclude __pycache__ --exclude site $src $app/Contents/Resources/engine/
/opt/homebrew/bin/python3 $here/scripts/viewer.py $app/Contents/Resources/viewer 2>/dev/null || python3 $here/scripts/viewer.py $app/Contents/Resources/viewer

iconset=$here/build/AppIcon.iconset
if [[ ! -f $here/build/AppIcon.icns || $here/scripts/icon.swift -nt $here/build/AppIcon.icns ]]; then
  rm -rf $iconset
  swift $here/scripts/icon.swift $iconset
  iconutil -c icns $iconset -o $here/build/AppIcon.icns
  rm -rf $iconset
fi
cp $here/build/AppIcon.icns $app/Contents/Resources/AppIcon.icns

codesign --force --deep --sign - $app >/dev/null
echo "built $app"

if $zip; then
  rm -f $here/build/Redline.zip
  ditto -c -k --keepParent $app $here/build/Redline.zip
  echo "zipped $here/build/Redline.zip ($(du -h $here/build/Redline.zip | cut -f1))"
fi
