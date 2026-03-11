# Deploy Orchestrator Agent to EC2 (Linux AMI)

Replace placeholders:
- `KEY_PATH` = path to your `.pem` key (e.g. `C:\Users\Vivek\.ssh\my-key.pem`)
- `EC2_HOST` = EC2 public IP or DNS (e.g. `3.84.12.34`)
- `EC2_USER` = `ec2-user` (Amazon Linux) or `ubuntu` (Ubuntu)

---

## 1. On your local machine (from project root `url-status-monitor`)

Create the zip and copy files to EC2.

**Create zip (PowerShell from project root):**
```powershell
cd C:\Users\Vivek\Documents\Backflipt-Platform-Repos\url-status-monitor
Compress-Archive -Path orchestrator_agent -DestinationPath orchestrator_agent.zip -Force
```

**Or with WSL / Git Bash (from project root):**
```bash
zip -r orchestrator_agent.zip orchestrator_agent
```

**SCP: copy zip and certificates to EC2**
```bash
# Copy the orchestrator_agent zip
scp -i "KEY_PATH" orchestrator_agent.zip EC2_USER@EC2_HOST:/tmp/

# Copy certificate and key (adjust local paths to match your .env)
scp -i "KEY_PATH" "C:\Users\Vivek\Downloads\Archive\mtls\poet-ca.crt" EC2_USER@EC2_HOST:/tmp/
scp -i "KEY_PATH" "C:\Users\Vivek\Downloads\Archive\mtls\poet-ca.key" EC2_USER@EC2_HOST:/tmp/
```

**Copy the EC2 setup script**
```bash
scp -i "KEY_PATH" orchestrator_agent/deploy/ec2-setup.sh EC2_USER@EC2_HOST:/tmp/
```

**Optional: copy .env** (script will create .env with correct paths; this only adds extra vars like BEDROCK)
```bash
scp -i "KEY_PATH" .env EC2_USER@EC2_HOST:/tmp/
```

**If .env is missing on EC2** (e.g. after a manual fix), create it:
```bash
scp -i "KEY_PATH" orchestrator_agent/deploy/ec2-create-env.sh EC2_USER@EC2_HOST:/tmp/
# On EC2: sudo bash /tmp/ec2-create-env.sh && sudo systemctl restart orchestrator-agent
```

---

## 2. SSH into EC2 and run setup

```bash
ssh -i "KEY_PATH" EC2_USER@EC2_HOST
```

Then run the setup script:

```bash
sudo bash /tmp/ec2-setup.sh
```

---

## 3. Install systemd unit and enable service

On EC2, after setup:

```bash
sudo cp /opt/orchestrator/orchestrator_agent/deploy/orchestrator-agent.service /etc/systemd/system/
# On Ubuntu AMI only: edit and set User=ubuntu, Group=ubuntu
#   sudo sed -i 's/ec2-user/ubuntu/g' /etc/systemd/system/orchestrator-agent.service
sudo systemctl daemon-reload
sudo systemctl enable orchestrator-agent
sudo systemctl start orchestrator-agent
sudo systemctl status orchestrator-agent
```

---

## 4. Useful commands

| Command | Purpose |
|---------|---------|
| `sudo systemctl status orchestrator-agent` | Check status |
| `sudo systemctl restart orchestrator-agent` | Restart after .env or cert change |
| `sudo journalctl -u orchestrator-agent -f` | Follow logs |
| `curl http://localhost:9999/health` | Local health check |

Frontend base URL: `http://EC2_HOST:9999/chat` (use Elastic IP for EC2_HOST in production).

---

## 5. AWS credentials (Bedrock) – "Unable to locate credentials"

The orchestrator uses **AWS Bedrock** for the LLM router. That error means boto3 cannot find AWS credentials on the instance.

**Recommended:** Attach an **IAM role** to the EC2 instance so the app gets credentials automatically (no keys in .env).

1. In AWS Console: **IAM → Roles → Create role** → Trusted entity: **AWS service → EC2**. Attach a policy that allows Bedrock, e.g. create a custom policy:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": [
        "bedrock:InvokeModel",
        "bedrock:InvokeModelWithResponseStream"
      ],
      "Resource": "*"
    }
  ]
}
```

2. **EC2 → Instances → select your instance → Actions → Security → Modify IAM role** → choose the role you created.

3. Restart the app: `sudo systemctl restart orchestrator-agent`. No need to set `AWS_ACCESS_KEY_ID` in .env when using an IAM role.

**If you cannot use an IAM role:** set credentials in `/opt/orchestrator/.env` (run `ec2-create-env.sh` first so the file exists, then append):

```bash
AWS_ACCESS_KEY_ID=your_access_key
AWS_SECRET_ACCESS_KEY=your_secret_key
AWS_REGION=us-east-1
```

Then restart: `sudo systemctl restart orchestrator-agent`.

---

## 6. Troubleshooting: service exits with status=1/FAILURE

**See the actual error:**

```bash
sudo journalctl -u orchestrator-agent -n 80 --no-pager
```

**Or run the app manually** (as the service user) to get a full Python traceback:

```bash
sudo -u ec2-user bash -c 'cd /opt/orchestrator && /opt/orchestrator/.venv/bin/python -m orchestrator_agent'
```

**Common causes:**

| Error | Fix |
|-------|-----|
| `Agent registry not found` | Registry path is `/opt/orchestrator/orchestrator_agent/Agent-Registry.json`. If missing, the zip may have unzipped to the wrong layout. Check: `ls -la /opt/orchestrator/orchestrator_agent/Agent-Registry.json`. If the file is at `/opt/orchestrator/Agent-Registry.json` instead, move it: `sudo mv /opt/orchestrator/Agent-Registry.json /opt/orchestrator/orchestrator_agent/` (and same for `Agent-Headers.json` if present). |
| Import / module errors | Ensure you zipped the **folder** `orchestrator_agent` (so the zip contains `orchestrator_agent/__main__.py`, `orchestrator_agent/config.py`, etc.), then unzip to `/opt/orchestrator`. |
| Permission denied | `sudo chown -R ec2-user:ec2-user /opt/orchestrator` (or `ubuntu:ubuntu` on Ubuntu). |
| `ModuleNotFoundError: No module named 'httpx'` | Venv packages not installed or wrong Python used. Reinstall into the venv: `sudo /opt/orchestrator/.venv/bin/pip install -r /opt/orchestrator/orchestrator_agent/requirements.txt` then `sudo systemctl restart orchestrator-agent`. |
| `No matching distribution found for langchain-core>=1.0.0` / `Requires-Python >=3.10` | EC2 has Python 3.9; langchain-core 1.x needs Python 3.10+. Install Python 3.11, recreate venv, and restart (see below). |
| `Unable to locate credentials` | AWS Bedrock has no credentials. Attach an IAM role to the EC2 instance with `bedrock:InvokeModel` (see §5). Also ensure `/opt/orchestrator/.env` exists with `A2A_CERT_PATH` and `A2A_KEY_PATH`; run `ec2-create-env.sh` if missing. |

**Fix "langchain-core requires Python >=3.10" on existing EC2:**

```bash
# Install Python 3.11 (Amazon Linux 2023)
sudo dnf install -y python3.11

# Recreate venv with Python 3.11 and reinstall
sudo rm -rf /opt/orchestrator/.venv
sudo /usr/bin/python3.11 -m venv /opt/orchestrator/.venv
sudo /opt/orchestrator/.venv/bin/pip install --upgrade pip
sudo /opt/orchestrator/.venv/bin/pip install -r /opt/orchestrator/orchestrator_agent/requirements.txt

# Fix ownership and restart
sudo chown -R ec2-user:ec2-user /opt/orchestrator
sudo systemctl restart orchestrator-agent
sudo systemctl status orchestrator-agent
```

On **Ubuntu**: use `sudo apt-get install -y python3.11 python3.11-venv` and then `/usr/bin/python3.11` in the commands above.

---

After fixing, copy the updated unit if you changed it, then restart:

```bash
sudo systemctl daemon-reload && sudo systemctl restart orchestrator-agent
```
