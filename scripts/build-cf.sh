#!/bin/sh
# Cloudflare Pages build for palyazati-ertesito.hu
#   Build command:     sh scripts/build-cf.sh
#   Output directory:  dist
#
# The site lives in aipalyazo/ in the repo (the folder name is historical) but
# is served from the domain root. Every old /aipalyazo/... address keeps
# working through a permanent (301) redirect to the same page at the root.
#
# Search engines: the site stays "noindex" until the project's environment
# variable PE_INDEX is set to 1 in Cloudflare Pages (Settings → Variables).
set -eu

rm -rf dist
mkdir -p dist
cp -R aipalyazo/. dist/
cp robots.txt llms.txt e98c152f1d6c05ecdc5365c6edd85ec6.txt dist/
mkdir -p dist/tenderpilot && cp tenderpilot/index.html dist/tenderpilot/

# Working files that must not be public
rm -f dist/SECURITY-HEADERS.md dist/titles-hu.json dist/grants-status.json

cat > dist/_redirects <<'EOF'
/aipalyazo        /         301
/aipalyazo/       /         301
/aipalyazo/*      /:splat   301
EOF

# Caching: CSS/JS are referenced with ?v=rNN, which is
# bumped on every release, so a week of caching is safe and saves the
# revalidation round-trips. Data JSON and HTML keep the default (revalidate).
printf '%s\n' '/assets/*' '  Cache-Control: public, max-age=604800' '/lib/*' '  Cache-Control: public, max-age=604800' > dist/_headers

if [ "${PE_INDEX:-0}" != "1" ]; then
  printf '/*\n  X-Robots-Tag: noindex\n' >> dist/_headers
fi

echo "build-cf: $(find dist -type f | wc -l | tr -d ' ') files, index=${PE_INDEX:-0}"
