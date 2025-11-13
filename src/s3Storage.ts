import {S3Client, PutObjectCommand} from '@aws-sdk/client-s3';
import {type Email, convertToMailOptions} from './store';
import nodemailer from 'nodemailer';

export type S3Config = {
	endpoint: string;
	region: string;
	accessKeyId: string;
	secretAccessKey: string;
	bucket: string;
	keyPrefix: string;
};

let s3Client: S3Client | null = null;

export const initializeS3Client = (config: S3Config): void => {
	s3Client = new S3Client({
		endpoint: config.endpoint,
		region: config.region,
		credentials: {
			accessKeyId: config.accessKeyId,
			secretAccessKey: config.secretAccessKey,
		},
		forcePathStyle: true, // Required for localstack and minio
	});
};

/**
 * Upload received email to S3 in AWS SES format
 */
export const uploadEmailToS3 = async (email: Email, config: S3Config): Promise<void> => {
	if (!s3Client) {
		throw new Error('aws-ses-v2-local: S3 client not initialized');
	}

	// Convert email to RFC 822 format (MIME message)
	const mailOptions = convertToMailOptions(email);
	const emailContent = await generateRFC822Email(mailOptions);

	// Create S3 key in AWS SES format: prefix/messageId
	const key = config.keyPrefix ? `${config.keyPrefix}/${email.messageId}` : email.messageId;

	try {
		await s3Client.send(new PutObjectCommand({
			Bucket: config.bucket,
			Key: key,
			Body: emailContent,
			ContentType: 'message/rfc822',
		}));
		console.log(`aws-ses-v2-local: Email ${email.messageId} uploaded to S3 at ${key}`);
	} catch (error) {
		console.error('aws-ses-v2-local: Failed to upload email to S3:', error);
		throw error;
	}
};

/**
 * Generate RFC 822 formatted email content
 */
const generateRFC822Email = async (mailOptions: ReturnType<typeof convertToMailOptions>): Promise<string> => {
	return new Promise((resolve, reject) => {
		// Create a stream transport to capture the email content
		const transport = nodemailer.createTransport({
			streamTransport: true,
			newline: 'unix',
		});

		transport.sendMail(mailOptions, (err, info) => {
			if (err) {
				reject(err);
				return;
			}

			if ('message' in info && info.message) {
				const {message} = info;
				// Check if message is a Readable stream
				if (typeof message === 'object' && 'once' in message) {
					message.once('data', (chunk: Buffer) => {
						resolve(chunk.toString());
					});
					message.once('error', reject);
				} else {
					// If it's a Buffer, convert directly
					resolve(message.toString());
				}
			} else {
				reject(new Error('No message in transport info'));
			}
		});
	});
};
