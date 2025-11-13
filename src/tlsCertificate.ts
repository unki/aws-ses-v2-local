import * as fs from 'fs';
import selfsigned from 'selfsigned';

export type TLSCredentials = {
	key: string;
	cert: string;
};

/**
 * Get TLS credentials either from provided file paths or by generating self-signed certificates
 */
export const getTLSCredentials = (certPath?: string, keyPath?: string): TLSCredentials => {
	// If both paths are provided, load from files
	if (certPath && keyPath) {
		try {
			const cert = fs.readFileSync(certPath, 'utf8');
			const key = fs.readFileSync(keyPath, 'utf8');
			console.log('aws-ses-v2-local: Using TLS certificates from provided paths');
			return {key, cert};
		} catch (error) {
			throw new Error(`aws-ses-v2-local: Failed to load TLS certificates: ${error instanceof Error ? error.message : String(error)}`);
		}
	}

	// Otherwise, generate self-signed certificate
	console.log('aws-ses-v2-local: Generating self-signed TLS certificate...');
	const attrs = [{name: 'commonName', value: 'localhost'}];
	const pems = selfsigned.generate(attrs, {
		days: 365,
		keySize: 2048,
		algorithm: 'sha256',
		extensions: [
			{
				name: 'subjectAltName',
				altNames: [
					{type: 2, value: 'localhost'},
					{type: 7, ip: '127.0.0.1'},
					{type: 7, ip: '::1'},
				],
			},
		],
	});

	return {
		key: pems.private,
		cert: pems.cert,
	};
};
