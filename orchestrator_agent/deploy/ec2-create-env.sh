#!/bin/bash
# Create /opt/orchestrator/.env with A2A cert paths and server settings.
# Run once on EC2 if .env is missing (e.g. after manual venv fix). Run as root: sudo bash ec2-create-env.sh

set -e
INSTALL_DIR=/opt/orchestrator
ENV_FILE=$INSTALL_DIR/.env

if [ ! -d "$INSTALL_DIR" ]; then
  echo "ERROR: $INSTALL_DIR not found. Run full ec2-setup.sh first."
  exit 1
fi

echo "Creating $ENV_FILE..."
cat > "$ENV_FILE" << 'ENVEOF'
# Orchestrator Agent - EC2
A2A_CERT_PATH=/opt/orchestrator/certs/poet-ca.crt
A2A_KEY_PATH=/opt/orchestrator/certs/poet-ca.key
A2A_CLIENT_ID=orchestrator.client.com
ORCHESTRATOR_HOST=0.0.0.0
ORCHESTRATOR_PORT=9999
# AWS Bedrock (use IAM role on EC2; optional overrides)
# AWS_REGION=us-east-1
# BEDROCK_MODEL_ID=us.anthropic.claude-3-7-sonnet-20250219-v1:0
ENVEOF
chmod 600 "$ENV_FILE"
chown ec2-user:ec2-user "$ENV_FILE" 2>/dev/null || chown ubuntu:ubuntu "$ENV_FILE" 2>/dev/null || true
echo "Done. Restart the service: sudo systemctl restart orchestrator-agent"
echo "For Bedrock 'unable to locate credentials': attach an IAM role to this EC2 instance with bedrock:InvokeModel permission."
