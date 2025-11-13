import {
	SMTPServer, type SMTPServerSession, type SMTPServerDataStream, type SMTPServerAuthentication, type SMTPServerAuthenticationResponse,
} from 'smtp-server';
import {simpleParser} from 'mailparser';
import {type ReceiveConfig} from './receiveConfig';
import {getTLSCredentials} from './tlsCertificate';
import {saveEmail, type Email} from './store';
import {getCurrentTimestamp, getMessageId} from './util';
import {initializeS3Client, uploadEmailToS3} from './s3Storage';
import {initializeSNSClient, sendSNSNotification} from './snsNotification';

type SMTPServerInstance = {
	server: SMTPServer;
	port: number;
	name: string;
};

const servers: SMTPServerInstance[] = [];

/**
 * Start SMTP receive servers on configured ports
 */
export const startSMTPReceiveServers = async (config: ReceiveConfig): Promise<void> => {
	console.log('aws-ses-v2-local: Starting SMTP receive servers...');

	// Initialize S3 and SNS clients
	initializeS3Client(config.s3);
	initializeSNSClient(config.sns);

	// Get TLS credentials (either from files or generate self-signed)
	const tlsCredentials = getTLSCredentials(config.tls.certPath, config.tls.keyPath);

	// Start servers on configured ports
	const serverConfigs: {port: number; name: string; secure: boolean; enabled: boolean}[] = [
		{
			port: 2525, name: 'SMTP', secure: false, enabled: config.ports.smtp,
		},
		{
			port: 587, name: 'Submission (STARTTLS)', secure: false, enabled: config.ports.submission,
		},
		{
			port: 465, name: 'SMTPS (Implicit TLS)', secure: true, enabled: config.ports.smtps,
		},
	];

	const startPromises = serverConfigs
		.filter((serverConfig) => serverConfig.enabled)
		.map(async (serverConfig) => new Promise<void>((resolve, reject) => {
			const server = createSMTPServer(config, tlsCredentials, serverConfig.secure);

			server.listen(serverConfig.port, () => {
				console.log(`aws-ses-v2-local: SMTP receive server (${serverConfig.name}) listening on port ${serverConfig.port}`);
				servers.push({server, port: serverConfig.port, name: serverConfig.name});
				resolve();
			});

			server.on('error', (error) => {
				console.error(`aws-ses-v2-local: Failed to start SMTP server on port ${serverConfig.port}:`, error);
				reject(error);
			});
		}));

	await Promise.all(startPromises);

	console.log(`aws-ses-v2-local: ${servers.length} SMTP receive server(s) started successfully`);
};

/**
 * Stop all SMTP receive servers
 */
export const stopSMTPReceiveServers = async (): Promise<void> => {
	console.log('aws-ses-v2-local: Stopping SMTP receive servers...');

	const stopPromises = servers.map(async ({server, name}) => new Promise<void>((resolve) => {
		server.close(() => {
			console.log(`aws-ses-v2-local: SMTP receive server (${name}) stopped`);
			resolve();
		});
	}));

	await Promise.all(stopPromises);

	servers.length = 0;
};

/**
 * Create an SMTP server instance with authentication and email handling
 */
const createSMTPServer = (config: ReceiveConfig, tlsCredentials: ReturnType<typeof getTLSCredentials>, secure: boolean): SMTPServer => {
	const serverOptions: any = {
		authOptional: !config.smtpAuthRequired,
		disabledCommands: ['STARTTLS'].filter(() => secure), // Disable STARTTLS for implicit TLS
		onAuth: handleAuthentication,
		onData(stream: SMTPServerDataStream, session: SMTPServerSession, callback: (err?: Error | null) => void) {
			void handleEmailData(stream, session, callback, config);
		},
	};

	if (secure) {
		// Implicit TLS (port 465)
		serverOptions.secure = true;
		serverOptions.key = tlsCredentials.key;
		serverOptions.cert = tlsCredentials.cert;
	} else {
		// STARTTLS support (port 587) or unencrypted (port 2525)
		serverOptions.secure = false;
		serverOptions.key = tlsCredentials.key;
		serverOptions.cert = tlsCredentials.cert;
	}

	return new SMTPServer(serverOptions);
};

/**
 * Handle SMTP authentication (mock authentication - accept any credentials)
 */
const handleAuthentication = (
	auth: SMTPServerAuthentication,
	session: SMTPServerSession,
	callback: (err: Error | null, response: SMTPServerAuthenticationResponse) => void,
): void => {
	// Mock authentication: accept any username/password but require them
	if (!auth.username || !auth.password) {
		callback(new Error('Authentication required'), {user: ''});
		return;
	}

	// Accept any credentials (like the HTTP API does)
	callback(null, {user: auth.username});
};

/**
 * Handle incoming email data
 */
const handleEmailData = async (
	stream: SMTPServerDataStream,
	session: SMTPServerSession,
	callback: (err?: Error | null) => void,
	config: ReceiveConfig,
): Promise<void> => {
	try {
		// Parse the incoming email
		const parsed = await simpleParser(stream);

		// Generate message ID
		const messageId = getMessageId();

		// Extract addresses
		const from = parsed.from?.text || 'unknown@unknown.com';
		const to = Array.isArray(parsed.to) ? parsed.to.map((addr) => addr.text) : (parsed.to ? [parsed.to.text] : []);
		const cc = Array.isArray(parsed.cc) ? parsed.cc.map((addr) => addr.text) : (parsed.cc ? [parsed.cc.text] : []);
		const bcc = Array.isArray(parsed.bcc) ? parsed.bcc.map((addr) => addr.text) : (parsed.bcc ? [parsed.bcc.text] : []);
		const replyTo = parsed.replyTo ? [parsed.replyTo.text] : [];

		// Create email object
		const email: Email = {
			messageId,
			from,
			replyTo,
			destination: {
				to,
				cc,
				bcc,
			},
			subject: parsed.subject || '(no subject)',
			body: {
				html: parsed.html ? String(parsed.html) : undefined,
				text: parsed.text || undefined,
			},
			attachments: parsed.attachments.map((a) => ({
				content: a.content.toString('base64'),
				contentType: a.contentType,
				filename: a.filename,
				size: a.size,
			})),
			at: getCurrentTimestamp(),
			source: 'received',
		};

		// Save to in-memory store
		saveEmail(email);

		// Upload to S3
		await uploadEmailToS3(email, config.s3);

		// Send SNS notification
		const s3Key = config.s3.keyPrefix ? `${config.s3.keyPrefix}/${messageId}` : messageId;
		await sendSNSNotification(email, config.sns, s3Key, config.s3.bucket);

		console.log(`aws-ses-v2-local: Received email ${messageId} from ${from}`);
		callback();
	} catch (error) {
		console.error('aws-ses-v2-local: Error processing received email:', error);
		callback(error instanceof Error ? error : new Error(String(error)));
	}
};
