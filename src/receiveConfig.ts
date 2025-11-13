
export type ReceiveConfig = {
	enabled: boolean;
	smtpAuthRequired: boolean;
	ports: {
		smtp: boolean; // 2525
		submission: boolean; // 587
		smtps: boolean; // 465
	};
	tls: {
		certPath?: string;
		keyPath?: string;
	};
	s3: {
		endpoint: string;
		region: string;
		accessKeyId: string;
		secretAccessKey: string;
		bucket: string;
		keyPrefix: string;
	};
	sns: {
		endpoint: string;
		region: string;
		accessKeyId: string;
		secretAccessKey: string;
		topicArn: string;
	};
};

const envBool = (value: string | undefined): boolean => {
	if (!value) {
		return false;
	}

	return value.toLowerCase() === 'true' || value === '1';
};

export const parseReceiveConfigFromEnv = (): ReceiveConfig | null => {
	const enabled = envBool(process.env.SES_ENABLE_RECEIVE);
	if (!enabled) {
		return null;
	}

	// Validate required S3 configuration
	const s3Endpoint = process.env.SES_S3_ENDPOINT;
	const s3Region = process.env.SES_S3_REGION;
	const s3AccessKeyId = process.env.SES_S3_ACCESS_KEY_ID;
	const s3SecretAccessKey = process.env.SES_S3_SECRET_ACCESS_KEY;
	const s3Bucket = process.env.SES_EMAIL_RECEIVE_BUCKET;

	if (!s3Endpoint || !s3Region || !s3AccessKeyId || !s3SecretAccessKey || !s3Bucket) {
		throw new Error('aws-ses-v2-local: When SES_ENABLE_RECEIVE is enabled, S3 configuration is required (SES_S3_ENDPOINT, SES_S3_REGION, SES_S3_ACCESS_KEY_ID, SES_S3_SECRET_ACCESS_KEY, SES_EMAIL_RECEIVE_BUCKET)');
	}

	// Validate required SNS configuration
	const snsEndpoint = process.env.SES_SNS_ENDPOINT;
	const snsRegion = process.env.SES_SNS_REGION;
	const snsAccessKeyId = process.env.SES_SNS_ACCESS_KEY_ID;
	const snsSecretAccessKey = process.env.SES_SNS_SECRET_ACCESS_KEY;
	const snsTopicArn = process.env.SES_SNS_TOPIC_ARN;

	if (!snsEndpoint || !snsRegion || !snsAccessKeyId || !snsSecretAccessKey || !snsTopicArn) {
		throw new Error('aws-ses-v2-local: When SES_ENABLE_RECEIVE is enabled, SNS configuration is required (SES_SNS_ENDPOINT, SES_SNS_REGION, SES_SNS_ACCESS_KEY_ID, SES_SNS_SECRET_ACCESS_KEY, SES_SNS_TOPIC_ARN)');
	}

	// Build TLS config with explicit handling of optional properties
	const tlsConfig: ReceiveConfig['tls'] = {};
	if (process.env.SES_TLS_CERT_PATH) {
		tlsConfig.certPath = process.env.SES_TLS_CERT_PATH;
	}

	if (process.env.SES_TLS_KEY_PATH) {
		tlsConfig.keyPath = process.env.SES_TLS_KEY_PATH;
	}

	const config: ReceiveConfig = {
		enabled: true,
		smtpAuthRequired: envBool(process.env.SES_SMTP_AUTH_REQUIRED),
		ports: {
			smtp: process.env.SES_SMTP_PORT_2525 !== 'false',
			submission: process.env.SES_SMTP_PORT_587 !== 'false',
			smtps: process.env.SES_SMTP_PORT_465 !== 'false',
		},
		tls: tlsConfig,
		s3: {
			endpoint: s3Endpoint,
			region: s3Region,
			accessKeyId: s3AccessKeyId,
			secretAccessKey: s3SecretAccessKey,
			bucket: s3Bucket,
			keyPrefix: process.env.SES_S3_KEY_PREFIX || '',
		},
		sns: {
			endpoint: snsEndpoint,
			region: snsRegion,
			accessKeyId: snsAccessKeyId,
			secretAccessKey: snsSecretAccessKey,
			topicArn: snsTopicArn,
		},
	};

	return config;
};
