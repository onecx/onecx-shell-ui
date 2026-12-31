#!/bin/bash

# Define source paths
PRELOADER_PATHS=(
  "./pre_loaders/angular-18/dist/onecx-angular-18-loader"
  "./pre_loaders/angular-19/dist/onecx-angular-19-loader"
  "./pre_loaders/angular-20/dist/onecx-angular-20-loader"
  "./pre_loaders/angular-21/dist/onecx-angular-21-loader"
  "./pre_loaders/angular-22/dist/onecx-angular-22-loader"
  "./pre_loaders/react-19/dist/onecx-react-19-loader"
)

# Names given as arguments (e.g. angular-18) limit the copy to these preloaders
if [ $# -gt 0 ]; then
  PRELOADER_PATHS=()
  for name in "$@"; do
    PRELOADER_PATHS+=("./pre_loaders/$name/dist/onecx-$name-loader")
  done
fi

# Define destination base path
SHELL_DIST_PRELOADERS_PATH="./dist/onecx-shell-ui/pre_loaders"

# Function to copy a preloader into its own content folder
copy_preloader() {
  local src="$1"
  local name
  name=$(basename "$src")
  local dest="$SHELL_DIST_PRELOADERS_PATH/$name"

  if [ -d "$src" ]; then
    rm -rf "$dest"
    mkdir -p "$dest"
    cp -r "$src/"* "$dest/"
    echo "Copied $name to $dest"
  else
    echo "Error: Source path $src does not exist." >&2
    FAILED=1
  fi
}

FAILED=0

# Loop through all defined paths
for path in "${PRELOADER_PATHS[@]}"; do
  copy_preloader "$path"
done

if [ "$FAILED" -ne 0 ]; then
  exit 1
fi

echo "All preloaders copied to shell dist."
