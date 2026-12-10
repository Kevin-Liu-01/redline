#!/bin/zsh
# Builds Redline.app into mac/build: the Swift app, the Python engine and the web viewer it hosts.
# Usage: mac/build.sh [--debug] [--dmg]
#   --debug  a debug build for this Mac only
#   --dmg    also write mac/build/Redline.dmg, the file the site's download button points at (attach it to a GitHub release)
set -euo pipefail
here=${0:A:h}
src=${here:h}/src/redline
config=release
dmg=false
for a in "$@"; do
  case $a in
    --debug) config=debug ;;
    --dmg) dmg=true ;;
    *) echo "unknown option $a" >&2; exit 2 ;;
  esac
done

# Release builds run on Apple silicon and Intel, and keep this Mac's paths out of the binary.
arch=()
[[ $config == release ]] && arch=(--arch arm64 --arch x86_64 -Xswiftc -file-prefix-map -Xswiftc ${here}=.)
swift build -c $config ${arch[@]} --package-path $here
bin=$(swift build -c $config ${arch[@]} --package-path $here --show-bin-path)/Redline

app=$here/build/Redline.app
rm -rf $app
mkdir -p $app/Contents/MacOS $app/Contents/Resources/engine
cp $bin $app/Contents/MacOS/Redline
[[ $config == release ]] && strip -S -x $app/Contents/MacOS/Redline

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

# The disk image opens on the app beside an Applications link, so installing is one drag.
if $dmg; then
  stage=$here/build/dmg
  rm -rf $stage $here/build/Redline.dmg
  mkdir -p $stage
  cp -R $app $stage/
  ln -s /Applications $stage/Applications
  hdiutil create -quiet -volname Redline -srcfolder $stage -fs HFS+ -format UDZO -imagekey zlib-level=9 -ov $here/build/Redline.dmg
  rm -rf $stage
  echo "wrote $here/build/Redline.dmg ($(du -h $here/build/Redline.dmg | cut -f1))"
fi
