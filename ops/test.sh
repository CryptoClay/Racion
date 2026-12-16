#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
python -m unittest discover -s tests -v
node tests/check-offers.mjs
node tests/check-v2.cjs
node tests/check-kitchen.cjs
node tests/check-studio.cjs
node tests/check-photos.cjs
node scripts/check-plans.cjs
node tests/check-accounts.cjs
