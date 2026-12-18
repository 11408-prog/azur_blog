export interface PasswordProtectionProps {
	encryptedContent: string;
	hint?: string;
	sessionStorageKey?: string;
}

export interface EncryptorProps {
	password: string | number;
}
