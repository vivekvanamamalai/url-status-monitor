#!/bin/bash
# Run on EC2 as root (sudo). Expects /tmp/orchestrator_agent.zip and /tmp/poet-ca.crt, /tmp/poet-ca.key.
# Optional: /tmp/.env to base .env on (paths will be overwritten for certs).

set -e
INSTALL_DIR=/opt/orchestrator
CERTS_DIR=$INSTALL_DIR/certs
ZIP=/tmp/orchestrator_agent.zip
CERT_SRC=/tmp/poet-ca.crt
KEY_SRC=/tmp/poet-ca.key

echo "Creating $INSTALL_DIR and $CERTS_DIR..."
mkdir -p "$INSTALL_DIR" "$CERTS_DIR"

echo "Unzipping orchestrator_agent to $INSTALL_DIR..."
if [ ! -f "$ZIP" ]; then
  echo "Missing $ZIP. Copy it with scp first."
  exit 1
fi
unzip -o -q "$ZIP" -d "$INSTALL_DIR"

echo "Installing certificates..."
if [ -f "$CERT_SRC" ]; then
  cp "$CERT_SRC" "$CERTS_DIR/poet-ca.crt"
  chmod 644 "$CERTS_DIR/poet-ca.crt"
else
  echo "Warning: $CERT_SRC not found. Copy cert with scp."
fi
if [ -f "$KEY_SRC" ]; then
  cp "$KEY_SRC" "$CERTS_DIR/poet-ca.key"
  chmod 600 "$CERTS_DIR/poet-ca.key"
else
  echo "Warning: $KEY_SRC not found. Copy key with scp."
fi

echo "Creating .env with EC2 paths..."
ENV_FILE=$INSTALL_DIR/.env
cat > "$ENV_FILE" << 'ENVEOF'
# Orchestrator Agent - EC2
A2A_CERT_PATH=/opt/orchestrator/certs/poet-ca.crt
A2A_KEY_PATH=/opt/orchestrator/certs/poet-ca.key
A2A_CLIENT_ID=orchestrator.client.com
ORCHESTRATOR_HOST=0.0.0.0
ORCHESTRATOR_PORT=9999
ENVEOF
# If /tmp/.env exists, append any extra vars (e.g. BEDROCK) but keep our paths
if [ -f /tmp/.env ]; then
  grep -E '^[A-Za-z_][A-Za-z0-9_]*=' /tmp/.env | while IFS= read -r line; do
    key="${line%%=*}"
    case "$key" in
      A2A_CERT_PATH|A2A_KEY_PATH|ORCHESTRATOR_HOST|ORCHESTRATOR_PORT) : ;;
      *) echo "$line" >> "$ENV_FILE" ;;
    esac
  done
fi
chmod 600 "$ENV_FILE"

echo "Installing Python 3.10+ (required by langchain-core), unzip..."
# langchain-core>=1.0 requires Python >=3.10
if command -v dnf &>/dev/null; then
  dnf install -y unzip
  dnf install -y python3.11 || dnf install -y python3.10
elif command -v yum &>/dev/null; then
  yum install -y unzip
  yum install -y python3.11 || yum install -y python3.10
else
  apt-get update && apt-get install -y unzip
  apt-get install -y python3.11 python3.11-venv python3.11-dev || apt-get install -y python3.10 python3.10-venv python3.10-dev
fi

PYTHON_CMD=""
for py in python3.11 python3.10; do
  if command -v "$py" &>/dev/null; then
    PYTHON_CMD="$py"
    break
  fi
done
if [ -z "$PYTHON_CMD" ]; then
  echo "ERROR: Python 3.10 or 3.11 required (langchain-core needs it). Install with: sudo dnf install python3.11  # or python3.10"
  exit 1
fi
echo "Using $PYTHON_CMD for venv"

echo "Creating venv and installing requirements..."
cd "$INSTALL_DIR"
[ -d .venv ] && rm -rf .venv
"$PYTHON_CMD" -m venv .venv
"$INSTALL_DIR/.venv/bin/pip" install --upgrade pip
"$INSTALL_DIR/.venv/bin/pip" install -r "$INSTALL_DIR/orchestrator_agent/requirements.txt"
# Verify critical deps so systemd does not start with a broken venv
"$INSTALL_DIR/.venv/bin/python" -c "import httpx, fastapi" || { echo "ERROR: venv pip install failed"; exit 1; }

echo "Fixing ownership (ec2-user or ubuntu)..."
RUN_USER=ec2-user
if id ubuntu &>/dev/null; then
  RUN_USER=ubuntu
fi
chown -R "$RUN_USER:$RUN_USER" "$INSTALL_DIR"

echo "Installing systemd unit and starting orchestrator-agent..."
SVC_SRC=$INSTALL_DIR/orchestrator_agent/deploy/orchestrator-agent.service
SVC_DEST=/etc/systemd/system/orchestrator-agent.service
cp "$SVC_SRC" "$SVC_DEST"
if [ "$RUN_USER" = "ubuntu" ]; then
  sed -i 's/ec2-user/ubuntu/g' "$SVC_DEST"
fi
systemctl daemon-reload
systemctl enable orchestrator-agent
systemctl start orchestrator-agent
echo "Done. Check status: systemctl status orchestrator-agent"
