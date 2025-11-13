import {SNSClient, PublishCommand} from '@aws-sdk/client-sns';
import {type Email} from './store';

export type SNSConfig = {
	endpoint: string;
	region: string;
	accessKeyId: string;
	secretAccessKey: string;
	topicArn: string;
};

let snsClient: SNSClient | null = null;

export const initializeSNSClient = (config: SNSConfig): void => {
	snsClient = new SNSClient({
		endpoint: config.endpoint,
		region: config.region,
		credentials: {
			accessKeyId: config.accessKeyId,
			secretAccessKey: config.secretAccessKey,
		},
	});
};

/**
 * Send SNS notification for received email in AWS SES format
 * Format reference: https://docs.aws.amazon.com/ses/latest/dg/receiving-email-notifications-examples.html
 */
export const sendSNSNotification = async (email: Email, config: SNSConfig, s3Key: string, s3Bucket: string): Promise<void> => {
	if (!snsClient) {
		throw new Error('aws-ses-v2-local: SNS client not initialized');
	}

	// Build message in AWS SES notification format
	const message = {
		notificationType: 'Received',
		receipt: {
			timestamp: new Date(email.at * 1000).toISOString(),
			processingTimeMillis: 0,
			recipients: [
				...email.destination.to,
				...email.destination.cc,
				...email.destination.bcc,
			],
			spamVerdict: {status: 'PASS'},
			virusVerdict: {status: 'PASS'},
			spfVerdict: {status: 'PASS'},
			dkimVerdict: {status: 'PASS'},
			dmarcVerdict: {status: 'PASS'},
			action: {
				type: 'S3',
				topicArn: config.topicArn,
				bucketName: s3Bucket,
				objectKey: s3Key,
			},
		},
		mail: {
			timestamp: new Date(email.at * 1000).toISOString(),
			source: email.from,
			messageId: email.messageId,
			destination: [
				...email.destination.to,
				...email.destination.cc,
				...email.destination.bcc,
			],
			headersTruncated: false,
			headers: buildHeaders(email),
			commonHeaders: {
				from: [email.from],
				to: email.destination.to,
				cc: email.destination.cc.length > 0 ? email.destination.cc : undefined,
				bcc: email.destination.bcc.length > 0 ? email.destination.bcc : undefined,
				subject: email.subject,
				returnPath: email.from,
				replyTo: email.replyTo.length > 0 ? email.replyTo : undefined,
			},
		},
	};

	try {
		await snsClient.send(new PublishCommand({
			TopicArn: config.topicArn,
			Message: JSON.stringify(message),
			Subject: 'Amazon SES Email Receipt Notification',
		}));
		console.log(`aws-ses-v2-local: SNS notification sent for email ${email.messageId}`);
	} catch (error) {
		console.error('aws-ses-v2-local: Failed to send SNS notification:', error);
		throw error;
	}
};

/**
 * Build headers array for the SNS notification
 */
const buildHeaders = (email: Email): {name: string; value: string}[] => {
	const headers: {name: string; value: string}[] = [
		{name: 'From', value: email.from},
		{name: 'Subject', value: email.subject},
	];

	if (email.destination.to.length > 0) {
		headers.push({name: 'To', value: email.destination.to.join(', ')});
	}

	if (email.destination.cc.length > 0) {
		headers.push({name: 'Cc', value: email.destination.cc.join(', ')});
	}

	if (email.destination.bcc.length > 0) {
		headers.push({name: 'Bcc', value: email.destination.bcc.join(', ')});
	}

	if (email.replyTo.length > 0) {
		headers.push({name: 'Reply-To', value: email.replyTo.join(', ')});
	}

	headers.push({name: 'Date', value: new Date(email.at * 1000).toUTCString()});
	headers.push({name: 'Message-ID', value: `<${email.messageId}>`});

	return headers;
};
