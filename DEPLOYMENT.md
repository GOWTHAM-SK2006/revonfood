# Deploying REVON on AWS ECS Fargate + Supabase PostgreSQL

REVON runs as a **single unified container** (React 18 SPA + FastAPI modular monolith) on **AWS ECS Fargate** behind an **Application Load Balancer (ALB)**, connected to the existing **Supabase PostgreSQL** database via the IPv4 Session Pooler (`port 5432`, `sslmode=require`).

```text
Internet (HTTPS :443, ACM Certificate)
        │
        ▼
Application Load Balancer (public subnets, idle_timeout=120s for WebSockets)
  ├── /            → React 18 SPA (served from /app/static)
  ├── /api/v1/*    → FastAPI APIs
  ├── /ws/*        → Authenticated WebSockets
  └── /health      → Health check (SELECT 1 on PostgreSQL)
        │  HTTP :8000 (ALB SG -> ECS Task SG only)
        ▼
AWS ECS Fargate Service (private subnets, non-root container, zero inbound DB ports)
  ├── Secrets injected from AWS Secrets Manager (PGHOST, PGPORT, PGDATABASE, PGUSER, PGPASSWORD, SECRET_KEY)
  ├── Logs & alarms sent to Amazon CloudWatch (/ecs/revon-prod)
  └── Alembic migrations run as a controlled one-off Fargate task in GitHub Actions (NOT on web task boot)
        │  Outbound TLS :5432 (Session Pooler, sslmode=require)
        ▼
Supabase PostgreSQL (existing database — unchanged schema and data)
```

> **Important:** Do **not** delete your existing Railway project, service, variables, or deployment until the AWS ECS Fargate deployment is live and login verification passes end-to-end. See [Section 11](#11-post-verification-railway-cleanup-checklist) afterwards.

---

## 1. Prerequisites

- AWS account with billing enabled and an admin setup identity (CLI v2 configured locally via `aws configure` or AWS CloudShell).
- Choose an AWS region:
  - `ap-south-1` (Mumbai) for lowest latency to India customers, **or**
  - `eu-west-1` (Ireland) to match the existing Supabase project region (`aws-1-eu-west-1.pooler.supabase.com`) for lowest DB query latency.
- Existing Supabase PostgreSQL project (do **not** create a new database). Use the **Session Pooler** host on port `5432`.
- Optional (recommended for production HTTPS): a custom domain (e.g., `app.yourdomain.com`) with an **ACM TLS certificate** issued in the same AWS region as the ALB.
- Local tools: `docker`, `terraform >= 1.6`, `aws` CLI v2.
- GitHub repo: `GOWTHAM-SK2006/revonfood`.

---

## 2. Option A (Recommended): Provision Infrastructure with Terraform

Terraform files live in [infra/terraform/](infra/terraform/). They provision:
- VPC (2 AZs), public + private subnets, IGW, NAT Gateway
- Security Groups (ALB: 80/443 inbound; ECS Tasks: 8000 from ALB SG **only**, outbound 443 + 5432)
- Amazon ECR repository `revon-app` (immutable tags, scan on push, keep last 20 images)
- CloudWatch Log Group `/ecs/revon-prod` (30-day retention) + ALB 5xx alarm
- AWS Secrets Manager secret shells: `revon/prod/database` and `revon/prod/app`
- IAM roles: Task Execution Role, Task Role, and GitHub Actions OIDC Deployment Role
- ALB + HTTP→HTTPS redirect (when `acm_certificate_arn` is set) + Target Group `/health`
- ECS Cluster `revon-prod` (Fargate only, Container Insights enabled), Task Definition, and Service (rolling updates `100%/200%`, circuit breaker auto-rollback)

```bash
cd infra/terraform
cp terraform.tfvars.example terraform.tfvars
# Edit terraform.tfvars with your region, acm_certificate_arn, and public_app_url

terraform init
terraform plan
terraform apply
terraform output
```

> **Note on first boot:** Populate the two Secrets Manager secrets (Section 4) and push the initial Docker image tagged `bootstrap` (or your current Git SHA) to ECR before ECS tasks can become healthy.

---

## 3. Option B: Manual AWS CLI Setup (ECR, IAM, OIDC, ECS, ALB)

If you prefer AWS CLI instead of Terraform, replace `<AWS_ACCOUNT_ID>` and `<AWS_REGION>` in the JSON templates under [infra/iam/](infra/iam/) and [infra/ecs/task-definition.json](infra/ecs/task-definition.json).

### 3.1 Create Amazon ECR Repository
```bash
aws ecr create-repository \
  --repository-name revon-app \
  --image-tag-mutability IMMUTABLE \
  --image-scanning-configuration scanOnPush=true \
  --encryption-configuration encryptionType=AES256 \
  --region <AWS_REGION>
```

### 3.2 Create CloudWatch Log Group
```bash
aws logs create-log-group --log-group-name /ecs/revon-prod --region <AWS_REGION>
aws logs put-retention-policy --log-group-name /ecs/revon-prod --retention-in-days 30 --region <AWS_REGION>
```

### 3.3 Create Least-Privilege IAM Roles (No `AdministratorAccess`)
```bash
# 1. ECS Task Execution Role (ECR pull, CloudWatch Logs, Secrets Manager read)
aws iam create-role \
  --role-name revon-prod-ecs-execution-role \
  --assume-role-policy-document file://infra/iam/ecs-task-execution-trust-policy.json
aws iam put-role-policy \
  --role-name revon-prod-ecs-execution-role \
  --policy-name revon-prod-ecs-execution-policy \
  --policy-document file://infra/iam/ecs-task-execution-policy.json

# 2. ECS Task Role (runtime app permissions — minimal)
aws iam create-role \
  --role-name revon-prod-ecs-task-role \
  --assume-role-policy-document file://infra/iam/ecs-task-trust-policy.json
aws iam put-role-policy \
  --role-name revon-prod-ecs-task-role \
  --policy-name revon-prod-ecs-task-policy \
  --policy-document file://infra/iam/ecs-task-policy.json

# 3. GitHub Actions OIDC Provider (skip if already created in this AWS account)
aws iam create-open-id-connect-provider \
  --url https://token.actions.githubusercontent.com \
  --client-id-list sts.amazonaws.com \
  --thumbprint-list 6938fd4d98bab03faadb97b34396831e3780aea1 1c58a3a8518e8759bf075b76b750d4f2df264fcd

# 4. GitHub Actions Deployment Role (OIDC federation — zero static AWS keys)
aws iam create-role \
  --role-name revon-prod-github-deploy-role \
  --assume-role-policy-document file://infra/iam/github-actions-trust-policy.json
aws iam put-role-policy \
  --role-name revon-prod-github-deploy-role \
  --policy-name revon-prod-github-deploy-policy \
  --policy-document file://infra/iam/github-actions-deploy-policy.json
```

### 3.4 Create ECS Cluster (Fargate)
```bash
aws ecs create-cluster \
  --cluster-name revon-prod \
  --capacity-providers FARGATE \
  --default-capacity-provider-strategy capacityProvider=FARGATE,weight=1 \
  --settings name=containerInsights,value=enabled \
  --region <AWS_REGION>
```

### 3.5 Register Initial Task Definition
Update placeholders in [infra/ecs/task-definition.json](infra/ecs/task-definition.json), then run:
```bash
aws ecs register-task-definition \
  --cli-input-json file://infra/ecs/task-definition.json \
  --region <AWS_REGION>
```

### 3.6 ALB & Networking Summary
- **ALB:** Internet-facing, placed in 2 public subnets, `idle_timeout = 120` seconds (required for long-lived WebSocket connections).
- **Target Group:** `target_type = ip`, protocol `HTTP`, port `8000`, `deregistration_delay = 30s`.
- **Health Check:** path `/health`, protocol `HTTP`, matcher `200`, interval `30s`, timeout `10s`, healthy `2`, unhealthy `3`.
- **Listeners:**
  - Port `80`: `301` redirect to `https://#{host}:443/#{path}?#{query}`.
  - Port `443`: `ELBSecurityPolicy-TLS13-1-2-2021-06` with your ACM certificate, forwarding to the target group.
- **Security Groups:**
  - `revon-prod-alb-sg`: Inbound `80` and `443` from `0.0.0.0/0`.
  - `revon-prod-ecs-sg`: Inbound `8000` **only** from `revon-prod-alb-sg`; outbound `443` (AWS APIs/providers) and `5432` (Supabase Session Pooler). **Never expose port `5432` inbound.**

---

## 4. AWS Secrets Manager Setup

Populate the two secrets matching [infra/secrets/revon-secrets.example.json](infra/secrets/revon-secrets.example.json). Do **not** commit real values to Git.

Generate a strong `SECRET_KEY`:
```bash
python -c "import secrets; print(secrets.token_urlsafe(48))"
```

### Option 1: AWS Console (recommended so secrets never touch shell history)
1. Open **AWS Secrets Manager** in `<AWS_REGION>`.
2. Open `revon/prod/database` → **Retrieve secret value → Set secret value → Key/value** and add:
   - `PGHOST` → `aws-1-eu-west-1.pooler.supabase.com`
   - `PGPORT` → `5432`
   - `PGDATABASE` → `postgres`
   - `PGUSER` → `postgres.<PROJECT_REF>`
   - `PGPASSWORD` → your Supabase DB password (raw password — REVON automatically URL-encodes special characters like `@` and enforces `sslmode=require`!)
3. Open `revon/prod/app` → add `SECRET_KEY` (and optional provider keys when ready: `REDIS_URL`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `GOOGLE_MAPS_API_KEY`, `MSG91_AUTH_KEY`, `RESEND_API_KEY`, `FCM_SERVER_KEY`, `SENTRY_DSN`).

### Option 2: AWS CLI (reading from an ignored local JSON file)
```bash
aws secretsmanager put-secret-value \
  --secret-id revon/prod/database \
  --secret-string file://db-secret.local.json \
  --region <AWS_REGION>

aws secretsmanager put-secret-value \
  --secret-id revon/prod/app \
  --secret-string file://app-secret.local.json \
  --region <AWS_REGION>
```
*(Delete the local `*.local.json` files immediately after upload.)*

> **Multi-task WebSockets note:** When running `desired_count >= 2`, configure `REDIS_URL` (Amazon ElastiCache or Upstash) in `revon/prod/app` and add its `:REDIS_URL::` mapping to the task definition `secrets` array so WebSocket events broadcast across all Fargate tasks.

---

## 5. GitHub Repository Configuration (OIDC — Zero Static AWS Keys)

Go to **GitHub Repo → Settings → Environments → New environment → `production`** (optionally enable *Required reviewers*).

Add these **Repository Variables** (*Settings → Secrets and variables → Actions → Variables*):

| Variable | Example / Source (`terraform output`) |
| --- | --- |
| `AWS_REGION` | `ap-south-1` (or `eu-west-1`) |
| `AWS_DEPLOY_ROLE_ARN` | `arn:aws:iam::<AWS_ACCOUNT_ID>:role/revon-prod-github-deploy-role` |
| `ECR_REPOSITORY` | `revon-app` |
| `ECS_CLUSTER` | `revon-prod` |
| `ECS_SERVICE` | `revon-app` |
| `ECS_TASK_FAMILY` | `revon-prod` |
| `ECS_CONTAINER_NAME` | `revon-app` |
| `ECS_SUBNET_IDS` | `subnet-aaa,subnet-bbb` |
| `ECS_SECURITY_GROUP_ID` | `sg-xxxxxxxx` |
| `ECS_ASSIGN_PUBLIC_IP` | `DISABLED` *(use `ENABLED` only if NAT Gateway is disabled for dev testing)* |
| `APP_PUBLIC_URL` | `https://app.yourdomain.com` |

No AWS access keys or database passwords are needed in GitHub Secrets.

---

## 6. Push Initial Bootstrap Image (One-Time)

Before the first automated GitHub Actions deploy:
```bash
aws ecr get-login-password --region <AWS_REGION> \
  | docker login --username AWS --password-stdin <AWS_ACCOUNT_ID>.dkr.ecr.<AWS_REGION>.amazonaws.com

docker build --build-arg VITE_API_URL="" -t revon-app:bootstrap .
docker tag revon-app:bootstrap <AWS_ACCOUNT_ID>.dkr.ecr.<AWS_REGION>.amazonaws.com/revon-app:bootstrap
docker push <AWS_ACCOUNT_ID>.dkr.ecr.<AWS_REGION>.amazonaws.com/revon-app:bootstrap
```

---

## 7. GitHub Actions CI/CD Flow

Workflow file: [.github/workflows/deploy-aws.yml](.github/workflows/deploy-aws.yml)

On every push to `main`:
1. **`test` job:** installs backend deps, verifies `alembic upgrade head` on an isolated SQLite CI DB, runs `pytest -v`, builds the React frontend (`npm ci && npm run build`). **If tests fail, deployment is blocked.**
2. **`deploy` job:**
   - Authenticates to AWS via GitHub OIDC (`aws-actions/configure-aws-credentials@v4`).
   - Builds the Docker image and pushes it to ECR with the **immutable Git commit SHA** tag.
   - Fetches the current task definition, swaps in the new image, and registers a new ECS Task Definition revision.
   - Runs a **controlled one-off Fargate task** with command override `["alembic", "upgrade", "head"]`. If exit code ≠ `0`, prints CloudWatch logs and **aborts before updating the ECS Service**.
   - Updates the ECS Service to the new task definition revision and waits for `services-stable` (ECS deployment circuit breaker auto-rolls back unhealthy tasks).
   - Verifies `${APP_PUBLIC_URL}/health` returns `status=healthy`, `database=connected`, `database_backend=postgresql`, `environment=production`, plus HTTP 200 on `/` and `/api/v1/home`.
   - Writes the previous revision, new revision, and exact rollback command to the GitHub Actions job summary.

---

## 8. Task Definition Revisions & Rollback

### List recent revisions
```bash
aws ecs list-task-definitions --family-prefix revon-prod --sort DESC --max-items 10 --region <AWS_REGION>
```

### Roll back via GitHub Actions (recommended)
1. Open **Actions → Deploy REVON to AWS ECS Fargate → Run workflow**.
2. Enter `rollback_task_definition`, e.g., `revon-prod:4`.
3. Wait for the `rollback` job to complete and verify `/health`.

### Roll back via AWS CLI
```bash
aws ecs update-service \
  --cluster revon-prod \
  --service revon-app \
  --task-definition revon-prod:<PREVIOUS_REVISION> \
  --force-new-deployment \
  --region <AWS_REGION>

aws ecs wait services-stable \
  --cluster revon-prod \
  --services revon-app \
  --region <AWS_REGION>
```

---

## 9. CloudWatch Logs & Production Health Verification

### Tail live container logs
```bash
aws logs tail /ecs/revon-prod --follow --region <AWS_REGION>
```

Confirm startup logs show (with **zero** credentials printed):
- `Database selected: PostgreSQL (source=PG_ENV, host=aws-1-eu-west-1.pooler.supabase.com, port=5432, db=postgres, sslmode=require)`
- `Database connectivity verified`
- `REVON API started (env=production)`

### Verify endpoints
```bash
curl -sS https://app.yourdomain.com/health
# Expected: {"status":"healthy","database":"connected","database_backend":"postgresql","environment":"production",...}

curl -sS -o /dev/null -w "SPA / -> %{http_code}\n" https://app.yourdomain.com/
curl -sS -o /dev/null -w "SPA refresh /discover -> %{http_code}\n" https://app.yourdomain.com/discover
curl -sS -o /dev/null -w "API /api/v1/home -> %{http_code}\n" https://app.yourdomain.com/api/v1/home
```

### Verify all 5 login accounts and portals
- `/` (Customer), `/admin` (`SUPER_ADMIN`), `/admin/support` (`SUPPORT`), `/restaurant` (`RESTAURANT_OWNER`), `/delivery` (`DELIVERY_PARTNER`)
- Confirm WebSocket updates connect cleanly over `wss://app.yourdomain.com/ws/...` behind ALB.
- Confirm `AUTO_SEED=false` and `ALLOW_DEMO_LOGIN=false` in production, and rotate any passwords previously shared during testing.

---

## 10. Local Development

- **Backend** (uses SQLite `backend/revon.db` when `PG*` and `DATABASE_URL` are unset):
  ```powershell
  cd backend
  uvicorn app.main:app --reload
  ```
- **Frontend** (Vite proxies `/api` and `/ws` to `http://localhost:8000`):
  ```powershell
  cd frontend
  npm run dev
  ```
- **Local Docker smoke test:**
  ```bash
  docker build --build-arg VITE_API_URL="" -t revon-local .
  docker run --rm -p 8000:8000 -e ENVIRONMENT=development revon-local
  ```

---

## 11. Post-Verification Railway Cleanup Checklist

> Only perform these steps **after** AWS ECS Fargate is live, DNS points to ALB, HTTPS works, `/health` returns `"database_backend": "postgresql"`, and all login/order/WebSocket checks pass.

- [ ] Confirm zero live traffic or webhook URLs (e.g., Razorpay webhook) still point to `*.up.railway.app`.
- [ ] Update DNS / Capacitor `server.url` (if applicable) to your AWS ALB custom domain.
- [ ] Export any Railway logs you want to archive.
- [ ] Pause the Railway service first and monitor AWS for 24–48 hours.
- [ ] Rotate the Supabase DB password and update `revon/prod/database` in AWS Secrets Manager.
- [ ] Delete the Railway service and project from the Railway Dashboard.
- [ ] Revoke any unused Railway GitHub App repository access.
