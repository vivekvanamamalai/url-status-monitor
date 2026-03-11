# AWS Environment Status Monitor

A beautiful and elegant React application for monitoring AWS environment statuses with hourly and real-time views.

## Features

- **Hourly Status Table**: Select a date to view hourly status data for multiple URLs
- **Current Status Table**: Real-time status monitoring with auto-refresh every 30 seconds
- **Elegant UI**: Modern, responsive design with smooth animations
- **Status Indicators**: Color-coded status badges for quick visual feedback

## Getting Started

### Installation

```bash
npm install
```

### Development

```bash
npm run dev
```

The app will be available at `http://localhost:5174`

### Build

```bash
npm run build
```

### Preview

```bash
npm run preview
```

## API Endpoints

- **Hourly Status**: `https://m4d4b2z5fnro4peuachhkrii3m0sqxqx.lambda-url.us-east-1.on.aws/?date={date}&=`
- **Current Status**: `https://lnr4lmqmkephy3yj5yybacovwe0oaeib.lambda-url.us-east-1.on.aws/`

## Technologies

- React 18
- TypeScript
- Vite
- Tailwind CSS

## Deployment (AWS S3 + CloudFront + DNS)

### Prerequisites

- **AWS account** with access to S3, CloudFront, ACM, and (optionally) Route 53.
- **Domain name** (e.g. `monitor.example.com`), managed either in Route 53 or another DNS provider.

---

### 1. Build the app

From the project root:

```bash
npm install
npm run build
```

This produces a production build in the `dist/` folder (Vite default).

---

### 2. Create an S3 bucket for hosting

1. Go to **AWS Console → S3 → Create bucket**.
2. **Bucket name**: choose a unique name (e.g. `url-status-monitor-prod`).
3. **Region**: pick the region closest to your users.
4. **Block Public Access**: **leave all blocks enabled** (CloudFront will access the bucket; it does not need to be public).
5. Create the bucket.

Upload the build:

1. Open the bucket → **Objects → Upload**.
2. Upload **all contents of `dist/`** (not the folder itself) so that `index.html` is at the bucket root.

You do **not** need to enable “Static website hosting” on the bucket when using CloudFront + Origin Access Control.

---

### 3. Create CloudFront distribution with Origin Access Control (OAC)

1. Go to **AWS Console → CloudFront → Distributions → Create distribution**.
2. **Origin domain**: select your S3 bucket (the default S3 endpoint, not the website endpoint).
3. **Origin access**:
   - Choose **Origin access control**.
   - Click **Create control setting** if needed:
     - Origin type: **S3**.
     - Signing behavior: **Sign requests**.
   - Associate this OAC with the origin.
4. Create the distribution (you can adjust behavior/settings now or after creation).

Update S3 bucket policy:

1. In CloudFront, open the distribution → **Origins → Edit**.
2. Use **Copy policy** to get the recommended S3 bucket policy.
3. Go to **S3 → your bucket → Permissions → Bucket policy → Edit** and paste the policy.
4. Save. The bucket stays private and only CloudFront can read objects.

---

### 4. Configure CloudFront for SPA hosting

In your CloudFront distribution:

1. **Default behavior**
   - **Viewer protocol policy**: **Redirect HTTP to HTTPS**.
   - **Allowed HTTP methods**: `GET, HEAD` (and optionally `OPTIONS`).
   - **Compress objects automatically**: **Yes**.
2. **Default root object**
   - Under **Settings**, set **Default root object** to `index.html`.
3. **Single-page app routing**
   - Go to **Error pages / Custom error responses**:
     - Add **404**:
       - Customize: **Yes**.
       - Response page path: `/index.html`.
       - HTTP response code: `200`.
     - Add **403**:
       - Customize: **Yes**.
       - Response page path: `/index.html`.
       - HTTP response code: `200`.

Wait until the distribution status is **Deployed** and note its domain, e.g. `d123abcd.cloudfront.net`.  
Test your app at `https://d123abcd.cloudfront.net`.

---

### 5. Request HTTPS certificate via ACM

CloudFront only uses certificates from **us-east-1**:

1. Go to **AWS Certificate Manager (ACM)** in region **US East (N. Virginia) us-east-1**.
2. **Request a public certificate**.
3. Add your domain(s), e.g.:
   - `monitor.example.com`
4. Choose **DNS validation** and submit.
5. For each domain, add the suggested **CNAME** record:
   - If using Route 53: click **Create records in Route 53**.
   - If using external DNS: copy name/value and create equivalent CNAMEs.
6. Wait until the certificate status is **Issued**.

---

### 6. Attach domain and certificate to CloudFront

1. Go to **CloudFront → your distribution → Edit settings (General)**.
2. **Alternate domain names (CNAMEs)**: add your domain (e.g. `monitor.example.com`).
3. **Custom SSL certificate**: select the issued ACM certificate for that domain.
4. Save changes and wait for redeploy.

---

### 7. Point DNS to CloudFront

#### If using Route 53

1. Open **Route 53 → Hosted zones → `example.com`**.
2. **Create record**:
   - Record name: `monitor` (for `monitor.example.com`).
   - Record type: `A – IPv4 address`.
   - Alias: **Yes**.
   - Alias target: your CloudFront distribution.
3. Save.

#### If using external DNS

1. In your DNS provider, create a **CNAME**:
   - Name/Host: `monitor` (or full `monitor.example.com`, depending on UI).
   - Type: `CNAME`.
   - Value/Target: your CloudFront domain (e.g. `d123abcd.cloudfront.net`).
2. Save and wait for DNS propagation.

After propagation, `https://monitor.example.com` should load your app with a valid HTTPS certificate.

---

### 8. Deploying updates

1. Build a new version:

   ```bash
   npm run build
   ```

2. Sync the new build to S3 (AWS CLI):

   ```bash
   aws s3 sync dist/ s3://YOUR_BUCKET_NAME/ --delete
   ```

3. (Recommended) Invalidate CloudFront cache:
   - CloudFront → your distribution → **Invalidations → Create invalidation**.
   - Object paths: `/*`.
   - Submit and wait a few minutes for the new version to be served globally.
