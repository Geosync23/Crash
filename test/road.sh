#!/bin/bash
# all headless checks of the highway, side by side
cd "$(dirname "$0")/.."; r=0; p=()
node test/road.mjs quiet 3 4 & p+=($!); { node test/road.mjs brake && node test/road.mjs sides; } & p+=($!); node test/road.mjs pile ${1:-1} ${2:-4} & p+=($!); node test/road.mjs pile ${3:-5} ${4:-8} & p+=($!)
for q in "${p[@]}"; do wait $q || r=1; done; exit $r
