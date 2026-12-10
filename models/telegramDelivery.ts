export type CommerceTelegramState = "pending" | "dispatching" | "sent" | "failed" | "unknown";

export type CommerceTelegramNotification = {
	state: CommerceTelegramState;
	nonce?: string;
	messageId?: string;
	outcome?: string;
};

export type CommerceNotificationRecordType = "ordersLighter" | "form-nhan-bao-gia";
