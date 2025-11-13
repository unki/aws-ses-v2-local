# aws-ses-v2-local

A local version of Amazon Simple Email Service (AWS SES) supporting both the [V1 API](https://docs.aws.amazon.com/ses/latest/APIReference/Welcome.html) and the [V2 API](https://docs.aws.amazon.com/ses/latest/APIReference-V2/Welcome.html). Currently focuses on the SendEmail and SendRawEmail endpoints.

Are you using serverless-offline? You might be interested in [serverless-offline-ses-v2](https://github.com/domdomegg/serverless-offline-ses-v2).

![Screenshot of the email viewer tool](./branding/text-email.png)

| HTML emails | Dark theme |
| - | - |
| ![The viewer tool showing an HTML email](./branding/html-email.png) | ![The viewer tool with a dark theme: white on black instead of black on white](branding/dark-theme.png) |

## Features

### Email Sending
- SES V1 SendEmail endpoint
- SES V1 SendRawEmail endpoint
- SES V2 SendEmail endpoint (both Simple, Raw and Template)
- SES V2 createEmailTemplate endpoint
- SES V2 deleteEmailTemplate endpoint
- SES V2 getAccount endpoint (returns the content of the AWS_SES_ACCOUNT env variable)
- SES V2 sendBulkEmail endpoint (only supports simple placeholder replacement)
- Realistic API responses, compatible with the AWS SDK (in JavaScript/TypeScript/Node.js, Java, Python, Go, C++, .NET, PHP, Ruby) and the AWS CLI
- Sent emails can be forwarded to a SMTP server via the SMTP_TRANSPORT env variable

### Email Receiving
- SMTP server for receiving emails on ports 2525, 587 (STARTTLS), and 465 (Implicit TLS)
- Optional SMTP authentication (disabled by default, accepts any username/password when enabled)
- Automatic S3 storage of received emails in AWS SES format
- SNS notifications for received emails matching AWS SES format
- TLS support with self-signed certificates or custom certificate paths

### General Features
- To, Cc, Bcc, ReplyTo and From addresses
- Plain text and HTML emails
- Accept and view attachments
- Built in web viewer, with live inbox showing both sent and received emails, optional dark theme, and compatibility with all emails
- API access to emails at `GET /store`
- Health check endpoint at `GET /health-check`
- Control it from the CLI, or import it as a library
- TypeScript definitions

## Install

```
npm install aws-ses-v2-local
```

## Usage

### Setting up aws-ses-v2-local

Run it as a command line tool (in your package.json scripts, or install it globally with `npm install -g aws-ses-v2-local`)

```
aws-ses-v2-local
```

Alternatively, you can import it and run it yourself (along with optional config for the port):

```typescript
import server from 'aws-ses-v2-local'

server({ port: 8005 })
console.log('aws-ses-v2-local: server up and running')
```

### Setting up your application

You can treat the server as an AWS SES endpoint. See the starter for your language:

<details>
<summary>JavaScript/TypeScript for the V2 API with the V3 SDK (recommended)</summary>

```typescript
import { SESv2Client, SendEmailCommand } from "@aws-sdk/client-sesv2"

const ses = new SESv2Client({
    endpoint: 'http://localhost:8005',
    region: 'aws-ses-v2-local',
    credentials: { accessKeyId: 'ANY_STRING', secretAccessKey: 'ANY_STRING' },
});
await ses.send(new SendEmailCommand({
    FromEmailAddress: 'sender@example.com',
    Destination: { ToAddresses: ['receiver@example.com'] },
    Content: {
        Simple: {
            Subject: { Data: 'This is the subject' },
            Body: { Text: { Data: 'This is the email contents' } },
        }
    },
}))
```

</details>

<details>
<summary>JavaScript/TypeScript for the V1 API with the V3 SDK</summary>

```typescript
import { SES, SendEmailCommand } from '@aws-sdk/client-ses'

const ses = new SES({
    endpoint: 'http://localhost:8005',
    region: 'aws-ses-v2-local',
    credentials: { accessKeyId: 'ANY_STRING', secretAccessKey: 'ANY_STRING' },
})
await ses.send(new SendEmailCommand({
    Source: 'sender@example.com',
    Destination: { ToAddresses: ['receiver@example.com'] },
    Message: {
        Subject: { Data: 'This is the subject' },
        Body: { Text: { Data: 'This is the email contents' } },
    },
}))
```

</details>

<details>
<summary>JavaScript/TypeScript for the V2 API with the V2 SDK</summary>

```typescript
import AWS from 'aws-sdk'

const ses = new AWS.SESV2({
    endpoint: 'http://localhost:8005',
    region: 'aws-ses-v2-local',
    credentials: { accessKeyId: 'ANY_STRING', secretAccessKey: 'ANY_STRING' },
})
ses.sendEmail({
    FromEmailAddress: 'sender@example.com',
    Destination: { ToAddresses: ['receiver@example.com'] },
    Content: {
        Simple: {
            Subject: { Data: 'This is the subject' },
            Body: { Text: { Data: 'This is the email contents' } },
        }
    },
})
```

</details>

<details>
<summary>JavaScript/TypeScript with nodemailer for the V1 raw API with the V3 SDK</summary>

```typescript
import * as aws from '@aws-sdk/client-ses'

const ses = new aws.SES({
    endpoint: 'http://localhost:8005',
    region: 'aws-ses-v2-local',
    credentials: { accessKeyId: 'ANY_STRING', secretAccessKey: 'ANY_STRING' },
})
const transporter = nodemailer.createTransport({ SES: { ses, aws } })

await transporter.sendMail({
    from: 'sender@example.com',
    to: ['receiver@example.com'],
    subject: 'This is the subject',
    text: 'This is the email contents',
    attachments: [{
        filename: `some-file.pdf`,
        contentType: 'application/pdf',
        content: Buffer.from(pdfBytes),
    }],
})
```

</details>

Using another language or version? Submit a PR to update this list :)

### Viewing emails

Navigate to the address and port where the server is running in your browser (e.g. [`localhost:8005`](http://localhost:8005/)). The viewer shows both sent and received emails.

### Receiving emails

To enable email receiving via SMTP, you need to configure S3 storage and SNS notifications. The feature is designed to work with S3-compatible services (AWS S3, LocalStack, MinIO) and SNS-compatible services (AWS SNS, LocalStack).

#### Configuration

Create a `.env` file in the project root (or set environment variables manually) with the following settings:

```bash
# Enable email receiving
SES_ENABLE_RECEIVE=true

# S3 Configuration (required)
SES_S3_ENDPOINT=http://localhost:4566
SES_S3_REGION=us-east-1
SES_S3_ACCESS_KEY_ID=test
SES_S3_SECRET_ACCESS_KEY=test
SES_EMAIL_RECEIVE_BUCKET=ses-received-emails
SES_S3_KEY_PREFIX=  # Optional prefix for S3 keys

# SNS Configuration (required)
SES_SNS_ENDPOINT=http://localhost:4566
SES_SNS_REGION=us-east-1
SES_SNS_ACCESS_KEY_ID=test
SES_SNS_SECRET_ACCESS_KEY=test
SES_SNS_TOPIC_ARN=arn:aws:sns:us-east-1:000000000000:ses-email-received
```

#### Optional Configuration

```bash
# Control which SMTP ports to enable (all enabled by default)
SES_SMTP_PORT_2525=true  # Port 2525 (unencrypted)
SES_SMTP_PORT_587=true   # Port 587 (STARTTLS)
SES_SMTP_PORT_465=true   # Port 465 (Implicit TLS)

# SMTP authentication (optional by default)
SES_SMTP_AUTH_REQUIRED=false  # Set to true to require authentication

# Custom TLS certificates (optional, self-signed generated if not provided)
SES_TLS_CERT_PATH=/path/to/cert.pem
SES_TLS_KEY_PATH=/path/to/key.pem
```

#### Sending emails to aws-ses-v2-local

Configure your SMTP client to connect to aws-ses-v2-local:

- **Host:** `localhost` (or your server's hostname)
- **Ports:** 2525 (unencrypted), 587 (STARTTLS), or 465 (TLS)
- **Authentication:** Optional by default (any username/password accepted when enabled)

Example using `swaks` (without authentication):

```bash
swaks --to test@example.com \
  --from sender@example.com \
  --server localhost:2525 \
  --header "Subject: Test email" \
  --body "This is a test email"
```

Or with authentication (if `SES_SMTP_AUTH_REQUIRED=true`):

```bash
swaks --to test@example.com \
  --from sender@example.com \
  --server localhost:2525 \
  --auth-user any \
  --auth-password any \
  --header "Subject: Test email" \
  --body "This is a test email"
```

#### What happens when an email is received

1. Email is parsed and stored in the in-memory store
2. Email is uploaded to S3 in RFC 822 format (raw MIME message)
3. SNS notification is sent with metadata matching AWS SES format
4. Email appears in the web viewer alongside sent emails

### Docker

A Dockerfile that bakes the `/dist/cli.js` is provided. There is also a `docker-compose.yml` template to create a container running the aws-ses-v2-local mock server.
