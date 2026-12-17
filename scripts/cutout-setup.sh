#!/usr/bin/env bash
# Sets up the cutout service (services/cutout) in a Google project and deploys the code of this checkout.
# Safe to run again. Run it with a Google account that owns the project.
#
#   scripts/cutout-setup.sh <dev|prod> <service account of the app>
#
# The app account is FIREBASE_CLIENT_EMAIL of that environment. REGION (default europe-west4) is the region of
# the shop. For prod the script lists the changes first and asks for the project name.
#
# On prod it also creates the Cloud Build trigger on the branch `production` and the secret CUTOUT_SERVICE_URL.
# The GitHub repository must already be connected in Cloud Build (2nd gen), in the same region.
set -euo pipefail

usage() {
  echo "Usage: scripts/cutout-setup.sh <dev|prod> <service account of the app>" >&2
  exit 1
}

[[ $# -eq 2 ]] || usage
environment=$1
app_account=$2
case $environment in
  dev) project=kama-obuwie-ap ;;
  prod) project=kama-obuwie-prod ;;
  *) usage ;;
esac
region=${REGION:-europe-west4}

repository=cutout
service=cutout
runtime_account=cutout-run@$project.iam.gserviceaccount.com
build_account=cutout-build@$project.iam.gserviceaccount.com
source_bucket=${project}_cloudbuild
# Its own private bucket, apart from the files of the app.
model_bucket=$project-cutout-model
model_object=ben3-65375e59.onnx
# The same as in services/cutout/Dockerfile.
model_url=https://huggingface.co/PramaLLC/BEN3/resolve/65375e59851e9ce58ca5033bfa44f4ff75aa00d5/ben3.onnx
model_sha256=a8aee342cb7742e95cf1a3251201608e0978701c6ddc39598ca1b6fce7ccd4f3

cd "$(dirname "$0")/.."

# Every call names the project: the default project of gcloud is never used.
gc() { gcloud "$@" --project "$project"; }

step() { printf '\n== %s\n' "$*"; }

# A new account is not visible to IAM at once.
retry() {
  local attempt
  for attempt in 1 2 3 4 5; do
    "$@" && return 0
    echo "Attempt $attempt failed, trying again in 15 s..." >&2
    sleep 15
  done
  "$@"
}

# The name is checked first: "describe" would also find an account of another project.
[[ $app_account == *@$project.iam.gserviceaccount.com ]] &&
  gc iam service-accounts describe "$app_account" >/dev/null ||
  { echo "$app_account is not a service account of $project." >&2; exit 1; }

if [[ $environment == prod ]]; then
  cat <<EOF
Project: $project, region: $region

Changes:
  - enable APIs: Cloud Run, Cloud Build, Artifact Registry, IAM, Logging, Storage, Secret Manager
  - image repository "$repository" (keeps the 3 newest versions)
  - service accounts cutout-run (no roles) and cutout-build (builds and deploys only this service)
  - build and deploy the service "$service" from THIS checkout (not from the branch production); for the first
    deployment cutout-build gets roles/run.developer on the whole project, then only on this service
  - $app_account may call the service
  - private bucket $model_bucket with a backup copy of the model, bucket $source_bucket for build sources
  - Cloud Build trigger "cutout" on ^production$
  - secret CUTOUT_SERVICE_URL with the same access as AI_GATEWAY_API_KEY

Cloud Run services there now. Check that the region above is the region of the shop:
EOF
  gc run services list
  read -r -p "Type the project name to continue: " typed
  [[ $typed == "$project" ]] || { echo "Stopped, nothing changed."; exit 1; }
fi

step "APIs"
gc services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com \
  iam.googleapis.com logging.googleapis.com storage.googleapis.com secretmanager.googleapis.com

step "Image repository"
gc artifacts repositories describe "$repository" --location "$region" >/dev/null 2>&1 ||
  gc artifacts repositories create "$repository" --location "$region" --repository-format docker \
    --description "Images of the cutout service"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cat >"$work/cleanup.json" <<'EOF'
[
  { "name": "delete-old", "action": { "type": "Delete" }, "condition": { "tagState": "any" } },
  { "name": "keep-last-3", "action": { "type": "Keep" }, "mostRecentVersions": { "keepCount": 3 } }
]
EOF
gc artifacts repositories set-cleanup-policies "$repository" --location "$region" \
  --policy "$work/cleanup.json" --no-dry-run >/dev/null

step "Service accounts"
new_account=
ensure_account() { # <name> <display name>
  gc iam service-accounts describe "$1@$project.iam.gserviceaccount.com" >/dev/null 2>&1 && return 0
  gc iam service-accounts create "$1" --display-name "$2"
  new_account=1
}
ensure_account cutout-run "cutout service (no roles)"
ensure_account cutout-build "cutout build and deploy"

step "Roles of the build account"
gc storage buckets describe "gs://$source_bucket" >/dev/null 2>&1 ||
  gc storage buckets create "gs://$source_bucket" --location "$region" --uniform-bucket-level-access \
    --public-access-prevention
retry gc storage buckets add-iam-policy-binding "gs://$source_bucket" \
  --member "serviceAccount:$build_account" --role roles/storage.objectViewer >/dev/null
retry gc projects add-iam-policy-binding "$project" --member "serviceAccount:$build_account" \
  --role roles/logging.logWriter --condition None >/dev/null
retry gc artifacts repositories add-iam-policy-binding "$repository" --location "$region" \
  --member "serviceAccount:$build_account" --role roles/artifactregistry.writer >/dev/null
retry gc iam service-accounts add-iam-policy-binding "$runtime_account" \
  --member "serviceAccount:$build_account" --role roles/iam.serviceAccountUser >/dev/null
# Only a service that exists can carry its own role, so the first deployment needs it on the project.
if ! gc run services describe "$service" --region "$region" >/dev/null 2>&1; then
  retry gc projects add-iam-policy-binding "$project" --member "serviceAccount:$build_account" \
    --role roles/run.developer --condition None >/dev/null
  new_account=1
fi
if [[ $new_account ]]; then
  echo "Waiting 60 s for the new roles to take effect..."
  sleep 60
fi

step "Build and deploy (several minutes; the log is in Cloud Build)"
gc builds submit . \
  --config services/cutout/cloudbuild.yaml \
  --ignore-file services/cutout/.gcloudignore \
  --gcs-source-staging-dir "gs://$source_bucket/source" \
  --service-account "projects/$project/serviceAccounts/$build_account" \
  --substitutions "_REGION=$region"

step "Narrow the role of the build account to this service"
retry gc run services add-iam-policy-binding "$service" --region "$region" \
  --member "serviceAccount:$build_account" --role roles/run.developer >/dev/null
on_project=$(gc projects get-iam-policy "$project" --flatten "bindings[].members" \
  --filter "bindings.role=roles/run.developer AND bindings.members=serviceAccount:$build_account" \
  --format "value(bindings.role)")
if [[ $on_project ]]; then
  gc projects remove-iam-policy-binding "$project" --member "serviceAccount:$build_account" \
    --role roles/run.developer --condition None >/dev/null
fi

step "The app may call the service"
gc run services add-iam-policy-binding "$service" --region "$region" \
  --member "serviceAccount:$app_account" --role roles/run.invoker >/dev/null

step "Backup copy of the model"
gc storage buckets describe "gs://$model_bucket" >/dev/null 2>&1 ||
  gc storage buckets create "gs://$model_bucket" --location "$region" --uniform-bucket-level-access \
    --public-access-prevention
object=gs://$model_bucket/$model_object
stored=$(gc storage objects describe "$object" --format "value(custom_fields.sha256)" 2>/dev/null || true)
if [[ $stored == "$model_sha256" ]]; then
  echo "Already there: $object"
else
  # Streamed from Hugging Face to Storage, the checksum computed on the way.
  mkfifo "$work/stream"
  sha256sum <"$work/stream" >"$work/sha256" &
  hasher=$!
  curl -fsSL "$model_url" | tee "$work/stream" | gc storage cp - "$object"
  wait "$hasher"
  if [[ $(cut -d' ' -f1 "$work/sha256") != "$model_sha256" ]]; then
    gc storage rm "$object"
    echo "The downloaded model has a wrong checksum." >&2
    exit 1
  fi
  gc storage objects update "$object" --custom-metadata "sha256=$model_sha256" >/dev/null
fi
for address in "https://storage.googleapis.com/$model_bucket/$model_object" \
  "https://firebasestorage.googleapis.com/v0/b/$model_bucket/o/$model_object?alt=media"; do
  # One byte is enough to know.
  status=$(curl -s -o /dev/null -w '%{http_code}' -r 0-0 "$address")
  if [[ $status == 200 || $status == 206 ]]; then
    echo "The model is public at $address" >&2
    exit 1
  fi
  echo "Not public ($status): $address"
done

url=$(gc run services describe "$service" --region "$region" --format "value(status.url)")

if [[ $environment == prod ]]; then
  step "Trigger on the branch production"
  if gc builds triggers describe cutout --region "$region" >/dev/null 2>&1; then
    echo "Already there."
  else
    # owner/name of the origin, to find the same repository among the connected ones.
    origin=$(git remote get-url origin | sed -E 's#^.*github\.com[:/]##; s#\.git$##')
    connected=
    for connection in $(gc builds connections list --region "$region" --format "value(name.basename())"); do
      connected=$(gc builds repositories list --connection "$connection" --region "$region" \
        --format "value(name,remoteUri)" |
        awk -v uri="https://github.com/$origin.git" 'tolower($2) == tolower(uri) { print $1; exit }')
      # The list gives the short name, and the trigger needs the full one.
      [[ $connected ]] && connected="projects/$project/locations/$region/connections/$connection/repositories/${connected##*/}" && break
    done
    if [[ ! $connected ]]; then
      echo "The repository $origin is not connected in Cloud Build, region $region." >&2
      echo "Connect it (console: Cloud Build, Repositories, 2nd gen) and run this script again." >&2
      exit 1
    fi
    gc builds triggers create github --name cutout --region "$region" --repository "$connected" \
      --branch-pattern '^production$' --build-config services/cutout/cloudbuild.yaml \
      --included-files 'services/cutout/**,src/lib/photoFormat.ts' \
      --service-account "projects/$project/serviceAccounts/$build_account" \
      --substitutions "_REGION=$region"
  fi

  step "Secret CUTOUT_SERVICE_URL"
  gc secrets describe CUTOUT_SERVICE_URL >/dev/null 2>&1 ||
    gc secrets create CUTOUT_SERVICE_URL --replication-policy automatic
  current=$(gc secrets versions access latest --secret CUTOUT_SERVICE_URL 2>/dev/null || true)
  [[ $current == "$url" ]] ||
    printf %s "$url" | gc secrets versions add CUTOUT_SERVICE_URL --data-file -
  bindings=$(gc secrets get-iam-policy AI_GATEWAY_API_KEY --flatten "bindings[].members" \
    --format "value(bindings.role,bindings.members)")
  if [[ ! $bindings ]]; then
    echo "AI_GATEWAY_API_KEY has no access to copy. Grant it with:" >&2
    echo "firebase apphosting:secrets:grantaccess CUTOUT_SERVICE_URL --project $project" >&2
    exit 1
  fi
  while read -r role member; do
    gc secrets add-iam-policy-binding CUTOUT_SERVICE_URL --role "$role" --member "$member" </dev/null >/dev/null
  done <<<"$bindings"
  echo "CUTOUT_SERVICE_URL exists and has the access of AI_GATEWAY_API_KEY:"
  gc secrets get-iam-policy CUTOUT_SERVICE_URL --flatten "bindings[].members" \
    --format "value(bindings.role,bindings.members)"
fi

step "Done"
echo "Service: $url"
if [[ $environment == dev ]]; then
  echo "Left to do: CUTOUT_SERVICE_URL=$url in .env.dev of the main checkout (and in apphosting.yaml of dev-testing)."
else
  echo "Left to do: push to production together with the new listing, then check one import."
fi
